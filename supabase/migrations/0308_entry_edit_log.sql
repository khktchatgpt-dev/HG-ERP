-- 0308: NHẬT KÝ SỬA SỔ SẢN LƯỢNG (01/12/2026, bản vẽ Sổ công đoạn GDwpPjrf…,
-- artboard C — ngăn sửa nhanh có ô "lý do sửa").
--
-- "Lưu thay đổi" (Sổ theo ngày) và ngăn sửa nhanh (Sổ công đoạn) ghi đè thẳng
-- `production_entries.qty / defect_qty`, nên số cũ + ai sửa + vì sao biến mất.
-- Bảng này ghi MỘT dòng cho mỗi dòng sổ bị sửa số trong một lượt lưu: trước →
-- sau, lý do (gõ tự do, tuỳ chọn ở DB — ngăn sửa nhanh bắt ≥ 5 ký tự ở client +
-- zod, Sổ theo ngày chưa bắt). Chỉ chèn, không sửa.
--
--   · entry_id `on delete set null`: dòng sổ bị xoá sau đó thì vết vẫn còn, nhờ
--     lệnh + công đoạn + ngày chụp lại.
--
-- RLS: enable row level security, KHÔNG policy — anon bị chặn, khoá bí mật
-- (server) bypass, như mọi bảng khác. Idempotent.
-- Mã ghi/đọc bảng này NUỐT LỖI khi bảng chưa có (áp sau mã lên main vẫn chạy).

create table if not exists public.production_entry_edit_log (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid references public.production_entries(id) on delete set null,
  production_order_id uuid references public.production_orders(id) on delete set null,
  stage text not null,
  entry_date date not null,
  qty_before numeric not null,
  qty_after numeric not null,
  defect_before numeric not null,
  defect_after numeric not null,
  reason text,
  actor_id uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists production_entry_edit_log_lsx_date_idx
  on public.production_entry_edit_log (production_order_id, entry_date, created_at desc);

create index if not exists production_entry_edit_log_entry_idx
  on public.production_entry_edit_log (entry_id, created_at desc);

alter table public.production_entry_edit_log enable row level security;
