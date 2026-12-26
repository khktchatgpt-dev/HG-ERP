import { NextResponse } from 'next/server'
import { handle } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import {
  laUuidGhi,
  vatTuLenhGhiService,
} from '@/modules/dept/supply/vat-tu-lenh-ghi.service'

type Params = { params: Promise<{ lsx: string; id: string }> }

/**
 * Xoá một ghi chú, hoặc BỎ dấu "không phải đặt" (lượt bỏ để lại một ghi chú làm vết).
 * Ai xoá được gì ở `vatTuLenhGhiService.xoa`.
 */
export const DELETE = handle(async (_req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { lsx, id } = await params
  return NextResponse.json(
    await vatTuLenhGhiService.xoa(user, laUuidGhi(lsx), laUuidGhi(id)),
  )
})
