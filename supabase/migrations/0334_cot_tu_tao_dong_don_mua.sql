-- 0334_cot_tu_tao_dong_don_mua.sql — CỘT PHÒNG CUNG ỨNG TỰ TẠO trên dòng đơn mua (26/12/2026).
--
-- Bước 2 của mẫu đơn mua tự sửa (0333). Định nghĩa cột (khoá u_…, tên, chữ / số) nằm trong
-- `columns` của mẫu và bản chụp theo đơn; GIÁ TRỊ từng dòng nằm ở cột `extra` mới:
--   { "u_1a2b3c4d": "PO-778", "u_9f8e7d6c": 12.5 }
-- Chỉ để ghi và in: không tính tiền, không vào kho, không vào công nợ.
--
-- supply_po_apply_adjustment (bản 0234) chép CỐ ĐỊNH danh sách cột dòng → dựng lại nguyên
-- văn, chỉ thêm `extra` ở lượt sửa và lượt chèn; thiếu là điều chỉnh đơn đã duyệt mất cột.
--
-- RLS: không bảng mới; supply_purchase_order_lines giữ nguyên (bật, không policy).
-- Idempotent. Mã cũ không gửi `extra` (null) → áp trước khi mã lên main an toàn.

alter table public.supply_purchase_order_lines
  add column if not exists extra jsonb;

alter table public.supply_purchase_order_lines
  drop constraint if exists supply_po_lines_extra_object;
alter table public.supply_purchase_order_lines
  add constraint supply_po_lines_extra_object
  check (extra is null or jsonb_typeof(extra) = 'object');

comment on column public.supply_purchase_order_lines.extra is
  'Giá trị các cột phòng tự tạo trong mẫu đơn mua (0334): { khoá u_… : chữ hoặc số }.';

create or replace function public.supply_po_apply_adjustment(
  p_po_id uuid, p_base_seq integer, p_actor uuid, p_reason text,
  p_updates jsonb, p_inserts jsonb, p_delete_ids uuid[], p_splits jsonb,
  p_header jsonb, p_record jsonb
)
returns integer
language plpgsql
security invoker
set search_path to ''
as $function$
declare
  v_status text;
  v_seq    int;
  v_bad    text;
  v_n      int;
