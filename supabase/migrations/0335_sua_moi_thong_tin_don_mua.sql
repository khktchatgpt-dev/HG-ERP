-- 0335 — SỬA MỌI THÔNG TIN CỦA ĐƠN MUA ĐÃ DUYỆT (29/12/2026).
--
-- Chủ dự án: "tôi cần đảm bảo mọi thông tin liên quan đến đơn đặt hàng đều có thể sửa đổi",
-- duyệt theo bảng bảy mục:
--   · Mọi lúc: Thuộc SP; ghi chú, quy cách của đơn về đủ; cho việc (lệnh / hạng mục); tỷ giá.
--   · Nhà cung cấp: khi đơn chưa có hoá đơn, chưa có thanh toán.
--   · Mẫu đơn, loại tiền: khi chưa có phiếu kho.
--   · Vật tư của dòng: khi dòng đó chưa có phiếu kho, chưa lên hoá đơn.
--   · Số lượng đã nhận: vẫn sửa ở Kho.
--
-- MỘT hàm mới BỌC NGOÀI hai hàm đang chạy (`supply_po_apply_adjustment_v2` — 0227 / 0334,
-- `supply_po_reprice_received` — 0280): hai hàm cũ GIỮ NGUYÊN, mã cũ vẫn gọi được, nên áp
-- trước khi mã lên main là an toàn. Tất cả trong một giao dịch.
--
-- Vá kèm: hai hàm cũ không ghi kiểu chiết khấu (%, sau VAT, ghi chú — cột 0292 ra sau 0227),
-- và đơn về đủ không ghi lệnh của nguyên nhân "Khách đổi đơn".
--
-- RLS: không bảng mới, không cột mới. Hàm security invoker, chỉ service_role được gọi.
-- Idempotent: create or replace.

create or replace function public.supply_po_sua_don(
  p_po_id      uuid,
  p_base_seq   int,
  p_actor      uuid,
  p_reason     text,
  p_cause      text,
  p_lsx_ids    uuid[],
  -- Máy chủ đã tính theo luật đơn VỀ ĐỦ. Trạng thái đổi giữa chừng thì từ chối, bắt tải lại.
  p_ve_du      boolean,
  p_updates    jsonb,
  p_inserts    jsonb,
  p_delete_ids uuid[],
  p_splits     jsonb,
  -- [{id, unit_price}] — chỉ đơn về đủ.
  p_prices     jsonb,
  -- {vat_rate, discount_amount, discount_percent, discount_after_vat, discount_note}
  p_header     jsonb,
  -- {production_order_id, project_id, extra_lsx_ids, supplier_id, marketplace_shop,
  --  marketplace_tracking_no, template, mau, currency, fx_rate} — khoá vắng = giữ nguyên.
  p_doi        jsonb,
  p_record     jsonb
)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_po       public.supply_purchase_orders%rowtype;
  v_seq      int;
  v_bad      text;
  v_revalued int := 0;
  v_r        jsonb;
  v_doi      jsonb := coalesce(p_doi, '{}'::jsonb);
  v_h        jsonb := coalesce(p_header, '{}'::jsonb);
