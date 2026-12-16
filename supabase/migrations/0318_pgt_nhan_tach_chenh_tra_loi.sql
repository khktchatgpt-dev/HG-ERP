-- 0318_pgt_nhan_tach_chenh_tra_loi.sql — GIAO NHẬN BTP B2–B4 (bản vẽ YGuhv8bp…,
-- duyệt C1–C6 12/12/2026; kế hoạch G9joSdb7…, Q1–Q11).
--
--   B2 · NHẬN TÁCH Đạt / Lỗi / Thiếu / Thừa. `production_transfers.received_qty`
--        GIỮ nghĩa = ĐẠT (C1) — mọi nơi đang đọc nó làm khả dụng tổ sau tự đúng.
--        Thêm `defect_qty` (Lỗi, hàng đã về tổ nhận nhưng không dùng được) +
--        `defect_reason` (mã trong danh sách cố định ở lib/pgt-nhan, C2).
--        Thiếu = max(0, giao − đạt − lỗi), Thừa = max(0, đạt + lỗi − giao):
--        TÍNH, không lưu.
--   B3 · DÒNG CHÊNH `production_transfer_diffs`: sinh lúc nhận khi Lỗi / Thiếu /
--        Thừa > 0, đóng bằng một trong bốn cách (giao_bu · tra_sua · phe ·
--        chap_nhan) kèm lý do — không sửa phiếu gốc. Phế KHÔNG ghi sổ sản lượng
--        (C4). Đảo phiếu gốc thì dòng chênh của nó đóng theo (cach = 'dao').
--   B4 · PHIẾU TRẢ HÀNG LỖI: cùng bảng phiếu, `kind = 'tra_loi'`, số PTL-yyyy-nnnn,
--        nhận một nhịp (C5). `diff_id` = dòng chênh sinh ra nó. Phiếu giao lại
--        hàng đã sửa là phiếu thường mang `repair_doc_id` = phiếu trả.
--        Phiếu trả KHÔNG vào phép cộng đã giao / đã nhận như phiếu đảo — nó đo
--        "Lỗi đang sửa" = Σ trả − Σ giao lại.
--
-- Chỉ THÊM cột / bảng: mã đang chạy trên main không đọc tới (C6 — áp trước khi
-- mã lên main để thử trên máy).
-- RLS: bảng mới ENABLE, không policy — anon chặn, server secret key bypass.
-- Idempotent: if not exists / add column if not exists / on conflict do nothing.
-- Apply xong: "sync types" (database.types.ts đã vá tay kèm migration).

alter table public.production_transfers
  add column if not exists defect_qty numeric(14, 2) not null default 0
    check (defect_qty >= 0),
  add column if not exists defect_reason text;

alter table public.production_transfer_docs
  add column if not exists kind text not null default 'giao'
    check (kind in ('giao', 'tra_loi')),
  add column if not exists diff_id uuid,
  add column if not exists repair_doc_id uuid
    references public.production_transfer_docs (id) on delete set null;

create index if not exists idx_pgt_repair
  on public.production_transfer_docs (repair_doc_id) where repair_doc_id is not null;

create table if not exists public.production_transfer_diffs (
  id                  uuid primary key default gen_random_uuid(),
  transfer_id         uuid not null
    references public.production_transfers (id) on delete cascade,
  doc_id              uuid not null
    references public.production_transfer_docs (id) on delete cascade,
  production_order_id uuid not null
    references public.production_orders (id) on delete cascade,
  kind                text not null check (kind in ('loi', 'thieu', 'thua')),
  qty                 numeric(14, 2) not null check (qty > 0),
  status              text not null default 'mo' check (status in ('mo', 'xong')),
  cach                text check (cach in ('giao_bu', 'tra_sua', 'phe', 'chap_nhan', 'dao')),
  reason              text,
  ref_doc_id          uuid references public.production_transfer_docs (id) on delete set null,
  resolved_by         uuid references public.users (id) on delete set null,
  resolved_at         timestamptz,
  created_at          timestamptz not null default now()
);

create index if not exists idx_ptd_status on public.production_transfer_diffs (status, created_at);
create index if not exists idx_ptd_doc on public.production_transfer_diffs (doc_id);
create index if not exists idx_ptd_lsx on public.production_transfer_diffs (production_order_id);

alter table public.production_transfer_docs
  drop constraint if exists production_transfer_docs_diff_fk;
alter table public.production_transfer_docs
  add constraint production_transfer_docs_diff_fk
    foreign key (diff_id) references public.production_transfer_diffs (id) on delete set null;

comment on table public.production_transfer_diffs is
  'Dòng chênh giao nhận BTP (0318) — sinh khi nhận lệch, đóng bằng giao bù / trả sửa / phế / chấp nhận; không sửa phiếu gốc';

alter table public.production_transfer_diffs enable row level security;

insert into public.doc_templates
  (kind, label, prefix, pattern, seq_pad, reset_scope, title_vi, title_en,
   national_heading, form_no, signatures, default_terms)
values
  ('PTL', 'Phiếu trả hàng lỗi (bán thành phẩm)', 'PTL', '{prefix}-{yyyy}-{seq}', 4, 'year',
   'PHIẾU TRẢ HÀNG LỖI', 'DEFECT RETURN NOTE', false, null,
   '[{"role":"Tổ trả","hint":"ký, ghi rõ họ tên"},{"role":"Tổ nhận sửa","hint":"ký, ghi rõ họ tên"},{"role":"Thống kê","hint":"ký, ghi rõ họ tên"}]'::jsonb,
   '')
on conflict (kind) do nothing;
