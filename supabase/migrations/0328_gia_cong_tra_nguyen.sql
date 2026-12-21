-- 0328 · Gia công B3 — TRẢ NGUYÊN trên phiếu nhận (bản vẽ
-- https://claude.ai/artifact/9FkyYqfrpoDvLLAsf56VC5, duyệt B3-1…B3-5 21/12/2026).
--
-- Điểm trả lại hàng CHƯA làm (phôi lỗi của xưởng, thiếu phôi ghép, rút về…):
--   returned_qty  — trừ "ở điểm", KHÔNG cộng sản lượng khoảng; hàng về lại công
--                   đoạn liền trước khoảng ("đã giao ra điểm" giảm) — tính ở lib.
--   return_reason — phoi_loi · thieu_phoi · rut_ve · khac (bắt khi returned_qty > 0,
--                   kiểm ở zod + ràng buộc dưới).
-- Chỉ phiếu Nhận có số này (service kiểm); Giao / Chuyển giữ 0.
-- Chỉ THÊM cột + nới ràng buộc "dòng có số" — mã đang chạy không đọc tới, áp trước
-- khi mã lên main an toàn.
-- RLS: không đổi (bảng đã ENABLE, không policy). Idempotent: if not exists,
-- drop constraint if exists rồi tạo lại.

alter table public.production_outsource_lines
  add column if not exists returned_qty numeric(14, 2) not null default 0
    check (returned_qty >= 0),
  add column if not exists return_reason text
    check (return_reason is null or return_reason in ('phoi_loi', 'thieu_phoi', 'rut_ve', 'khac'));

alter table public.production_outsource_lines
  drop constraint if exists production_outsource_lines_has_qty;
alter table public.production_outsource_lines
  add constraint production_outsource_lines_has_qty
    check (qty > 0 or defect_qty > 0 or returned_qty > 0 or coalesce(signed_qty, 0) > 0);

alter table public.production_outsource_lines
  drop constraint if exists production_outsource_lines_return_reason_ck;
alter table public.production_outsource_lines
  add constraint production_outsource_lines_return_reason_ck
    check (returned_qty = 0 or return_reason is not null);
