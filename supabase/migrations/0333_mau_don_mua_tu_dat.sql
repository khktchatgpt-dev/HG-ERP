-- 0333_mau_don_mua_tu_dat.sql — MẪU ĐƠN MUA phòng Cung ứng tự sửa (26/12/2026).
--
-- Trước đây bộ cột của 14 mẫu đơn nằm cứng trong code (lib/po-fields PO_PRINT_ORDER).
-- CÁCH TÍNH TIỀN vẫn ở code theo `base_template`; chỉ BỘ CỘT (có cột nào, tên, thứ tự)
-- chuyển thành dữ liệu:
--   1. `supply_po_forms` — is_base = true: bộ cột đã sửa của một mẫu có sẵn (tối đa một dòng
--      mỗi mẫu; không có dòng = bộ cột gốc trong code). is_base = false: mẫu phòng tự đặt.
--      columns = [{ "key": "@name", "label": "…" }] — khoá theo lib/po-form.
--   2. `supply_po_form_snapshots` — bộ cột CHỤP vào từng đơn lúc lập / lúc chọn lại mẫu, nên
--      sửa mẫu không đổi tờ của đơn đã lập. Không có dòng = bộ cột gốc trong code.
--
-- RLS: hai bảng mới ENABLE, không policy — anon chặn, secret key của server bypass.
-- Chỉ THÊM bảng; mã cũ trên main không đọc → áp trước khi mã lên main an toàn.
-- Idempotent: if not exists; trigger drop-then-create.

create table if not exists public.supply_po_forms (
  id            uuid primary key default gen_random_uuid(),
  base_template text not null,
  name          text not null check (char_length(name) between 1 and 80),
  is_base       boolean not null default false,
  columns       jsonb not null check (jsonb_typeof(columns) = 'array'),
  is_active     boolean not null default true,
  created_by    uuid references public.users (id) on delete set null,
  updated_by    uuid references public.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create unique index if not exists supply_po_forms_base_uq
  on public.supply_po_forms (base_template) where is_base;
create unique index if not exists supply_po_forms_name_uq
  on public.supply_po_forms (lower(name)) where is_active and not is_base;

drop trigger if exists supply_po_forms_updated_at on public.supply_po_forms;
create trigger supply_po_forms_updated_at
  before update on public.supply_po_forms
  for each row execute function public.set_updated_at();

create table if not exists public.supply_po_form_snapshots (
  po_id      uuid primary key references public.supply_purchase_orders (id) on delete cascade,
  form_id    uuid references public.supply_po_forms (id) on delete set null,
  form_name  text not null,
  columns    jsonb not null check (jsonb_typeof(columns) = 'array'),
  created_at timestamptz not null default now()
);

create index if not exists supply_po_form_snapshots_form_idx
  on public.supply_po_form_snapshots (form_id);

alter table public.supply_po_forms enable row level security;
alter table public.supply_po_form_snapshots enable row level security;
