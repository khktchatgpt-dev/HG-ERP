-- 0329: BẢNG KÊ MUA THEO SẢN PHẨM — định mức mua do Cung ứng giữ (B1, 22/12/2026).
--
-- Vì sao cần: lệnh 02/26-27 ROSCO (IBIZA) không có BOM Kỹ thuật dùng được cho việc
-- mua; người mua đặt theo sáu file BOM nằm NGOÀI hệ thống, nên không màn nào trả lời
-- được "sản phẩm này còn thiếu gì phải đặt, hàng về tới đâu". Ba chỗ đang có đều
-- không chứa nổi:
--   * supply_lsx_needs: lệnh × mã × số cần — không có sản phẩm, không có định mức,
--     bắt buộc có mã (vật tư CHƯA ĐẶT thường chưa có mã).
--   * technical_product_parts: dòng mang cụm + lộ trình công đoạn của Thống kê, và
--     các view nhu cầu (NPL theo lệnh, Kế hoạch mua) đọc thẳng từ đó — nạp bản nháp
--     chưa rà vào là đổi số màn đang chạy. Mỗi dòng chỉ một mã (chữ).
--   * Đm/sp trên dòng đơn mua: chỉ có khi đã đặt.
--
-- Hai bảng:
--   supply_product_needs           mỗi dòng = một SẢN PHẨM × một vật tư cần mua.
--                                  Khoá theo sản phẩm, KHÔNG theo lệnh → lệnh sau có
--                                  cùng sản phẩm dùng lại.
--   supply_product_need_materials  dòng bảng kê ↔ mã trong danh mục vật tư (0..n mã).
--                                  Một vật tư hay được đặt bằng hai mã (Tán rút M8 =
--                                  NK-0212 + BUL0261); một mã có khi dùng cho nhiều
--                                  cỡ (BB-0148: bốn cỡ hộp chèn) → spec_match.
--
-- Nguyên tắc (chủ dự án duyệt 22/12/2026, bản vẽ C2Y45DeGwmSi9Q1qhqaSgr bản 2):
--   * Cần = SL sản phẩm của lệnh × qty_per_product. per_buy_unit = số đơn vị bảng kê
--     trong MỘT đơn vị mua (104 sợi / bì): cần mua = làm tròn LÊN (cần ÷ per_buy_unit).
--   * VẬT TƯ Ở MỨC LỆNH: các dòng của những sản phẩm khác nhau là MỘT vật tư khi
--     chung một mã đã chọn (cùng spec_match) HOẶC cùng shared_name. Cần của chúng
--     cộng lại rồi mới so với đơn. shared_name sinh ra vì file BOM gọi cùng một thứ
--     bằng nhiều tên ("Bì kít bỏ VT" / "Túi VT" / "Túi vật tư") và thứ CHƯA ĐẶT thì
--     chưa có mã để gom — không có nó thì "còn phải đặt" bị xé theo từng sản phẩm.
--   * Số đặt / số về KHÔNG lưu ở đây: tính sống từ đơn mua + phiếu nhập của lệnh
--     theo các mã ở bảng nối. Đơn nháp không tính là đã đặt.
--   * no_compare: không so cần – đặt (mua theo tấm rồi cắt, foam quấn, màng co), kèm
--     no_compare_reason để màn nói được vì sao. Khung sắt không nằm trong bảng kê
--     (chốt 21/11: khung không đặt theo định mức). qty_per_product trống = file
--     không ghi số → cũng không so được.
--   * reviewed_at trống = dòng máy ghép CHƯA ai rà. uncertain = chỗ máy chưa chắc
--     (định mức lấy từ đơn mua, số đã sửa so với file, còn câu hỏi) → rà trước.
--   * is_suggestion (bảng nối): mã máy GỢI Ý cho dòng chưa có đơn, chỉ để xem tồn
--     kho — KHÔNG tính là đã đặt, KHÔNG dùng để gom vật tư, tới khi người rà chọn.
--   * spec_match: chỉ tính dòng đơn có quy cách khớp (so dãy số, "660x165x190").
--
-- GỘP MÃ (0326): `warehouse_merge_materials_many` liệt kê TAY từng bảng trỏ tới
--   warehouse_materials rồi xoá mã bị gộp. Bảng nối dùng `on delete restrict` (mất
--   mã im lặng thì dòng báo "chưa có đơn" giả), nên migration này THAY hàm đó bằng
--   đúng bản 0326 + ba câu lệnh cho bảng nối (tìm "0329 ·" trong thân hàm). Ai sửa
--   hàm gộp sau này phải chép từ file NÀY. Hàm gộp MỘT mã đời 0325
--   (`warehouse_merge_materials`) app không còn gọi nên không sửa — chạy tay với
--   mã đang nằm trong bảng kê sẽ bị FK chặn (báo lỗi, không mất dữ liệu).
--   Xoá hẳn một mã: `materialsRepo.usage` đếm thêm bảng nối (cùng commit).
--
-- THỨ TỰ: áp migration này TRƯỚC khi mã lên main — `usage` đếm bảng nối, bảng chưa
--   có thì hộp Xoá mã / tab "Có thể trùng" của Kho báo lỗi đếm.
--
-- RLS: enable row level security, KHÔNG policy (anon bị chặn, secret key bypass) —
--   cùng tư thế mọi bảng supply_*. Idempotent: if not exists / drop-create trigger /
--   create or replace function (quyền execute của hàm giữ nguyên qua replace).

