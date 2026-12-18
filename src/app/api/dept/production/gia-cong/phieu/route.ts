import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { giaCongService } from '@/modules/dept/production/gia-cong.service'
import { phieuGiaCongSchema } from '@/modules/dept/production/gia-cong.schema'

/** Ghi một phiếu gia công — giao / nhận / chuyển điểm, một nhịp (B2 Màn 2). */
export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const input = await parseJson(req, phieuGiaCongSchema)
  return NextResponse.json(await giaCongService.ghi(user, input))
})