begin
  select * into v_po
  from public.supply_purchase_orders po
  where po.id = p_po_id
  for update;
  if not found then
    raise exception 'PO_ADJ: Đơn đặt không tồn tại';
  end if;

  select coalesce(max(a.seq), 0) into v_seq
  from public.supply_po_adjustments a
  where a.po_id = p_po_id;
  if v_seq <> coalesce(p_base_seq, 0) then
    raise exception 'PO_ADJ_STALE: Đơn vừa được điều chỉnh (lần %) trong lúc bạn đang sửa — tải lại đơn rồi sửa tiếp', v_seq;
  end if;
  if (v_po.status = 'received') is distinct from coalesce(p_ve_du, false) then
    raise exception 'PO_ADJ_STALE: Đơn vừa đổi trạng thái trong lúc bạn đang sửa — tải lại đơn rồi sửa tiếp';
  end if;

  -- ── luật từng ô ──
  if v_doi ? 'supplier_id'
     and (v_doi->>'supplier_id')::uuid is distinct from v_po.supplier_id then
    if v_doi->>'supplier_id' is null then
      raise exception 'PO_ADJ: Đơn phải có nhà cung cấp';
    end if;
    if exists (select 1 from public.accounting_supplier_payments x where x.po_id = p_po_id) then
      raise exception 'PO_ADJ: Không đổi được nhà cung cấp — đơn đã có thanh toán';
    end if;
    if exists (
      select 1 from public.accounting_supplier_invoice_lines il
      join public.supply_purchase_order_lines l on l.id = il.po_line_id
      where l.po_id = p_po_id
    ) then
      raise exception 'PO_ADJ: Không đổi được nhà cung cấp — đơn đã có hoá đơn';
    end if;
  end if;

  if ((v_doi ? 'template' and v_doi->>'template' is distinct from v_po.template)
      or (v_doi ? 'currency' and v_doi->>'currency' is distinct from v_po.currency))
     and exists (
       select 1 from public.warehouse_movements mv
       join public.supply_purchase_order_lines l on l.id = mv.po_line_id
       where l.po_id = p_po_id
     ) then
    raise exception 'PO_ADJ: Đơn đã có hàng về kho — không đổi được mẫu đơn hay loại tiền';
  end if;

  if coalesce(p_ve_du, false) then
    if jsonb_array_length(coalesce(p_inserts, '[]'::jsonb)) > 0
       or coalesce(cardinality(p_delete_ids), 0) > 0 then
      raise exception 'PO_ADJ: Đơn đã về đủ — không thêm, bỏ dòng';
    end if;
  else
    select string_agg(distinct coalesce(m.code, l.line_name, '?'), ', ') into v_bad
    from jsonb_populate_recordset(null::public.supply_purchase_order_lines, coalesce(p_updates, '[]'::jsonb)) u
    join public.supply_purchase_order_lines l on l.id = u.id and l.po_id = p_po_id
    left join public.warehouse_materials m on m.id = l.material_id
    where u.material_id is distinct from l.material_id
      and (
        exists (select 1 from public.warehouse_movements mv where mv.po_line_id = l.id)
        or exists (select 1 from public.accounting_supplier_invoice_lines il where il.po_line_id = l.id)
      );
    if v_bad is not null then
      raise exception 'PO_ADJ: Không đổi được vật tư của dòng % — đã có phiếu kho hoặc hoá đơn', v_bad;
    end if;
  end if;

  -- ── dòng hàng, tiền, sổ điều chỉnh: hàm đang chạy lo ──
  if coalesce(p_ve_du, false) then
    v_r := public.supply_po_reprice_received(
      p_po_id, p_base_seq, p_actor, p_reason, p_cause, p_prices, v_h, p_record
    );
    v_seq := (v_r->>'seq')::int;
    v_revalued := (v_r->>'revalued')::int;

    -- Ô chữ của dòng: không đụng số lượng, tiền hay phiếu kho.
    update public.supply_purchase_order_lines l set
      spec = u.spec, note = u.note, for_product = u.for_product,
      material_grade = u.material_grade, finish = u.finish,
      dimension_text = u.dimension_text, warranty_text = u.warranty_text,
      extra = u.extra
    from jsonb_populate_recordset(null::public.supply_purchase_order_lines, coalesce(p_updates, '[]'::jsonb)) u
    where l.id = u.id and l.po_id = p_po_id;

    insert into public.supply_po_adjustment_lsx (adjustment_id, production_order_id)
    select a.id, x.id
    from public.supply_po_adjustments a
    cross join (select distinct unnest(coalesce(p_lsx_ids, '{}'::uuid[])) as id) x
    where a.po_id = p_po_id and a.seq = v_seq
    on conflict do nothing;

    if jsonb_array_length(coalesce(p_prices, '[]'::jsonb)) = 0 then
      update public.supply_po_adjustments a
      set sent_note = 'Sửa thông tin đơn sau khi hàng đã về đủ'
      where a.po_id = p_po_id and a.seq = v_seq;
    end if;
  else
    v_seq := public.supply_po_apply_adjustment_v2(
      p_po_id, p_base_seq, p_actor, p_reason, p_updates, p_inserts,
      p_delete_ids, p_splits, v_h, p_record, p_cause, p_lsx_ids
    );
    -- `for_product` (0109) không có trong danh sách cột của hàm 0334.
    update public.supply_purchase_order_lines l set for_product = u.for_product
    from jsonb_populate_recordset(null::public.supply_purchase_order_lines, coalesce(p_updates, '[]'::jsonb)) u
    where l.id = u.id and l.po_id = p_po_id;
    update public.supply_purchase_order_lines l set for_product = u.for_product
    from jsonb_populate_recordset(null::public.supply_purchase_order_lines, coalesce(p_inserts, '[]'::jsonb)) u
    where l.po_id = p_po_id and l.sort_order = u.sort_order and u.for_product is not null;
  end if;

  -- ── đầu đơn ──
  update public.supply_purchase_orders po set
    production_order_id = case when v_doi ? 'production_order_id'
      then (v_doi->>'production_order_id')::uuid else po.production_order_id end,
    project_id = case when v_doi ? 'project_id'
      then (v_doi->>'project_id')::uuid else po.project_id end,
    supplier_id = case when v_doi ? 'supplier_id'
      then (v_doi->>'supplier_id')::uuid else po.supplier_id end,
    marketplace_shop = case when v_doi ? 'marketplace_shop'
      then v_doi->>'marketplace_shop' else po.marketplace_shop end,
    marketplace_tracking_no = case when v_doi ? 'marketplace_tracking_no'
      then v_doi->>'marketplace_tracking_no' else po.marketplace_tracking_no end,
    template = case when v_doi ? 'template'
      then v_doi->>'template' else po.template end,
    currency = case when v_doi ? 'currency'
      then v_doi->>'currency' else po.currency end,
    fx_rate = case when v_doi ? 'fx_rate'
      then (v_doi->>'fx_rate')::numeric else po.fx_rate end,
    fx_date = case
      when not (v_doi ? 'fx_rate') then po.fx_date
      when v_doi->>'fx_rate' is null then null
      else (now() at time zone 'Asia/Ho_Chi_Minh')::date end,
    discount_percent = case when v_h ? 'discount_percent'
      then (v_h->>'discount_percent')::numeric else po.discount_percent end,
    discount_after_vat = case when v_h ? 'discount_after_vat'
      then (v_h->>'discount_after_vat')::boolean else po.discount_after_vat end,
    discount_note = case when v_h ? 'discount_note'
      then v_h->>'discount_note' else po.discount_note end
  where po.id = p_po_id;

  if v_doi ? 'extra_lsx_ids' then
    delete from public.supply_po_extra_lsx x where x.po_id = p_po_id;
    insert into public.supply_po_extra_lsx (po_id, production_order_id)
    select distinct p_po_id, e.id::uuid
    from jsonb_array_elements_text(v_doi->'extra_lsx_ids') e(id);
    -- Đơn về đủ: hàm định giá không đụng phần chia, nên ghi lại theo lệnh mới ở đây.
    if coalesce(p_ve_du, false) then
      delete from public.supply_po_line_lsx x
      using public.supply_purchase_order_lines l
      where l.id = x.line_id and l.po_id = p_po_id;
      insert into public.supply_po_line_lsx (line_id, production_order_id, qty)
      select l.id, (s->>'production_order_id')::uuid, (s->>'qty')::numeric
      from jsonb_array_elements(coalesce(p_splits, '[]'::jsonb)) s
      join public.supply_purchase_order_lines l
        on l.id = (s->>'line_id')::uuid and l.po_id = p_po_id;
    end if;
  end if;

  if v_doi ? 'mau' then
    delete from public.supply_po_form_snapshots s where s.po_id = p_po_id;
    if jsonb_typeof(v_doi->'mau') = 'object' then
      insert into public.supply_po_form_snapshots (po_id, form_id, form_name, columns)
      values (
        p_po_id, (v_doi->'mau'->>'form_id')::uuid,
        v_doi->'mau'->>'form_name', v_doi->'mau'->'columns'
      );
    end if;
  end if;

  return jsonb_build_object('seq', v_seq, 'revalued', v_revalued);
end;
$$;

revoke all on function public.supply_po_sua_don(
  uuid, int, uuid, text, text, uuid[], boolean, jsonb, jsonb, uuid[], jsonb, jsonb, jsonb, jsonb, jsonb
) from public, anon, authenticated;
grant execute on function public.supply_po_sua_don(
  uuid, int, uuid, text, text, uuid[], boolean, jsonb, jsonb, uuid[], jsonb, jsonb, jsonb, jsonb, jsonb
) to service_role;
