import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { ncrService } from '@/modules/dept/production/ncr.service'
import { ncrCancelSchema } from '@/modules/dept/production/ncr.schema'

type Params = { params: Promise<{ id: string }> }

/** Huỷ biên bản lỗi — không xoá chứng từ, chỉ huỷ có lý do (bản vẽ 61sckCd7… Q3). */
export const POST = handle(async (req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  const input = await parseJson(req, ncrCancelSchema)
  await ncrService.cancel(user, id, input)
  return NextResponse.json({ ok: true })
})
