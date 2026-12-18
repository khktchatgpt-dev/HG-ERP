-- 0324_phieu_gia_cong.sql — GIA CÔNG NGOÀI B2: phiếu giao / nhận / chuyển điểm (một nhịp).
--
-- Bản vẽ B2 https://claude.ai/artifact/CqEaovg9cit5uZL1ZyqpsR (B2-1…B2-10 duyệt 18/12/2026).
-- B2-1 đổi Q5: KHÔNG dùng lại bảng phiếu giao tổ (0289 bắt buộc chi tiết + công đoạn + tổ,
-- hai nhịp; lệnh đi ngoài trọn SP không có chi tiết nào) — bảng riêng, chép CÁCH làm.
--
--   1. `production_outsource_docs` — một phiếu. kind: giao (xưởng → điểm) · nhan (điểm →
--      xưởng) · chuyen (điểm A → điểm B, Q13). Chuyển có move_kind: lam_xong (A làm xong
--      khoảng của A, đạt của A = số B ký — Q15) hoặc nguyen_trang (đổi điểm giữa chừng,
--      không cộng sản lượng). Số phiếu `PGC-yyyy-nnnn` qua next_doc_code('PGC').
--   2. `production_outsource_lines` — một phương án (0322) trên phiếu. Nghĩa cột theo loại:
--        giao   qty = SL giao
--        nhan   qty = đạt · defect_qty = lỗi về (trừ "ở điểm", không cộng sản lượng — B2-3)
--        chuyen qty = A báo giao · signed_qty = B ký nhận · to_plan_id = phương án của B
--      production_order_id chép từ phương án để lọc theo lệnh không phải nối.
--   3. `production_outsource_doc_log` — một dòng mỗi lượt "Lưu thay đổi" (như 0312).
--   4. `production_outsource_plans.stopped` không cần: ngừng dùng ĐIỂM là
--      supply_suppliers.is_active = false (đã có), chặn ở service (B2-10).
--
-- KHÔNG xoá `production_outsource_entries` (0 dòng) ở đây: mã cũ trên main
-- (outsource.service / LsxOutsourcePanel) còn đọc nó — gỡ sau khi mã mới lên main.
-- Mã cũ trên main không đọc bảng nào ở đây → áp trước khi mã lên main an toàn.
-- RLS: bảng mới ENABLE, không policy — anon chặn, secret key của server bypass.
-- Idempotent: if not exists; trigger drop-then-create.

create table if not exists public.production_outsource_docs (
  id              uuid primary key default gen_random_uuid(),
  doc_no          text not null unique,
  kind            text not null check (kind in ('giao', 'nhan', 'chuyen')),
  move_kind       text check (move_kind in ('lam_xong', 'nguyen_trang')),
  supplier_id     uuid not null references public.supply_suppliers (id) on delete restrict,
  to_supplier_id  uuid references public.supply_suppliers (id) on delete restrict,
  entry_date      date not null,
  partner_name    text check (partner_name is null or char_length(partner_name) <= 100),
  paper_no        text check (paper_no is null or char_length(paper_no) <= 40),
  note            text check (note is null or char_length(note) <= 500),
  created_by      uuid references public.users (id) on delete set null,
  updated_by      uuid references public.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint production_outsource_docs_chuyen_ck check (
    (kind = 'chuyen' and move_kind is not null and to_supplier_id is not null
       and to_supplier_id <> supplier_id)
    or (kind <> 'chuyen' and move_kind is null and to_supplier_id is null)
  )
);

create index if not exists production_outsource_docs_supplier_idx
  on public.production_outsource_docs (supplier_id, entry_date desc);
create index if not exists production_outsource_docs_to_supplier_idx
  on public.production_outsource_docs (to_supplier_id) where to_supplier_id is not null;
create index if not exists production_outsource_docs_date_idx
  on public.production_outsource_docs (entry_date desc);

drop trigger if exists production_outsource_docs_updated_at on public.production_outsource_docs;
create trigger production_outsource_docs_updated_at
  before update on public.production_outsource_docs
  for each row execute function public.set_updated_at();

alter table public.production_outsource_docs enable row level security;

create table if not exists public.production_outsource_lines (
  id                  uuid primary key default gen_random_uuid(),
  doc_id              uuid not null
    references public.production_outsource_docs (id) on delete cascade,
  plan_id             uuid not null
    references public.production_outsource_plans (id) on delete restrict,
  to_plan_id          uuid
    references public.production_outsource_plans (id) on delete restrict,
  production_order_id uuid not null
    references public.production_orders (id) on delete cascade,
  qty                 numeric(14, 2) not null default 0 check (qty >= 0),
  defect_qty          numeric(14, 2) not null default 0 check (defect_qty >= 0),
  signed_qty          numeric(14, 2) check (signed_qty is null or signed_qty >= 0),
  note                text check (note is null or char_length(note) <= 300),
  created_at          timestamptz not null default now(),
  constraint production_outsource_lines_has_qty
    check (qty > 0 or defect_qty > 0 or coalesce(signed_qty, 0) > 0)
);

create index if not exists production_outsource_lines_doc_idx
  on public.production_outsource_lines (doc_id);
create index if not exists production_outsource_lines_plan_idx
  on public.production_outsource_lines (plan_id);
create index if not exists production_outsource_lines_to_plan_idx
  on public.production_outsource_lines (to_plan_id) where to_plan_id is not null;
create index if not exists production_outsource_lines_lsx_idx
  on public.production_outsource_lines (production_order_id);

alter table public.production_outsource_lines enable row level security;

create table if not exists public.production_outsource_doc_log (
  id         uuid primary key default gen_random_uuid(),
  doc_id     uuid not null references public.production_outsource_docs (id) on delete cascade,
  changes    jsonb not null default '[]'::jsonb,
  reason     text,
  actor_id   uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists production_outsource_doc_log_doc_idx
  on public.production_outsource_doc_log (doc_id, created_at desc);

alter table public.production_outsource_doc_log enable row level security;
