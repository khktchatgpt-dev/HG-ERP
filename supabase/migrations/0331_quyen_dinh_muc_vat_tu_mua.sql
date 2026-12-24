-- 0331: QUYỀN SỬA ĐỊNH MỨC VẬT TƯ MUA Ở HỒ SƠ SẢN PHẨM (24/12/2026).
--
-- Chủ dự án 24/12: "trường hợp không có định mức hồ sơ sản phẩm, cung ứng phải lên
-- bảng kê cho từng loại và có thể cập nhật vào hồ sơ sản phẩm". Cung ứng lập bảng kê
-- mua (0329) ở màn "Vật tư theo lệnh"; từ bước này họ bấm cập nhật MỘT LOẠI của bảng
-- kê (ngũ kim, bao bì, nệm…) vào định mức hồ sơ sản phẩm.
--
-- Thêm khoá quyền `technical.bom.edit_mua`, HẸP hơn `technical.bom.edit`:
--   * chỉ mở thao tác `technical.bom.save_mua` (src/modules/core/rbac/actions.ts):
--     "cập nhật một loại của bảng kê mua vào hồ sơ", và thêm / sửa / xoá TỪNG DÒNG của
--     nhóm vật tư mua ở tab Định mức hồ sơ sản phẩm;
--   * KHÔNG mở cụm, lộ trình, các công cụ ghi cả lô (đọc file BOM, dán từ Excel, chép
--     từ SP khác);
--   * khung và gỗ bị chặn ở service (`productsService.capNhatDinhMucMua`,
--     `gacDongMua`) — chủ dự án 21/11/2026: khung, gỗ không đặt theo BOM.
-- Ai đã có `technical.bom.edit` (Kỹ thuật, Bán hàng, Giám đốc) thì làm được sẵn, không
-- cần khoá mới.
--
-- Gán cho: `supply_staff` (NV Cung ứng) và `supply_lead` (Trưởng phòng Cung ứng).
--
-- KHÔNG tạo bảng, không đổi cột — RLS không đổi. Idempotent, chạy lại an toàn.
-- THỨ TỰ: chỉ áp SAU KHI mã lên main. Áp trước thì vô hại (khoá chưa ai dùng), nhưng
--   để quyền đi cùng mã cho dễ dò (bẫy "DB đi trước code" 26/10/2026).

insert into public.permissions (key, label, domain, sort_order)
values ('technical.bom.edit_mua',
        'Sửa định mức vật tư mua ở hồ sơ SP', 'technical', 63)
on conflict (key) do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, v.pkey
from (values ('supply_staff', 'technical.bom.edit_mua'),
             ('supply_lead',  'technical.bom.edit_mua')) as v(rkey, pkey)
join public.roles r on r.key = v.rkey
on conflict do nothing;
