-- 0327 · Bỏ sổ gia công CŨ `production_outsource_entries` (0040 → 0084 → 0171).
--
-- Gia công ngoài nay đi bằng phương án (0322) + phiếu giao / nhận / chuyển điểm
-- (0324: production_outsource_docs / _lines / _doc_log). Mã đọc / ghi bảng cũ
-- (outsource.repo/.service, hai route API, tab "Gia công ngoài" của LsxDetailView,
-- phần cộng NHẬN VỀ trong entries.service, đếm dòng ở components.repo) đã gỡ và
-- lên main TRƯỚC khi áp file này — đúng luật "DB không đi trước mã".
--
-- Đo 21/12/2026: 0 dòng, không view / hàm / trigger / FK nào trỏ tới bảng.
-- An toàn: lỡ có dòng phát sinh thì DỪNG (raise), không xoá dữ liệu im lặng.
-- RLS: không đổi bảng nào khác. Idempotent: bảng đã bỏ thì bỏ qua.

do $$
begin
  if to_regclass('public.production_outsource_entries') is null then
    return;
  end if;
  if exists (select 1 from public.production_outsource_entries) then
    raise exception 'production_outsource_entries còn dữ liệu — không bỏ bảng; chuyển sang phiếu gia công (0324) trước';
  end if;
  drop table public.production_outsource_entries;
end $$;
