import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { phieuService } from '@/modules/dept/production/phieu.service'
import { phieuSaveSchema } from '@/modules/dept/production/entries.schema'

type Params = { params: Promise<{ id: string }> }

/**
 * TRANG PHIẾU `/thongke/phieu/<số>` — "Lưu thay đổi": đầu phiếu (chỉ ô đã đổi) + sửa
 * dòng + xoá dòng, một lượt. Service gác hết rồi mới ghi.
 */
export const PUT = handle(async (req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  const body = await parseJson(req, phieuSaveSchema)
  return NextResponse.json(await phieuService.save(user, id, body))
})

/** Xoá NGUYÊN PHIẾU — người ghi hoặc quản lý; vướng gì service nói rõ. */
export const DELETE = handle(async (_req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  await phieuService.delete(user, id)
  return NextResponse.json({ ok: true })
})
