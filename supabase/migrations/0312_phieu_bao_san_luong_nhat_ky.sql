-- 0312: NHẬT KÝ SỬA PHIẾU BÁO SẢN LƯỢNG (08/12/2026, bản vẽ khu Thống kê WufCimq4…,
-- Artboard C — trang phiếu `/thongke/phieu/<số>`, tab "Lịch sử sửa").
--
-- Từ Bước 4 phiếu sửa được cả ĐẦU PHIẾU (ngày ghi sổ · tổ · ca · số người · giờ ·
-- ghi chú) lẫn dòng (Đạt · Lỗi · Sửa lại · lý do / ghi chú), ba thống kê sửa được phiếu
-- của nhau. `production_entry_edit_log` (0308) chỉ giữ số Đạt / Lỗi của TỪNG DÒNG nên
-- không có chỗ cho "ngày 07/12 → 05/12" hay "xoá dòng". Bảng này ghi MỘT dòng cho mỗi
-- lượt "Lưu thay đổi" của một phiếu: ai · lúc nào · lý do (tuỳ chọn, Q3) · danh sách
-- thay đổi `[{nhan, truoc, sau}]` đã dựng thành chữ ở máy chủ. Chỉ chèn, không sửa.
--
--   · 0308 vẫn được ghi song song cho dòng đổi số — Sổ công đoạn và tab "Đã sửa" đọc nó.
--   · doc_id `on delete cascade`: lịch sử thuộc về phiếu; xoá phiếu thì trang phiếu
--     cũng không còn để bày.
--
-- RLS: enable row level security, KHÔNG policy — anon bị chặn, khoá bí mật (server)
-- bypass, như mọi bảng khác. Idempotent.
-- Mã ghi / đọc bảng này NUỐT LỖI khi bảng chưa có: sửa phiếu vẫn thành, chỉ thiếu vết
-- (tab Lịch sử sửa nói rõ "chưa bật").

create table if not exists public.production_entry_doc_log (
  id uuid primary key default gen_random_uuid(),
  doc_id uuid not null references public.production_entry_docs(id) on delete cascade,
  changes jsonb not null default '[]'::jsonb,
  reason text,
  actor_id uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists production_entry_doc_log_doc_idx
  on public.production_entry_doc_log (doc_id, created_at desc);

alter table public.production_entry_doc_log enable row level security;
