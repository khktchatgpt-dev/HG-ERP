import { z } from 'zod'

/**
 * Nhịp 2 của "Tạo lệnh từ file Excel" — đi kèm file (multipart, trường `data`).
 * Máy chủ đọc LẠI file, không tin dòng client gửi; client chỉ gửi những gì Sale
 * quyết: khách, số lệnh, ngày nhận, hồ sơ chọn tay theo hàng Excel.
 */
export const tuFileCreateSchema = z.object({
  customer_id: z.string().uuid('Chọn khách hàng'),
  lsx_code: z.string().trim().min(1, 'Nhập số lệnh').max(50),
  received_date: z.string().date().nullable().optional(),
  /** Hàng Excel (chuỗi số) → id hồ sơ SP Sale chọn tay. */
  chosen: z.record(z.string().regex(/^\d+$/), z.string().uuid()).default({}),
  /** B3: mã gốc → id hồ sơ SP gốc Sale chọn (một lần cho cả nhóm chi tiết). */
  chosen_parent: z.record(z.string().min(1).max(60), z.string().uuid()).default({}),
  /** B3 Q5: Sale bấm "đổi sang năm sau" cho dòng ngày xuất trước ngày nhận. */
  ship_year_fix: z.boolean().default(false),
})
export type TuFileCreateInput = z.infer<typeof tuFileCreateSchema>

/** Nhịp 1 nhận thêm khách Sale chọn (tờ không ghi khách, hoặc ghi lệch tên). */
export const tuFilePreviewSchema = z.object({
  customer_id: z.string().uuid().nullable().optional(),
})
