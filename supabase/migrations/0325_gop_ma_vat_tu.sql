-- 0325_gop_ma_vat_tu.sql — GỘP HAI MÃ VẬT TƯ (chức năng "Gộp vào mã khác", 20/12/2026).
--
--   Hàm `warehouse_merge_materials(p_from, p_to, p_unit)`: chuyển MỌI dòng đang trỏ
--   tới mã nguồn sang mã giữ lại rồi xoá mã nguồn — trong MỘT giao dịch. Tồn là tổng
--   phiếu kho (warehouse_movements) nên chuyển phiếu là chuyển tồn. Mã chữ (định mức
--   SP, BOM lệnh) đổi theo mã giữ lại. Sổ vết (warehouse_material_changes) KHÔNG
--   chuyển: giữ mã cũ làm lịch sử (FK set null khi xoá, vẫn tra theo material_code).
--
--   Chặn trước (không đoán, không gộp một nửa): nếu hai mã cùng nằm trong một cha của
--   bảng có khoá duy nhất (định mức SP, đợt kiểm, giá NCC cùng ngày…) thì ném lỗi có
--   câu "Không gộp được: …", giao dịch huỷ, không dòng nào đổi.
--
--   RLS: bảng nguồn bật RLS không policy (anon chặn). Hàm này chỉ gọi từ server bằng
--   secret key → chỉ cấp EXECUTE cho service_role, thu hồi của PUBLIC/anon/authenticated
--   để khoá không gọi qua REST bằng anon key.
-- Idempotent: create or replace function; revoke/grant chạy lại được.

create or replace function public.warehouse_merge_materials(
  p_from uuid,
  p_to uuid,
  p_unit text default null
) returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_from_code text;
  v_to_code text;
  v_moved int := 0;
  v_n int;
