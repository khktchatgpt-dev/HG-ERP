import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { transferDocsService } from '@/modules/dept/production/transfer-docs.service'
import { transferNhanDuSchema } from '@/modules/dept/production/transfer-docs.schema'

/** Nhận ĐỦ nhiều phiếu giao tổ một lượt — phiếu lỗi trả về `loi`, không chặn phiếu khác. */
export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const input = await parseJson(req, transferNhanDuSchema)
  const res = await transferDocsService.nhanDuNhieu(
    user,
    input.ids,
    input.receiver_name?.trim() || null,
  )
  return NextResponse.json(res)
})
