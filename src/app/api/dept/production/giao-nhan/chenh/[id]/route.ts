import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { transferDiffsService } from '@/modules/dept/production/transfer-diffs.service'
import { chenhXuLySchema } from '@/modules/dept/production/transfer-diffs.schema'

type Params = { params: Promise<{ id: string }> }

/** Xử lý (trả sửa · phế · chấp nhận) hoặc mở lại một dòng chênh giao nhận (B3). */
export const POST = handle(async (req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  const input = await parseJson(req, chenhXuLySchema)
  if (input.action === 'mo_lai') {
    await transferDiffsService.moLai(user, id, input.reason)
    return NextResponse.json({ ok: true, ptl_no: null })
  }
  const res = await transferDiffsService.xuLy(user, id, {
    cach: input.cach,
    reason: input.reason,
  })
  return NextResponse.json({ ok: true, ...res })
})
