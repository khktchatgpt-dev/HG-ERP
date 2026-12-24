import { laLoaiMua } from '@/lib/vat-tu-lenh-ho-so'

/**
 * Hồ sơ SP đã có ĐỊNH MỨC SẢN XUẤT chưa (24/12/2026) — MỘT phép kiểm cho mọi chỗ khu Sản
 * xuất hỏi câu này:
 *  · "chờ Kỹ thuật" ở Lộ trình công đoạn, Giao tổ & hạn, Vào việc, Bảng chi tiết;
 *  · tự nạp bảng chi tiết lúc duyệt lệnh, và nút "Nạp từ BOM";
 *  · "có định mức (n dòng), chưa nạp vào lệnh" ở Ghi sản lượng;
 *  · "Khởi tạo hồ sơ SP" từ bảng chi tiết của xưởng.
 *
 * Trước đó câu hỏi là "hồ sơ có dòng định mức nào không". Từ khi Cung ứng ghi được vật tư
 * mua vào định mức hồ sơ (bảng kê mua → hồ sơ, sửa từng dòng ở tab Định mức), câu ấy sai:
 * hồ sơ chỉ có ngũ kim, bao bì do Cung ứng ghi vẫn chưa có gì để xưởng làm theo, nhưng
 *  · sản phẩm thôi hiện "chờ Kỹ thuật";
 *  · bảng chi tiết của lệnh tự nạp chỉ gồm hàng mua — mà có bảng rồi thì không nạp lại, nên
 *    khung khai sau ở hồ sơ không còn tự xuống lệnh;
 *  · xưởng không khởi tạo được hồ sơ từ bảng của mình vì "hồ sơ đã có dòng".
 *
 * Có định mức sản xuất khi hồ sơ có dòng VÀ một trong hai:
 *  · có ít nhất một dòng khung hoặc gỗ — nhóm mà người chỉ có quyền vật tư mua không ghi
 *    được (`laLoaiMua`, cùng luật với `chanSuaDongMua`);
 *  · `bom_status = 'done'` — cờ chỉ người có quyền định mức đầy đủ mới nâng (bản Cung ứng
 *    ghi đặt 'drawing'). Nhờ nó sản phẩm KHÔNG có khung, như nệm rời, vẫn được tính.
 */
export function coDinhMucSanXuat(input: {
  /** `group_code` của MỌI dòng định mức của sản phẩm. */
  nhom: readonly (string | null | undefined)[]
  bomStatus: string | null | undefined
}): boolean {
  if (input.nhom.length === 0) return false
  return input.bomStatus === 'done' || input.nhom.some((g) => !laLoaiMua(g))
}
