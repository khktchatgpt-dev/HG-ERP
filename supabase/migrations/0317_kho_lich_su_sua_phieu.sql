-- 0317 · LỊCH SỬ SỬA PHIẾU KHO (09/12/2026)
--
-- Chủ dự án: "khi chỉnh sửa phiếu nhập chỉ có thể đảo phiếu chứ không cho sửa trực
-- tiếp". Từ nay "Sửa số lượng" đổi số NGAY TRÊN dòng sổ của phiếu (không sinh phiếu
-- đảo / phiếu điều chỉnh). Số gốc không còn trên phiếu nên mỗi lượt sửa ghi MỘT dòng
-- ở đây: ai, lúc nào, lý do, và từng dòng trước → sau (`changes`, máy chủ dựng).
--
-- RLS: bật, KHÔNG policy — khoá anon, khoá bí mật phía máy chủ đi qua (như mọi bảng).
-- Caveat: xoá phiếu thì xoá luôn lịch sử (cascade); người sửa nghỉ việc thì giữ dòng,
-- `edited_by` về null.

create table if not exists public.warehouse_doc_edit_log (
  id uuid primary key default gen_random_uuid(),
  doc_id uuid not null references public.warehouse_docs (id) on delete cascade,
  edited_by uuid references public.users (id) on delete set null,
  edited_at timestamptz not null default now(),
  reason text,
  -- [{ material_id, code, name, unit, truoc, sau }]
  changes jsonb not null default '[]'::jsonb,
  -- Câu người đọc: "NK-0236: 2 → 0 · NK-0042: 1 → 1,5"
  summary text not null
);

create index if not exists warehouse_doc_edit_log_doc_idx
  on public.warehouse_doc_edit_log (doc_id, edited_at desc);

alter table public.warehouse_doc_edit_log enable row level security;
