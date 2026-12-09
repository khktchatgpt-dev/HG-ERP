-- 0314 — ĐƠN VỊ KHÁC của một mã vật tư (nhiều đơn vị, quy về ĐVT kho).
--
-- BỐI CẢNH (09/12/2026). PNK-2026-0299: ba mã long đền nhựa mua theo Kg (hoá đơn,
-- giá 70.000 đ/kg) nhưng tổ xin theo CON — NCC ghi tay 1 kg = 1.200 con. Màn Xuất
-- chỉ nhận số theo ĐVT kho, nên Kho phải tự chia (300 con = 0,25 kg); gõ 300 là sổ
-- hiểu 300 kg. Không chỉ kg: thùng → cuộn → mét, bì → con cũng vậy. Chủ dự án duyệt
-- mô hình "một đơn vị gốc + danh sách đơn vị khác" (SAP Alternative UoM, Odoo UoM).
--
-- LÀM GÌ: bảng `warehouse_material_units` — mỗi dòng "1 <unit> = <factor> <ĐVT kho>".
--   · ĐVT kho (`warehouse_materials.unit`) VẪN là đơn vị duy nhất của sổ: tồn, giá,
--     đơn mua, số sang MISA không đổi. Bảng này chỉ để ĐỔI khi gõ / khi in.
--   · Mọi đơn vị quy thẳng về ĐVT kho (không xích đơn vị này qua đơn vị kia), nên đổi
--     giữa hai đơn vị bất kỳ là một phép chia: a → b = factor_a / factor_b.
--   · `factor` có thể < 1 (1 con = 1/1200 kg). Lưu numeric không giới hạn số lẻ để
--     1/1200 không bị làm tròn thành 0,0008 (lệch 4% ở 1.200 con).
--   · Một mã không có hai dòng cùng tên đơn vị (không phân biệt hoa thường).
--   · Ô "đóng gói mua" (`pack_size` / `pack_unit`, 0124) của Cung ứng GIỮ NGUYÊN —
--     chưa gộp vào đây để không đụng màn đơn mua.
--
-- RLS: ENABLE, không policy — anon bị chặn, secret key (server) bypass. Ghi chỉ qua
-- API Kho (`warehouse.material.update`). Idempotent: chạy lại an toàn.

create table if not exists public.warehouse_material_units (
  id          uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.warehouse_materials(id) on delete cascade,
  unit        text not null check (length(trim(unit)) between 1 and 30),
  factor      numeric not null check (factor > 0),
  created_by  uuid references public.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create unique index if not exists warehouse_material_units_mat_unit_uq
  on public.warehouse_material_units (material_id, lower(trim(unit)));

drop trigger if exists warehouse_material_units_updated_at on public.warehouse_material_units;
create trigger warehouse_material_units_updated_at
  before update on public.warehouse_material_units
  for each row execute function public.set_updated_at();

alter table public.warehouse_material_units enable row level security;

comment on table public.warehouse_material_units is
  'Đơn vị khác của vật tư: 1 unit = factor ĐVT kho (warehouse_materials.unit). Sổ vẫn ghi theo ĐVT kho (0314).';
