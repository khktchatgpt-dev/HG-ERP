-- 0316 — LOẠI HỆ SỐ của đơn vị khác + ĐƠN VỊ ĐÃ GÕ trên từng dòng sổ kho.
--
-- BỐI CẢNH (09/12/2026). Chủ dự án duyệt bộ luật 1–6 chống sai tồn khi nhập xuất theo
-- đơn vị khác (0314). Đo 90 ngày: 13/156 mã mua theo cây trả tiền theo kg có kg/cây lệch
-- > 2% giữa các đơn — hệ số "cân đo" thay đổi theo lô, hệ số "đóng gói" thì không.
--
-- LÀM GÌ:
--   · `warehouse_material_units.loai`: 'co_dinh' (1 Thùng = 24 Hộp — đúng mãi) hay
--     'uoc_luong' (1 Kg ≈ 650 Con — đổi theo lô). Màn bày "≈" cho loại ước lượng.
--     Dòng đã có (2 mã, Kg ↔ Con) là ước lượng — đúng mặc định.
--   · `warehouse_movements.unit_entered / qty_entered / factor_entered`: người gõ
--     "300 Con" thì sổ VẪN ghi qty = 0,25 (ĐVT kho), ba cột này giữ nguyên văn cái đã
--     gõ + hệ số LÚC ĐÓ. Sửa hệ số sau này không đụng sổ cũ; phiếu in bày lại đúng "300
--     Con"; và so được số con thực xuất với số kg đã nhập để báo hệ số trôi.
--     Ba cột đi cùng nhau: đủ cả ba hoặc trống cả ba.
--
-- RLS: không đổi (hai bảng đã ENABLE, không policy). Idempotent: chạy lại an toàn.

alter table public.warehouse_material_units
  add column if not exists loai text not null default 'uoc_luong';

alter table public.warehouse_material_units
  drop constraint if exists warehouse_material_units_loai_check;
alter table public.warehouse_material_units
  add constraint warehouse_material_units_loai_check
  check (loai in ('co_dinh', 'uoc_luong'));

comment on column public.warehouse_material_units.loai is
  'co_dinh = theo quy cách đóng gói (đúng mãi); uoc_luong = theo cân đo, đổi theo lô (0316).';

alter table public.warehouse_movements
  add column if not exists unit_entered text,
  add column if not exists qty_entered numeric(18, 6),
  add column if not exists factor_entered numeric;

alter table public.warehouse_movements
  drop constraint if exists warehouse_movements_entered_check;
alter table public.warehouse_movements
  add constraint warehouse_movements_entered_check
  check (
    (unit_entered is null and qty_entered is null and factor_entered is null)
    or (unit_entered is not null and qty_entered > 0 and factor_entered > 0)
  );

comment on column public.warehouse_movements.unit_entered is
  'Đơn vị người gõ trên phiếu khi khác ĐVT kho ("Con"); qty vẫn theo ĐVT kho (0316).';
comment on column public.warehouse_movements.qty_entered is
  'Số đã gõ theo unit_entered ("300"); qty = qty_entered × factor_entered (0316).';
comment on column public.warehouse_movements.factor_entered is
  'Hệ số lúc ghi: 1 unit_entered = factor_entered ĐVT kho. Sửa hệ số sau không đổi số này (0316).';
