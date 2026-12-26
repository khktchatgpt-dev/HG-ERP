import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { themGhiLenhSchema } from '@/modules/dept/supply/vat-tu-lenh-ghi.schema'
import {
  laUuidGhi,
  vatTuLenhGhiService,
} from '@/modules/dept/supply/vat-tu-lenh-ghi.service'

type Params = { params: Promise<{ lsx: string }> }

/**
 * Vật tư theo lệnh · màn Một vật tư — thêm MỘT ghi chú, hoặc đánh dấu "không phải đặt"
 * kèm lý do, cho một vật tư của lệnh (bảng 0332). Quyền ở `vatTuLenhGhiService.them`.
 */
export const POST = handle(async (req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { lsx } = await params
  const input = await parseJson(req, themGhiLenhSchema)
  return NextResponse.json(await vatTuLenhGhiService.them(user, laUuidGhi(lsx), input))
})
