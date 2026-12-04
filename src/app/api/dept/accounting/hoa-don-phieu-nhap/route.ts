import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { receiptInvoiceService } from '@/modules/dept/accounting/receipt-invoice.service'
import { receiptInvoiceSchema } from '@/modules/dept/accounting/receipt-invoice.schema'

/**
 * GHI SỐ HOÁ ĐƠN NCC cho một / nhiều phiếu nhập (0306). Kho lúc nhận hoặc Kế
 * toán ở Công nợ NCC — quyền `accounting.receipt_invoice.write` do service gác.
 */
export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const input = await parseJson(req, receiptInvoiceSchema)
  return NextResponse.json(await receiptInvoiceService.ghi(user, input))
})
