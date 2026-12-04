import { z } from 'zod'

/**
 * Ghi số hoá đơn NCC cho một hoặc nhiều phiếu nhập (0306). `no: null` = gỡ hoá
 * đơn khỏi các phiếu (sửa ghi nhầm). `ghi_de` bắt buộc khi có phiếu đang mang
 * hoá đơn KHÁC — màn hỏi trước rồi mới gửi.
 */
export const receiptInvoiceSchema = z.object({
  doc_ids: z.array(z.uuid()).min(1, 'Chưa chọn phiếu nào').max(200),
  symbol: z.string().trim().max(20).nullable(),
  no: z.string().trim().max(30).nullable(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày hoá đơn dạng YYYY-MM-DD')
    .nullable(),
  ghi_de: z.boolean().optional(),
})
export type ReceiptInvoiceInput = z.infer<typeof receiptInvoiceSchema>
