import { NextResponse } from 'next/server'
import { handle, parseQuery } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { dauDonQuerySchema } from '@/modules/dept/supply/dau-don.schema'
import { dauDonService } from '@/modules/dept/supply/dau-don.service'

/** Số liệu kèm đầu đơn mua lúc soạn: NCC, câu điều khoản đã dùng, lệnh. */
export const GET = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const q = parseQuery(new URL(req.url), dauDonQuerySchema)
  return NextResponse.json(await dauDonService.info(user, q))
})
