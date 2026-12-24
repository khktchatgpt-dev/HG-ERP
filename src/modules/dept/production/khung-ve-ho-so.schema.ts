import { z } from 'zod'

/**
 * Khung của bảng chi tiết → định mức hồ sơ sản phẩm (Phần 4, 24/12/2026).
 *
 * XEM: không gửi `product_id` = bảng tổng cả lệnh (sản phẩm nào lệch bao nhiêu dòng);
 * có `product_id` = bản xem trước của sản phẩm đó. `line_id` chọn bản khung của một dòng
 * lệnh cụ thể — bỏ trống thì máy chủ lấy bản nhiều dòng lệnh đang mang nhất.
 */
export const xemKhungVeHoSoSchema = z.object({
  product_id: z.string().uuid().optional(),
  line_id: z.string().uuid().optional(),
})
export type XemKhungVeHoSoInput = z.infer<typeof xemKhungVeHoSoSchema>

/**
 * GHI đúng bản đã xem: `phien` là dấu vết bản xem trước trả về (hai phía đổi thì máy chủ
 * từ chối); `bo` là các dòng khung chỉ hồ sơ có mà người bấm đã tick bỏ — không gửi thì
 * không dòng nào bị bỏ.
 */
export const khungVeHoSoSchema = z.object({
  product_id: z.string().uuid(),
  line_id: z.string().uuid().optional().nullable(),
  phien: z.string().trim().min(1).max(32),
  bo: z.array(z.string().uuid()).max(500).default([]),
})
export type KhungVeHoSoInput = z.infer<typeof khungVeHoSoSchema>
