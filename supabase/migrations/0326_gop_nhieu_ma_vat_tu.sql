-- 0326_gop_nhieu_ma_vat_tu.sql — GỘP NHIỀU MÃ VẬT TƯ MỘT LƯỢT (B1 bản vẽ
-- Tu9K1Epu63Qn5F1nerD22P, chủ dự án duyệt Q1–Q8 ngày 21/12/2026).
--
--   Thay hàm hai mã của 0325 (áp tay 20/12, chưa màn nào gọi, không ghi sổ vết) bằng:
--   · warehouse_material_ref_count(id)        — mã đã nằm ở đâu chưa (13 bảng khoá
--                                               ngoại + 2 bảng mã chữ). Dùng cho luật ĐVT.
--   · warehouse_merge_checks(keep, drops[])   — MỘT danh sách điều kiện: hộp xem trước
--                                               bày ✓/✗, hàm gộp chặn bằng chính nó.
--   · warehouse_merge_preview(keep, drops[])  — điều kiện + thứ sẽ chuyển + tên trên đơn
--                                               mua gần nhất (Q1) + số chỗ dùng từng mã.
--   · warehouse_merge_materials_many(keep, drops[], name, actor) — gộp trong MỘT giao dịch.
--
--   Luật đã chốt:
--   · Q2 mã bỏ XOÁ HẲN; sổ vết ghi "gộp vào" trên mã bỏ trước khi xoá (khoá ngoại
--     SET NULL nên dòng còn lại, tra theo material_code) + "gộp từ" trên mã giữ.
--   · Q3 nhiều mã một lượt: vướng một điều kiện là không gộp mã nào.
--   · Q4 đợt kiểm CÒN MỞ (open/counting/review) có mã nào trong số này → chặn. Đợt đã
--     duyệt / huỷ có cả hai mã → cộng hai dòng đếm thành dòng của mã giữ (khoá duy nhất
--     (stocktake_id, material_id) không cho hai dòng cùng mã).
--   · Q5 khác ĐVT chỉ được khi mã khác ĐVT chưa dùng ở đâu; sau gộp giữ ĐVT mã giữ.
--   · BOM chụp của lệnh (khoá (lệnh, SP, mã chữ)) có cả hai mã → cộng định mức về dòng
--     mã giữ. Bảng có khoá (cha, mã) còn lại (định mức SP, khuôn, nhu cầu / chọn NCC của
--     lệnh, giá NCC cùng ngày, kỳ giá) → chặn, người dùng gỡ dòng trùng trước.
--
--   RLS: không thêm bảng. Hàm SECURITY INVOKER, chỉ service_role được EXECUTE (thu hồi
--   PUBLIC/anon/authenticated) — gọi từ server bằng secret key.
--   Idempotent: drop function if exists + create or replace; revoke/grant chạy lại được.

drop function if exists public.warehouse_merge_materials(uuid, uuid, text);

-- ── Mã đã nằm ở đâu chưa ────────────────────────────────────────────────────
create or replace function public.warehouse_material_ref_count(p_id uuid)
returns bigint
language sql
stable
set search_path = public
as $$
  select
      (select count(*) from supply_purchase_order_lines where material_id = p_id)
    + (select count(*) from warehouse_movements where material_id = p_id)
    + (select count(*) from warehouse_stocktake_lines where material_id = p_id)
    + (select count(*) from warehouse_purchase_request_lines where material_id = p_id)
    + (select count(*) from warehouse_period_costs where material_id = p_id)
    + (select count(*) from warehouse_price_log where material_id = p_id)
    + (select count(*) from technical_bom_lines where material_id = p_id)
    + (select count(*) from technical_die_materials where material_id = p_id)
    + (select count(*) from production_components where material_id = p_id)
    + (select count(*) from supply_supplier_prices where material_id = p_id)
    + (select count(*) from supply_lsx_needs where material_id = p_id)
    + (select count(*) from supply_lsx_material_plan where material_id = p_id)
    + (select count(*) from supply_lsx_sourcing where material_id = p_id)
    + (select count(*) from warehouse_material_units where material_id = p_id)
    + (select count(*) from technical_product_parts p
         join warehouse_materials m on m.code = p.material_code where m.id = p_id)
    + (select count(*) from production_order_boms b
         join warehouse_materials m on m.code = b.material_code where m.id = p_id)
$$;

