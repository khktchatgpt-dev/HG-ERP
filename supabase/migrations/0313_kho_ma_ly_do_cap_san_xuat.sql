-- 0313 — MÃ LÝ DO X8 "Cấp cho sản xuất" (cấp cho tổ / khoán, KHÔNG gắn lệnh).
--
-- BỐI CẢNH. Từ 04/12/2026 Kho tự phân phối: phiếu xuất không chọn lệnh sản xuất, chỉ
-- ghi nơi nhận + lý do. X1 "Cấp cho lệnh SX" đòi lệnh nên không dùng được nữa, và ô Lý
-- do của màn Xuất hàng chỉ còn X6 "Xuất dùng chung · sửa chữa" / X7 "Xuất khác" — không
-- mã nào nói đúng việc chính của Kho là cấp vật tư cho tổ sản xuất.
--
-- ĐO 09/12/2026: 33 phiếu xuất gõ tay từ 05/12, cả 33 chọn X6 và không phiếu nào ghi diễn
-- giải — trong đó 32 phiếu cấp cho tổ / khoán sản xuất (Tổ Phôi, Tổ Sơn, Khoán Hàn Nguội…).
-- Mã lý do mất nghĩa phân loại, báo cáo N-X-T dồn hết vào cột "Khác".
--
-- LÀM GÌ: thêm MỘT dòng vào `warehouse_reason_codes`. Không bảng mới, không đổi cột, không
-- sửa dòng sổ nào. `requires = {department}` như X6 (phải có nơi nhận); `affects_cost =
-- false` vì không gắn lệnh nên không vào giá thành của lệnh nào. `sort_order = 55` để đứng
-- ngay sau X1 — cùng thứ tự với `lib/kho-ma-ly-do.ts` (test canh hai bên khớp nhau).
--
-- RLS: không đổi — `warehouse_reason_codes` đã ENABLE, không policy (0197): anon chặn,
-- secret key bypass. Idempotent (`on conflict do nothing`). Phiếu cũ KHÔNG gắn lại mã.

insert into public.warehouse_reason_codes
  (code, name, direction, requires, needs_approval, affects_cost, sort_order)
values
  ('X8', 'Cấp cho sản xuất',             'out',  '{department}',       false, false, 55)
on conflict (code) do nothing;
