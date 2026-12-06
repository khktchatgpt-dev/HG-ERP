import { z } from 'zod'

/** Hàng mắc (Đợt 3 §2.3) — hàng rào ở biên API. */

const oO = {
  material_id: z.string().uuid(),
  /** Null = lượng chưa gắn khu (dòng sổ trước 0193). */
  bin_id: z.string().uuid().optional().nullable(),
  qty: z.coerce.number().positive('Lượng phải lớn hơn 0'),
}

export const doiTrangThaiSchema = z.object({
  ...oO,
  from: z.enum(['ok', 'qc', 'blocked']),
  to: z.enum(['ok', 'qc', 'blocked']),
  /*
   * Lý do BẮT BUỘC cả hai chiều. Mở khoá là nói "tôi đã kiểm lại và hàng này
   * dùng được" — câu đó phải có người ký tên, nếu không thì trạng thái khoá
   * chỉ là một nút ai bấm cũng được.
   */
  reason: z.string().trim().min(1, 'Đổi trạng thái phải kèm lý do').max(500),
})

export const huyHangMacSchema = z.object({
  ...oO,
  reason: z.string().trim().min(1, 'Xuất huỷ bắt buộc ghi rõ nguyên nhân').max(500),
})

/** Mở khoá lô ở khu chờ (màn Hàng chờ xử lý, 06/12/2026). */
export const moKhoaSchema = z.object({
  ...oO,
  /** Kệ cất hàng sau khi mở khoá — trống thì để nguyên kệ cũ (thường là kệ khoá). */
  to_bin_id: z.string().uuid().nullable().optional(),
  reason: z.string().trim().min(3, 'Mở khoá phải ghi lý do (ít nhất 3 ký tự)').max(500),
})

/** Khoá lại hàng dùng được → khu chờ (khung mã ở Tồn kho, 06/12/2026). */
export const khoaLaiSchema = z.object({
  ...oO,
  reason: z.string().trim().min(3, 'Khoá hàng phải ghi lý do (ít nhất 3 ký tự)').max(500),
})

/** Trả NCC từ khu chờ — phải theo một sự cố Cung ứng đã quyết. */
export const traNccSchema = z.object({
  ...oO,
  issue_id: z.string().uuid(),
  reason: z.string().trim().max(500).default(''),
})