-- ── Điều kiện trước khi gộp — một nguồn cho hộp xem trước và hàm gộp ───────
create or replace function public.warehouse_merge_checks(p_keep uuid, p_drops uuid[])
returns jsonb
language plpgsql
stable
set search_path = public
as $$
declare
  k warehouse_materials%rowtype;
  r record;
  v_ids uuid[];
  v_ca text;
  v_n bigint;
  v_txt text;
  v_loi text[] := '{}';
  v_ok text[] := '{}';
  v_out jsonb := '[]'::jsonb;
begin
  select * into k from warehouse_materials where id = p_keep;
  if not found then
    raise exception 'Không gộp được: mã giữ không còn trong danh mục — tải lại trang';
  end if;
  if coalesce(cardinality(p_drops), 0) = 0 then
    raise exception 'Không gộp được: chọn thêm ít nhất một mã để gộp vào %', k.code;
  end if;
  if p_keep = any(p_drops) then
    raise exception 'Không gộp được: mã giữ % nằm trong danh sách mã bỏ', k.code;
  end if;
  select count(*) into v_n from warehouse_materials where id = any(p_drops);
  if v_n <> (select count(distinct x) from unnest(p_drops) x) then
    raise exception 'Không gộp được: có mã đã bị xoá hoặc gộp ở nơi khác — tải lại danh mục';
  end if;
  v_ids := p_drops || p_keep;
  v_ca := case when cardinality(v_ids) = 2 then 'cả hai mã' else 'từ hai mã trở lên trong số này' end;

  -- 1. Mã giữ đang dùng.
  v_out := v_out || jsonb_build_array(jsonb_build_object(
    'key', 'giu', 'ok', k.is_active,
    'cau', case when k.is_active then 'Mã giữ đang dùng (không ở Ngừng dùng)'
                else format('Mã giữ %s đang ở Ngừng dùng', k.code) end,
    'cach', case when not k.is_active then 'Dùng lại mã đó trước, hoặc chọn mã giữ khác.' end));

  -- 2. ĐVT (Q5): khác ĐVT chỉ được khi mã đó chưa dùng ở đâu.
  for r in
    select m.id, m.code, m.unit from warehouse_materials m
     where m.id = any(p_drops) and lower(btrim(m.unit)) <> lower(btrim(k.unit))
     order by m.code
  loop
    v_n := warehouse_material_ref_count(r.id);
    if v_n > 0 then
      v_loi := v_loi || format('%s tính %s, đã có số ở %s dòng', r.code, r.unit, v_n);
    else
      v_ok := v_ok || format('%s (%s)', r.code, r.unit);
    end if;
  end loop;
  v_out := v_out || jsonb_build_array(jsonb_build_object(
    'key', 'dvt', 'ok', cardinality(v_loi) = 0,
    'cau', case
      when cardinality(v_loi) > 0 then format('Khác ĐVT với %s (%s): %s — không cộng được',
                                              k.code, k.unit, array_to_string(v_loi, '; '))
      when cardinality(v_ok) > 0 then format('Khác ĐVT: %s chưa dùng ở đâu — sau gộp giữ ĐVT %s',
                                             array_to_string(v_ok, ', '), k.unit)
      else format('Cùng ĐVT: %s', k.unit) end,
    'cach', case when cardinality(v_loi) > 0
                 then 'Sửa ĐVT một mã cho đúng (hộp Sửa mã) rồi gộp, hoặc chọn mã giữ khác.' end));

  -- 3. Đợt kiểm còn mở (Q4).
  select string_agg(distinct s.code, ', ') into v_txt
    from warehouse_stocktakes s
    join warehouse_stocktake_lines l on l.stocktake_id = s.id
   where s.status in ('open', 'counting', 'review') and l.material_id = any(v_ids);
  v_out := v_out || jsonb_build_array(jsonb_build_object(
    'key', 'dot_kiem', 'ok', v_txt is null,
    'cau', case when v_txt is null then 'Không đợt kiểm kho nào đang mở có các mã này'
                else format('Đợt kiểm %s đang đếm dở có mã trong số này — gộp giữa đợt thì số đếm vỡ', v_txt) end,
    'cach', case when v_txt is not null then 'Duyệt hoặc huỷ đợt đó rồi gộp.' end));

  -- 4. Định mức SP / khuôn: khoá (SP, mã), (khuôn, mã).
  select count(*) into v_n from (
    select product_id from technical_bom_lines where material_id = any(v_ids)
     group by product_id having count(distinct material_id) > 1
    union all
    select die_id from technical_die_materials where material_id = any(v_ids)
     group by die_id having count(distinct material_id) > 1) x;
  v_out := v_out || jsonb_build_array(jsonb_build_object(
    'key', 'dinh_muc', 'ok', v_n = 0,
    'cau', case when v_n = 0 then format('Không định mức SP / khuôn nào có %s', v_ca)
                else format('%s định mức SP / khuôn có %s', v_n, v_ca) end,
    'cach', case when v_n > 0 then 'Gỡ bớt dòng trùng ở định mức / khuôn đó rồi gộp.' end));

  -- 5. Lệnh: nhu cầu + NCC đã chọn — khoá (lệnh, mã).
  select count(*) into v_n from (
    select production_order_id from supply_lsx_needs where material_id = any(v_ids)
     group by production_order_id having count(distinct material_id) > 1
    union all
    select production_order_id from supply_lsx_sourcing where material_id = any(v_ids)
     group by production_order_id having count(distinct material_id) > 1) x;
  v_out := v_out || jsonb_build_array(jsonb_build_object(
    'key', 'lenh', 'ok', v_n = 0,
    'cau', case when v_n = 0 then format('Không lệnh nào có nhu cầu / chọn NCC cho %s', v_ca)
                else format('%s lệnh có nhu cầu / chọn NCC cho %s', v_n, v_ca) end,
    'cach', case when v_n > 0 then 'Gỡ bớt dòng trùng ở Kế hoạch mua của lệnh rồi gộp.' end));

  -- 6. Giá NCC cùng ngày — khoá (NCC, mã, ngày hiệu lực).
  select count(*) into v_n from (
    select 1 from supply_supplier_prices where material_id = any(v_ids)
     group by supplier_id, valid_from having count(distinct material_id) > 1) x;
  v_out := v_out || jsonb_build_array(jsonb_build_object(
    'key', 'gia_ncc', 'ok', v_n = 0,
    'cau', case when v_n = 0 then format('Không NCC nào có giá cùng ngày cho %s', v_ca)
                else format('%s NCC có giá cùng ngày cho %s', v_n, v_ca) end,
    'cach', case when v_n > 0 then 'Xoá bớt một giá trùng ngày ở bảng giá NCC rồi gộp.' end));

  -- 7. Kỳ giá đã chốt — khoá (kỳ, mã).
  select count(*) into v_n from (
    select period_id from warehouse_period_costs where material_id = any(v_ids)
     group by period_id having count(distinct material_id) > 1) x;
  v_out := v_out || jsonb_build_array(jsonb_build_object(
    'key', 'ky_gia', 'ok', v_n = 0,
    'cau', case when v_n = 0 then format('Không kỳ giá kho nào đã chốt %s', v_ca)
                else format('%s kỳ giá kho đã chốt %s', v_n, v_ca) end,
    'cach', case when v_n > 0 then 'Mở lại kỳ giá đó rồi gộp.' end));

  return v_out;
