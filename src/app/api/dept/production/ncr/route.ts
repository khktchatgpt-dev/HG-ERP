import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { ncrService } from '@/modules/dept/production/ncr.service'
import { ncrCreateSchema } from '@/modules/dept/production/ncr.schema'

/** Lập biên bản xử lý sản phẩm lỗi (NCR) từ một phiếu báo sản lượng — 0307. */
export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const input = await parseJson(req, ncrCreateSchema)
  const ncr = await ncrService.create(user, input)
  return NextResponse.json({ id: ncr.id, code: ncr.code })
})