begin
  if p_from = p_to then
    raise exception 'Không gộp được: chọn hai mã khác nhau';
  end if;

  select code into v_from_code from warehouse_materials where id = p_from for update;
  if not found then raise exception 'Không gộp được: mã nguồn không tồn tại'; end if;
  select code into v_to_code from warehouse_materials where id = p_to for update;
  if not found then raise exception 'Không gộp được: mã giữ lại không tồn tại'; end if;

  -- Chặn trước: cùng một cha có cả hai mã → khoá duy nhất (cha, material_id) vỡ.
  if exists (select 1 from technical_bom_lines a join technical_bom_lines b
             on b.product_id = a.product_id
             where a.material_id = p_from and b.material_id = p_to) then
    raise exception 'Không gộp được: một định mức SP đang có cả hai mã — gỡ một dòng trước';
  end if;
  if exists (select 1 from technical_die_materials a join technical_die_materials b
             on b.die_id = a.die_id
             where a.material_id = p_from and b.material_id = p_to) then
    raise exception 'Không gộp được: một khuôn đang có cả hai mã — gỡ một dòng trước';
  end if;
  if exists (select 1 from supply_lsx_needs a join supply_lsx_needs b
             on b.production_order_id = a.production_order_id
             where a.material_id = p_from and b.material_id = p_to) then
    raise exception 'Không gộp được: một lệnh có nhu cầu cả hai mã — gỡ một dòng trước';
  end if;
  if exists (select 1 from supply_lsx_sourcing a join supply_lsx_sourcing b
             on b.production_order_id = a.production_order_id
             where a.material_id = p_from and b.material_id = p_to) then
    raise exception 'Không gộp được: một lệnh đã chọn NCC cho cả hai mã — gỡ một dòng trước';
  end if;
  if exists (select 1 from supply_supplier_prices a join supply_supplier_prices b
             on b.supplier_id = a.supplier_id and b.valid_from = a.valid_from
             where a.material_id = p_from and b.material_id = p_to) then
    raise exception 'Không gộp được: một NCC đã có giá cùng ngày cho cả hai mã';
  end if;
  if exists (select 1 from warehouse_period_costs a join warehouse_period_costs b
             on b.period_id = a.period_id
             where a.material_id = p_from and b.material_id = p_to) then
    raise exception 'Không gộp được: một kỳ giá đã có cả hai mã';
  end if;
  if exists (select 1 from warehouse_stocktake_lines a join warehouse_stocktake_lines b
             on b.stocktake_id = a.stocktake_id
             where a.material_id = p_from and b.material_id = p_to) then
    raise exception 'Không gộp được: một đợt kiểm kho đã đếm cả hai mã — không gộp giữa đợt';
  end if;

  -- Đơn vị: chỉ đổi khi người dùng chọn (UI hỏi khi hai mã khác ĐVT).
  if p_unit is not null then
    update warehouse_materials set unit = p_unit where id = p_to;
  end if;

  -- Đơn vị phụ: bỏ dòng trùng ĐVT đã có ở mã giữ lại, còn lại chuyển sang.
  delete from warehouse_material_units u
   where u.material_id = p_from
     and exists (select 1 from warehouse_material_units k
                  where k.material_id = p_to and k.unit = u.unit);

  update supply_purchase_order_lines set material_id = p_to where material_id = p_from;
  get diagnostics v_n = row_count; v_moved := v_moved + v_n;
  update warehouse_movements set material_id = p_to where material_id = p_from;
  get diagnostics v_n = row_count; v_moved := v_moved + v_n;
  update warehouse_stocktake_lines set material_id = p_to where material_id = p_from;
  get diagnostics v_n = row_count; v_moved := v_moved + v_n;
  update warehouse_purchase_request_lines set material_id = p_to where material_id = p_from;
  get diagnostics v_n = row_count; v_moved := v_moved + v_n;
  update warehouse_period_costs set material_id = p_to where material_id = p_from;
  get diagnostics v_n = row_count; v_moved := v_moved + v_n;
  update warehouse_price_log set material_id = p_to where material_id = p_from;
  get diagnostics v_n = row_count; v_moved := v_moved + v_n;
  update technical_bom_lines set material_id = p_to where material_id = p_from;
  get diagnostics v_n = row_count; v_moved := v_moved + v_n;
  update technical_die_materials set material_id = p_to where material_id = p_from;
  get diagnostics v_n = row_count; v_moved := v_moved + v_n;
  update production_components set material_id = p_to where material_id = p_from;
  get diagnostics v_n = row_count; v_moved := v_moved + v_n;
  update supply_supplier_prices set material_id = p_to where material_id = p_from;
  get diagnostics v_n = row_count; v_moved := v_moved + v_n;
  update supply_lsx_needs set material_id = p_to where material_id = p_from;
  get diagnostics v_n = row_count; v_moved := v_moved + v_n;
  update supply_lsx_material_plan set material_id = p_to where material_id = p_from;
  get diagnostics v_n = row_count; v_moved := v_moved + v_n;
  update supply_lsx_sourcing set material_id = p_to where material_id = p_from;
  get diagnostics v_n = row_count; v_moved := v_moved + v_n;
  update warehouse_material_units set material_id = p_to where material_id = p_from;
  get diagnostics v_n = row_count; v_moved := v_moved + v_n;

  -- Mã chữ (định mức hồ sơ SP, BOM chụp của lệnh) — cùng việc renameCodeRefs làm.
  update technical_product_parts set material_code = v_to_code where material_code = v_from_code;
  get diagnostics v_n = row_count; v_moved := v_moved + v_n;
  update production_order_boms set material_code = v_to_code where material_code = v_from_code;
  get diagnostics v_n = row_count; v_moved := v_moved + v_n;

  -- Xoá mã nguồn. Còn dòng nào trỏ tới mà chưa chuyển thì khoá ngoại chặn ở đây,
  -- cả giao dịch huỷ — không để mã mồ côi.
  delete from warehouse_materials where id = p_from;

  return jsonb_build_object(
    'from_code', v_from_code,
    'to_code', v_to_code,
    'moved', v_moved
  );
end;
$$;

revoke all on function public.warehouse_merge_materials(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.warehouse_merge_materials(uuid, uuid, text)
  to service_role;