end;
$$;

-- ── Xem trước: điều kiện + thứ sẽ chuyển + tên gợi ý ───────────────────────
create or replace function public.warehouse_merge_preview(p_keep uuid, p_drops uuid[])
returns jsonb
language plpgsql
stable
set search_path = public
as $$
declare
  v_ids uuid[] := p_drops || p_keep;
  v_codes text[];
  v_checks jsonb;
  v_ten jsonb;
begin
  v_checks := warehouse_merge_checks(p_keep, p_drops);
  select array_agg(code) into v_codes from warehouse_materials where id = any(p_drops);

  -- Q1: tên đang in trên đơn mua GẦN NHẤT trong các mã đã tích (đơn in tên dòng,
  -- dòng không ghi tên riêng thì in tên mã). Đơn huỷ không tính.
  select jsonb_build_object('ten', coalesce(nullif(btrim(l.line_name), ''), m.name),
                            'don', o.code, 'ma', m.code)
    into v_ten
    from supply_purchase_order_lines l
    join supply_purchase_orders o on o.id = l.po_id
    join warehouse_materials m on m.id = l.material_id
   where l.material_id = any(v_ids) and o.status <> 'cancelled'
   order by o.created_at desc, l.sort_order desc nulls last
   limit 1;

  return jsonb_build_object(
    'checks', v_checks,
    'ten_don', v_ten,
    'dung', (select jsonb_object_agg(id, warehouse_material_ref_count(id))
               from warehouse_materials where id = any(v_ids)),
    'chuyen', jsonb_build_object(
      'don_mua', (select jsonb_build_object('n', count(*),
                    'ma', coalesce(jsonb_agg(distinct o.code), '[]'::jsonb))
                    from supply_purchase_order_lines l
                    join supply_purchase_orders o on o.id = l.po_id
                   where l.material_id = any(p_drops)),
      'so_kho', (select jsonb_build_object('n', (select count(*) from warehouse_movements
                                                 where material_id = any(p_drops)),
                   'ma', coalesce(jsonb_agg(x.j order by x.ngay desc), '[]'::jsonb))
                   from (select jsonb_build_object(
                                  'ma', coalesce(d.code, mv.ref_no, '—'),
                                  'chieu', mv.direction, 'sl', mv.qty,
                                  'ngay', coalesce(d.doc_date, (mv.created_at at time zone 'Asia/Ho_Chi_Minh')::date)) j,
                                coalesce(d.doc_date, (mv.created_at at time zone 'Asia/Ho_Chi_Minh')::date) ngay
                           from warehouse_movements mv
                           left join warehouse_docs d on d.id = mv.doc_id
                          where mv.material_id = any(p_drops)
                          order by 2 desc
                          limit 8) x),
      'dot_kiem', (select jsonb_build_object('n', (select count(*) from warehouse_stocktake_lines
                                                   where material_id = any(p_drops)),
                     'ma', coalesce(jsonb_agg(jsonb_build_object(
                             'ma', s.code, 'tt', s.status,
                             'cong', exists (select 1 from warehouse_stocktake_lines kl
                                              where kl.stocktake_id = s.id and kl.material_id = p_keep))
                             order by s.code), '[]'::jsonb))
                     from warehouse_stocktake_lines l
                     join warehouse_stocktakes s on s.id = l.stocktake_id
                    where l.material_id = any(p_drops)),
      'dinh_muc_sp', (select jsonb_build_object('n', count(*),
                        'ma', coalesce(jsonb_agg(distinct t.code), '[]'::jsonb))
                        from technical_product_parts p
                        left join technical_products t on t.id = p.product_id
                       where p.material_code = any(v_codes)),
      'bom_lenh', (select jsonb_build_object('n', count(*),
                     'ma', coalesce(jsonb_agg(distinct po.code), '[]'::jsonb))
                     from production_order_boms b
                     left join production_orders po on po.id = b.production_order_id
                    where b.material_code = any(v_codes)),
      'khac', jsonb_build_object(
        'gia_ncc', (select count(*) from supply_supplier_prices where material_id = any(p_drops)),
        'de_nghi', (select count(*) from warehouse_purchase_request_lines where material_id = any(p_drops)),
        'lenh', (select count(*) from supply_lsx_needs where material_id = any(p_drops))
              + (select count(*) from supply_lsx_material_plan where material_id = any(p_drops))
              + (select count(*) from supply_lsx_sourcing where material_id = any(p_drops)),
        'dinh_muc_khac', (select count(*) from technical_bom_lines where material_id = any(p_drops))
              + (select count(*) from technical_die_materials where material_id = any(p_drops))
              + (select count(*) from production_components where material_id = any(p_drops)),
        'lich_su_gia', (select count(*) from warehouse_price_log where material_id = any(p_drops))
              + (select count(*) from warehouse_period_costs where material_id = any(p_drops)),
        'dvt_phu', (select count(*) from warehouse_material_units where material_id = any(p_drops)))
    ));