create table if not exists public.supply_product_needs (
  id                uuid primary key default gen_random_uuid(),
  product_id        uuid not null
                      references public.technical_products(id) on delete cascade,
  group_name        text not null,
  name              text not null,
  spec              text,
  unit              text,
  qty_per_product   numeric(18, 6)
                      check (qty_per_product is null or qty_per_product >= 0),
  buy_unit          text,
  per_buy_unit      numeric(18, 6)
                      check (per_buy_unit is null or per_buy_unit > 0),
  shared_name       text,
  no_compare        boolean not null default false,
  no_compare_reason text,
  uncertain         boolean not null default false,
  source            text not null default 'manual'
                      check (source in ('file_bom', 'po', 'manual')),
  source_note       text,
  note              text,
  question          text,
  question_to       text,
  sort_order        integer not null default 0,
  reviewed_at       timestamptz,
  reviewed_by       uuid references public.users(id) on delete set null,
  created_by        uuid references public.users(id) on delete set null,
  updated_by        uuid references public.users(id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists supply_product_needs_product_idx
  on public.supply_product_needs (product_id, sort_order);

drop trigger if exists supply_product_needs_set_updated_at on public.supply_product_needs;
create trigger supply_product_needs_set_updated_at
  before update on public.supply_product_needs
  for each row execute function public.set_updated_at();

alter table public.supply_product_needs enable row level security;

create table if not exists public.supply_product_need_materials (
  id            uuid primary key default gen_random_uuid(),
  need_id       uuid not null
                  references public.supply_product_needs(id) on delete cascade,
  material_id   uuid not null
                  references public.warehouse_materials(id) on delete restrict,
  spec_match    text,
  is_suggestion boolean not null default false,
  created_at    timestamptz not null default now(),
  unique (need_id, material_id)
);

create index if not exists supply_product_need_materials_material_idx
  on public.supply_product_need_materials (material_id);

alter table public.supply_product_need_materials enable row level security;

-- ── Hàm gộp mã: bản 0326 nguyên văn + ba câu lệnh cho bảng nối (tìm "0329 ·") ──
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

    -- 0329 · bảng kê mua (supply_product_need_materials). Dòng bảng kê đã gắn sẵn
    -- mã giữ: mã bị gộp là mã ĐÃ CHỌN thì mã giữ cũng thành đã chọn, rồi bỏ dòng
    -- nối của mã bị gộp (unique need_id + material_id). Còn lại chuyển sang mã giữ.
    update supply_product_need_materials y set is_suggestion = false
     where y.material_id = p_keep and y.is_suggestion
       and exists (select 1 from supply_product_need_materials x
                    where x.need_id = y.need_id and x.material_id = d.id
                      and not x.is_suggestion);
    delete from supply_product_need_materials x
     where x.material_id = d.id
       and exists (select 1 from supply_product_need_materials y
                    where y.need_id = x.need_id and y.material_id = p_keep);
    update supply_product_need_materials set material_id = p_keep where material_id = d.id;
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
