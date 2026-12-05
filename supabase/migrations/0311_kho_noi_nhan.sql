-- Bản vẽ https://claude.ai/artifact/XPaESqZXtiSYfWvDcP5QHf, chủ dự án duyệt 05/12/2026
-- (Q1–Q5): DANH MỤC "NƠI NHẬN" cho phiếu xuất / hoàn kho. Trước đó nơi nhận là chữ tự
-- gõ (`warehouse_docs.counterparty`) nên "Khoán Lâm" / "khoán lâm nguội" là hai nơi và
-- không truy vết gộp được; ERP lại chỉ có 23 phòng ban, thiếu 6 tổ khoán + Hàn Mẫu +
-- Hoàn thiện Xưởng 2 + Văn phòng/Bảo vệ/Nhà bếp mà Kho đang giữ sổ riêng trên Excel.
--
-- - `warehouse_recipients`: ba nhóm `grp` = to (tổ sản xuất) · khoan · khac. `department_id`
--   nối về phòng ban khi có (tổ trong cây tổ chức); nơi chỉ Kho biết thì để trống.
-- - `warehouse_docs.recipient_id`: nơi nhận của phiếu; `counterparty` vẫn ghi TÊN để phiếu
--   in và màn cũ không đổi. Phiếu cũ để trống — Sổ xuất theo nơi nhận khớp thêm theo tên.
--
-- RLS: ENABLE, không policy (anon chặn, secret key bypass). Idempotent. Không nạp lịch sử
-- Excel (chủ dự án: "không nạp" — sẽ trừ tồn lần hai). Sau khi áp: "sync types".

create table if not exists public.warehouse_recipients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  grp text not null default 'khac' check (grp in ('to', 'khoan', 'khac')),
  department_id uuid references public.departments (id) on delete set null,
  sort integer not null default 0,
  active boolean not null default true,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists warehouse_recipients_name_uq
  on public.warehouse_recipients (lower(btrim(name)));

drop trigger if exists trg_warehouse_recipients_updated on public.warehouse_recipients;
create trigger trg_warehouse_recipients_updated
  before update on public.warehouse_recipients
  for each row execute function public.set_updated_at();

alter table public.warehouse_recipients enable row level security;

alter table public.warehouse_docs
  add column if not exists recipient_id uuid
    references public.warehouse_recipients (id) on delete set null;

create index if not exists warehouse_docs_recipient_idx
  on public.warehouse_docs (recipient_id) where recipient_id is not null;

-- Nạp: mọi phòng ban/tổ hiện có (tổ → 'to', còn lại → 'khac') ...
insert into public.warehouse_recipients (name, grp, department_id)
select d.name,
       case when d.name ~* '^tổ\s' or d.name ~* '^cắt vải$' then 'to' else 'khac' end,
       d.id
from public.departments d
on conflict do nothing;

-- ... và các nơi nhận Kho đang giữ sổ riêng trên Excel mà ERP chưa có.
insert into public.warehouse_recipients (name, grp) values
  ('Tổ Hàn Mẫu', 'to'),
  ('Hoàn Thiện Xưởng 2', 'to'),
  ('Khoán Lâm (Nguội)', 'khoan'),
  ('Khoán Thúy', 'khoan'),
  ('Khoán Hàn Nguội — Nhánh', 'khoan'),
  ('Khoán Sự', 'khoan'),
  ('Khoán Trọng', 'khoan'),
  ('Khoán Lai (Hàn)', 'khoan'),
  ('Văn phòng + Bảo vệ + Nhà bếp', 'khac')
on conflict do nothing;

comment on table public.warehouse_recipients is
  'Danh mục nơi nhận khi xuất / hoàn kho (tổ, khoán, khác). 0311.';
comment on column public.warehouse_docs.recipient_id is
  'Nơi nhận của phiếu xuất / hoàn kho — truy vết "đã xuất gì cho nơi này". 0311.';