end;
$$;

-- ── Gộp — một giao dịch, chặn bằng đúng warehouse_merge_checks ─────────────
create or replace function public.warehouse_merge_materials_many(
  p_keep uuid,
  p_drops uuid[],
  p_name text default null,
  p_actor uuid default null
) returns jsonb
language plpgsql
set search_path = public
as $$
declare
  k warehouse_materials%rowtype;
  d record;
  v_loi text;
  v_n int;
  v_moved int := 0;
  v_ton numeric;
  v_ton_tong numeric := 0;
  v_ds text[] := '{}';
  v_codes text[] := '{}';
  v_name text;
begin
  -- Khoá các mã theo thứ tự id: hai người gộp chéo cùng lúc không kẹt nhau.
  perform 1 from warehouse_materials where id = any(p_drops || p_keep) order by id for update;

  select string_agg((c->>'cau') || coalesce(' — ' || (c->>'cach'), ''), ' · ')
    into v_loi
    from jsonb_array_elements(warehouse_merge_checks(p_keep, p_drops)) c
   where not (c->>'ok')::boolean;
  if v_loi is not null then
    raise exception 'Không gộp được: %', v_loi;
  end if;

  select * into k from warehouse_materials where id = p_keep;

  for d in select id, code, name from warehouse_materials where id = any(p_drops) order by code loop
    -- Tồn đọc từ đúng view màn Tồn kho dùng (một nguồn số).
    select coalesce((select on_hand from warehouse_stock where material_id = d.id), 0) into v_ton;
    v_ton_tong := v_ton_tong + v_ton;

    -- Đơn vị phụ: bỏ dòng trùng ĐVT mã giữ đã có (khoá (mã, ĐVT)), còn lại chuyển.
    delete from warehouse_material_units u
     where u.material_id = d.id
       and (lower(btrim(u.unit)) = lower(btrim(k.unit))
            or exists (select 1 from warehouse_material_units x
                        where x.material_id = p_keep
                          and lower(btrim(x.unit)) = lower(btrim(u.unit))));
    get diagnostics v_n = row_count; v_moved := v_moved + v_n;
    update warehouse_material_units set material_id = p_keep where material_id = d.id;
    get diagnostics v_n = row_count; v_moved := v_moved + v_n;

    -- Đợt kiểm đã duyệt / huỷ có cả hai mã (Q4): cộng dòng đếm vào dòng mã giữ.
    update warehouse_stocktake_lines kl set
      system_qty = case when kl.system_qty is null and dl.system_qty is null then null
                        else coalesce(kl.system_qty, 0) + coalesce(dl.system_qty, 0) end,
      counted_qty = case when kl.counted_qty is null and dl.counted_qty is null then null
                         else coalesce(kl.counted_qty, 0) + coalesce(dl.counted_qty, 0) end,
      diff = case when kl.diff is null and dl.diff is null then null
                  else coalesce(kl.diff, 0) + coalesce(dl.diff, 0) end,
      book_qty_frozen = case when kl.book_qty_frozen is null and dl.book_qty_frozen is null then null
                             else coalesce(kl.book_qty_frozen, 0) + coalesce(dl.book_qty_frozen, 0) end,
      note = concat_ws(' · ', nullif(kl.note, ''), nullif(dl.note, ''), 'gộp từ ' || d.code)
      from warehouse_stocktake_lines dl
     where dl.material_id = d.id and dl.stocktake_id is not null
       and kl.stocktake_id = dl.stocktake_id and kl.material_id = p_keep;
    get diagnostics v_n = row_count; v_moved := v_moved + v_n;
    delete from warehouse_stocktake_lines dl
     where dl.material_id = d.id and dl.stocktake_id is not null
       and exists (select 1 from warehouse_stocktake_lines kl
                    where kl.stocktake_id = dl.stocktake_id and kl.material_id = p_keep);
    update warehouse_stocktake_lines set material_id = p_keep where material_id = d.id;
    get diagnostics v_n = row_count; v_moved := v_moved + v_n;

    -- BOM chụp của lệnh: cùng (lệnh, SP) có cả hai mã → cộng định mức về dòng mã giữ.
    update production_order_boms kb
       set qty_per_unit = coalesce(kb.qty_per_unit, 0) + coalesce(xb.qty_per_unit, 0)
      from production_order_boms xb
     where xb.material_code = d.code and kb.material_code = k.code
       and kb.production_order_id = xb.production_order_id and kb.product_id = xb.product_id;
    get diagnostics v_n = row_count; v_moved := v_moved + v_n;
    delete from production_order_boms xb
     where xb.material_code = d.code
       and exists (select 1 from production_order_boms kb
                    where kb.material_code = k.code
                      and kb.production_order_id = xb.production_order_id
                      and kb.product_id = xb.product_id);
    update production_order_boms set material_code = k.code where material_code = d.code;
    get diagnostics v_n = row_count; v_moved := v_moved + v_n;
    update technical_product_parts set material_code = k.code where material_code = d.code;
    get diagnostics v_n = row_count; v_moved := v_moved + v_n;

    -- Bảng khoá ngoại còn lại — khoá duy nhất (cha, mã) đã kiểm ở warehouse_merge_checks.
    update supply_purchase_order_lines set material_id = p_keep where material_id = d.id;
    get diagnostics v_n = row_count; v_moved := v_moved + v_n;
    update warehouse_movements set material_id = p_keep where material_id = d.id;
    get diagnostics v_n = row_count; v_moved := v_moved + v_n;
    update warehouse_purchase_request_lines set material_id = p_keep where material_id = d.id;
    get diagnostics v_n = row_count; v_moved := v_moved + v_n;
    update warehouse_period_costs set material_id = p_keep where material_id = d.id;
    get diagnostics v_n = row_count; v_moved := v_moved + v_n;
    update warehouse_price_log set material_id = p_keep where material_id = d.id;
    get diagnostics v_n = row_count; v_moved := v_moved + v_n;
    update technical_bom_lines set material_id = p_keep where material_id = d.id;
    get diagnostics v_n = row_count; v_moved := v_moved + v_n;
    update technical_die_materials set material_id = p_keep where material_id = d.id;
    get diagnostics v_n = row_count; v_moved := v_moved + v_n;
    update production_components set material_id = p_keep where material_id = d.id;
    get diagnostics v_n = row_count; v_moved := v_moved + v_n;
    update supply_supplier_prices set material_id = p_keep where material_id = d.id;
    get diagnostics v_n = row_count; v_moved := v_moved + v_n;
    update supply_lsx_needs set material_id = p_keep where material_id = d.id;
    get diagnostics v_n = row_count; v_moved := v_moved + v_n;
    update supply_lsx_material_plan set material_id = p_keep where material_id = d.id;
    get diagnostics v_n = row_count; v_moved := v_moved + v_n;
    update supply_lsx_sourcing set material_id = p_keep where material_id = d.id;
    get diagnostics v_n = row_count; v_moved := v_moved + v_n;

    -- Sổ vết (Q2): dòng "gộp vào" trên mã bỏ. Xoá mã thì khoá ngoại về null, dòng
    -- còn lại theo material_code — ô tìm tra mã cũ ra mã giữ qua đây.
    insert into warehouse_material_changes
      (material_id, material_code, field, before_value, after_value, actor_id, source, source_ref)
    values (d.id, d.code, 'merged_into', d.name, k.code, p_actor, 'merge', k.code);

    -- Còn dòng nào trỏ tới mà chưa chuyển thì khoá ngoại chặn ở đây, cả giao dịch huỷ.
    delete from warehouse_materials where id = d.id;

    v_ds := v_ds || format('%s · %s', d.code, d.name);
    v_codes := v_codes || d.code;
  end loop;

  v_name := nullif(btrim(coalesce(p_name, '')), '');
  if v_name is not null and v_name <> k.name then
    update warehouse_materials set name = v_name where id = p_keep;
    insert into warehouse_material_changes
      (material_id, material_code, field, before_value, after_value, actor_id, source, source_ref)
    values (p_keep, k.code, 'name', k.name, v_name, p_actor, 'merge', array_to_string(v_codes, ', '));
  end if;

  insert into warehouse_material_changes
    (material_id, material_code, field, before_value, after_value, actor_id, source, source_ref)
  values (p_keep, k.code, 'merged_from', array_to_string(v_ds, ' ; '),
          format('%s dòng chuyển sang · tồn %s%s %s', v_moved,
                 case when v_ton_tong >= 0 then '+' else '' end, trim_scale(v_ton_tong), k.unit),
          p_actor, 'merge', array_to_string(v_codes, ', '));

  return jsonb_build_object(
    'keep_code', k.code,
    'drop_codes', to_jsonb(v_codes),
    'moved', v_moved,
    'ton_chuyen', v_ton_tong,
    'name', coalesce(v_name, k.name));
end;
$$;

revoke all on function public.warehouse_material_ref_count(uuid) from public, anon, authenticated;
revoke all on function public.warehouse_merge_checks(uuid, uuid[]) from public, anon, authenticated;
revoke all on function public.warehouse_merge_preview(uuid, uuid[]) from public, anon, authenticated;
revoke all on function public.warehouse_merge_materials_many(uuid, uuid[], text, uuid)
  from public, anon, authenticated;
grant execute on function public.warehouse_material_ref_count(uuid) to service_role;
grant execute on function public.warehouse_merge_checks(uuid, uuid[]) to service_role;
grant execute on function public.warehouse_merge_preview(uuid, uuid[]) to service_role;
grant execute on function public.warehouse_merge_materials_many(uuid, uuid[], text, uuid)
  to service_role;
