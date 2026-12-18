import { z } from 'zod'

/**
 * Phương án làm ngoài (gia công ngoài B1, 0322). `cluster_names` null = cả SP; mảng =
 * một phương án cho mỗi cụm (màn "Thêm phương án" tick nhiều cụm một lượt).
 */
const coMa = z.string().trim().min(1).max(60)
const ngay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng yyyy-mm-dd')
  .nullable()
  .optional()

export const lamNgoaiCreateSchema = z.object({
  lsx_id: z.string().uuid(),
  product_code: z.string().trim().min(1, 'Chọn sản phẩm').max(80),
  cluster_names: z.array(z.string().trim().min(1).max(200)).max(50).nullable(),
  stage_from: coMa,
  stage_to: coMa,
  supplier_id: z.string().uuid('Chọn điểm gia công'),
  qty: z.number().positive().max(10_000_000).nullable().optional(),
  due_date: ngay,
  po_id: z.string().uuid().nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
})
export type LamNgoaiCreateInput = z.infer<typeof lamNgoaiCreateSchema>

export const lamNgoaiUpdateSchema = z.object({
  stage_from: coMa,
  stage_to: coMa,
  supplier_id: z.string().uuid('Chọn điểm gia công'),
  qty: z.number().positive().max(10_000_000).nullable().optional(),
  due_date: ngay,
  po_id: z.string().uuid().nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
})
export type LamNgoaiUpdateInput = z.infer<typeof lamNgoaiUpdateSchema>

/** Thêm điểm gia công tại chỗ — vào danh mục NCC với nhãn Gia công. */
export const diemGiaCongSchema = z.object({
  short_name: z.string().trim().min(2, 'Tên gọi ngắn ít nhất 2 ký tự').max(80),
  company_name: z.string().trim().max(200).nullable().optional(),
  contact_name: z.string().trim().max(120).nullable().optional(),
  contact_phone: z.string().trim().max(40).nullable().optional(),
  /** Công đoạn điểm thường làm — chỉ ghi chú. */
  stage_label: z.string().trim().max(80).nullable().optional(),
})
export type DiemGiaCongInput = z.infer<typeof diemGiaCongSchema>
