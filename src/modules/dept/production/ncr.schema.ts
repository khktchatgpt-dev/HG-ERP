import { z } from 'zod'

/** Lập biên bản lỗi từ một phiếu PBS (bản vẽ 61sckCd7…, Q2: ba ô đều không bắt buộc). */
export const ncrCreateSchema = z.object({
  doc_id: z.string().uuid('Thiếu phiếu báo sản lượng'),
  detector: z.string().trim().max(120).optional().nullable(),
  description: z.string().trim().max(1000).optional().nullable(),
  severity: z.enum(['critical', 'major', 'minor']).optional().nullable(),
})

/** Huỷ biên bản (Q3): không xoá, chỉ huỷ có lý do. */
export const ncrCancelSchema = z.object({
  reason: z.string().trim().min(3, 'Ghi lý do huỷ (ít nhất 3 ký tự)').max(300),
})