begin
  select po.status into v_status
  from public.supply_purchase_orders po
  where po.id = p_po_id
  for update;
  if not found then
    raise exception 'PO_ADJ: Đơn đặt không tồn tại';
  end if;
  if v_status not in ('approved', 'ordered', 'confirmed', 'in_transit', 'partial') then
    raise exception 'PO_ADJ: Đơn đang ở bước "%" — chỉ điều chỉnh được đơn đã duyệt, đã gửi hoặc đang giao', v_status;
  end if;

  select coalesce(max(a.seq), 0) into v_seq
  from public.supply_po_adjustments a
  where a.po_id = p_po_id;
  if v_seq <> coalesce(p_base_seq, 0) then
    raise exception 'PO_ADJ_STALE: Đơn vừa được điều chỉnh (lần %) trong lúc bạn đang sửa — tải lại đơn rồi sửa tiếp', v_seq;
  end if;

  select string_agg(x.id::text, ', ') into v_bad
  from (
    select (u->>'id')::uuid as id from jsonb_array_elements(coalesce(p_updates, '[]'::jsonb)) u
    union all
    select d from unnest(coalesce(p_delete_ids, '{}'::uuid[])) d
  ) x
  where not exists (
    select 1 from public.supply_purchase_order_lines l
    where l.id = x.id and l.po_id = p_po_id
  );
  if v_bad is not null then
    raise exception 'PO_ADJ: Dòng không thuộc đơn này (%)', v_bad;
  end if;

  select string_agg(distinct coalesce(m.code, l.line_name, '?'), ', ') into v_bad
  from public.supply_purchase_order_lines l
  left join public.warehouse_materials m on m.id = l.material_id
  where l.id = any(coalesce(p_delete_ids, '{}'::uuid[]))
    and (
      exists (select 1 from public.warehouse_movements mv where mv.po_line_id = l.id)
      or exists (select 1 from public.accounting_supplier_invoice_lines il where il.po_line_id = l.id)
      or exists (
        select 1 from public.supply_po_shipment_lines sl
        join public.supply_po_shipments s on s.id = sl.shipment_id
        where sl.po_line_id = l.id and s.status in ('planned', 'arrived')
      )
    );
  if v_bad is not null then
    raise exception 'PO_ADJ: Không bỏ được dòng % — đã có hàng về, đã lên hoá đơn hoặc đang nằm trong đợt giao. Dùng "Chốt thiếu" hoặc gỡ khỏi đợt giao trước', v_bad;
  end if;

  select string_agg(format('%s (đặt %s, đã nhận %s)', coalesce(m.code, l.line_name, '?'), u.qty_ordered, r.qty_received), '; ') into v_bad
  from jsonb_populate_recordset(null::public.supply_purchase_order_lines, coalesce(p_updates, '[]'::jsonb)) u
  join public.supply_purchase_order_lines l on l.id = u.id
  left join public.warehouse_materials m on m.id = l.material_id
  join lateral (
    select coalesce(sum(case when mv.direction = 'in' then mv.qty + mv.qty_rejected
                             else -mv.qty end), 0) as qty_received
    from public.warehouse_movements mv
    where mv.po_line_id = u.id
  ) r on true
  where u.qty_ordered < r.qty_received - 1e-9;
  if v_bad is not null then
    raise exception 'PO_ADJ: Đặt thấp hơn số đã nhận: % — NCC không giao nữa thì dùng "Chốt thiếu"', v_bad;
  end if;

  select string_agg(format('%s (đặt %s, đợt giao đã hẹn %s)', coalesce(m.code, l.line_name, '?'), u.qty_ordered, p.planned), '; ') into v_bad
  from jsonb_populate_recordset(null::public.supply_purchase_order_lines, coalesce(p_updates, '[]'::jsonb)) u
  join public.supply_purchase_order_lines l on l.id = u.id
  left join public.warehouse_materials m on m.id = l.material_id
  join lateral (
    select coalesce(sum(sl.qty), 0) as planned
    from public.supply_po_shipment_lines sl
    join public.supply_po_shipments s on s.id = sl.shipment_id
    where sl.po_line_id = u.id and s.status in ('planned', 'arrived')
  ) p on true
  where u.qty_ordered < p.planned - 1e-9;
  if v_bad is not null then
    raise exception 'PO_ADJ: Đặt thấp hơn tổng đợt giao: % — sửa đợt giao ở tab Giao & nhận hàng trước', v_bad;
  end if;

  delete from public.supply_purchase_order_lines l
  where l.id = any(coalesce(p_delete_ids, '{}'::uuid[])) and l.po_id = p_po_id;

  update public.supply_purchase_order_lines l set
    (material_id, line_name, line_unit, qty_ordered, unit_price, price_basis,
     spec, qty2, unit2, note, sort_order, material_grade, dm_per_sp,
     qty_demand, qty_on_hand, die_code, weight_per_m, bar_length_m,
     dimension_text, finish, weight_per_unit, m3_per_unit, warranty_text,
     print_spec, line_kind,
     open_style, pcs_per_ctn, inner_l_mm, inner_w_mm, inner_h_mm, area_m2,
     price_per_m2, print_fee, carton_basis, pack_size, pack_unit, unit2_per_unit,
     extra)
  = (u.material_id, u.line_name, u.line_unit, u.qty_ordered, u.unit_price,
     coalesce(u.price_basis, 'unit'), u.spec, u.qty2, u.unit2, u.note,
     u.sort_order, u.material_grade, u.dm_per_sp, u.qty_demand, u.qty_on_hand,
     u.die_code, u.weight_per_m, u.bar_length_m, u.dimension_text, u.finish,
     u.weight_per_unit, u.m3_per_unit, u.warranty_text,
     u.print_spec, u.line_kind,
     u.open_style,
     u.pcs_per_ctn, u.inner_l_mm, u.inner_w_mm, u.inner_h_mm, u.area_m2,
     u.price_per_m2, u.print_fee, u.carton_basis, u.pack_size, u.pack_unit,
     u.unit2_per_unit, u.extra)
  from jsonb_populate_recordset(null::public.supply_purchase_order_lines, coalesce(p_updates, '[]'::jsonb)) u
  where l.id = u.id and l.po_id = p_po_id;

  insert into public.supply_purchase_order_lines
    (po_id, material_id, line_name, line_unit, qty_ordered, unit_price,
     price_basis, spec, qty2, unit2, note, sort_order, material_grade,
     dm_per_sp, qty_demand, qty_on_hand, die_code, weight_per_m, bar_length_m,
     dimension_text, finish, weight_per_unit, m3_per_unit, warranty_text,
     print_spec, line_kind,
     open_style, pcs_per_ctn, inner_l_mm, inner_w_mm, inner_h_mm, area_m2,
     price_per_m2, print_fee, carton_basis, pack_size, pack_unit, unit2_per_unit,
     extra)
  select
     p_po_id, u.material_id, u.line_name, u.line_unit, u.qty_ordered,
     u.unit_price, coalesce(u.price_basis, 'unit'), u.spec, u.qty2, u.unit2,
     u.note, u.sort_order, u.material_grade, u.dm_per_sp, u.qty_demand,
     u.qty_on_hand, u.die_code, u.weight_per_m, u.bar_length_m,
     u.dimension_text, u.finish, u.weight_per_unit, u.m3_per_unit,
     u.warranty_text,
     u.print_spec, u.line_kind,
     u.open_style, u.pcs_per_ctn, u.inner_l_mm, u.inner_w_mm,
     u.inner_h_mm, u.area_m2, u.price_per_m2, u.print_fee, u.carton_basis,
     u.pack_size, u.pack_unit, u.unit2_per_unit, u.extra
  from jsonb_populate_recordset(null::public.supply_purchase_order_lines, coalesce(p_inserts, '[]'::jsonb)) u;

  select count(*) into v_n
  from public.supply_purchase_order_lines l
  where l.po_id = p_po_id;
  if v_n = 0 then
    raise exception 'PO_ADJ: Đơn phải còn ít nhất một dòng — muốn bỏ cả đơn thì dùng "Huỷ đơn"';
  end if;

  delete from public.supply_po_line_lsx x
  where x.line_id in (
    select (u->>'id')::uuid from jsonb_array_elements(coalesce(p_updates, '[]'::jsonb)) u
  );
  insert into public.supply_po_line_lsx (line_id, production_order_id, qty)
  select
    coalesce(
      (s->>'line_id')::uuid,
      (select l.id from public.supply_purchase_order_lines l
       where l.po_id = p_po_id and l.sort_order = (s->>'sort_order')::int
       limit 1)
    ),
    (s->>'production_order_id')::uuid,
    (s->>'qty')::numeric
  from jsonb_array_elements(coalesce(p_splits, '[]'::jsonb)) s;

  update public.supply_purchase_orders po set
    vat_rate = case when p_header ? 'vat_rate'
                    then (p_header->>'vat_rate')::numeric else po.vat_rate end,
    discount_amount = case when p_header ? 'discount_amount'
                           then (p_header->>'discount_amount')::numeric else po.discount_amount end
  where po.id = p_po_id;

  insert into public.supply_po_adjustments (
    po_id, seq, reason, created_by, po_status, currency,
    subtotal_before, subtotal_after, discount_before, discount_after,
    vat_before, vat_after, total_before, total_after,
    delta_by_price, delta_by_qty, lines, header_changes
  ) values (
    p_po_id, v_seq + 1, btrim(p_reason), p_actor, v_status,
    coalesce(p_record->>'currency', 'VND'),
    (p_record->>'subtotal_before')::numeric, (p_record->>'subtotal_after')::numeric,
    coalesce((p_record->>'discount_before')::numeric, 0),
    coalesce((p_record->>'discount_after')::numeric, 0),
    (p_record->>'vat_before')::numeric, (p_record->>'vat_after')::numeric,
    (p_record->>'total_before')::numeric, (p_record->>'total_after')::numeric,
    coalesce((p_record->>'delta_by_price')::numeric, 0),
    coalesce((p_record->>'delta_by_qty')::numeric, 0),
    coalesce(p_record->'lines', '[]'::jsonb),
    p_record->'header_changes'
  );

  return v_seq + 1;
end;
$function$;
