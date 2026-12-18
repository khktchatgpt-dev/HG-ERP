-- 0323 · Gắn nhãn Gia công cho NCC khai loại "Gia công …" (đan mây, nệm…)
--
-- Chỉ là cập nhật DỮ LIỆU, không đổi cấu trúc: 0322 mới gắn `is_outsource` theo tên
-- "Gia công…" hoặc theo việc đã có đơn mẫu Gia công. Đo 18/12/2026: còn 30 NCC khai
-- `type` "Gia công đan mây" (21) / "Gia công nệm" (9) chưa được gắn — chủ dự án chốt
-- 18/12: gắn cả 30, để Thống kê chọn được họ làm điểm gia công trong tab Làm ngoài.
--
-- RLS: không tạo bảng / view mới; `supply_suppliers` vẫn RLS bật, không policy.
-- Idempotent: chạy lại chỉ đụng dòng còn false. Không gỡ nhãn của ai.

update public.supply_suppliers
set is_outsource = true
where is_outsource = false
  and is_carrier = false
  and type ilike 'gia công%';
