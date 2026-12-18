import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { giaCongService } from '@/modules/dept/production/gia-cong.service'
import {
  diemSuaSchema,
  diemTrangThaiSchema,
} from '@/modules/dept/production/gia-cong.schema'

type Params = { params: Promise<{ id: string }> }

/** Thống kê sửa điểm gia công (B2-7, Màn 5). */
export const PATCH = handle(async (req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  await giaCongService.suaDiem(user, id, await parseJson(req, diemSuaSchema))
  return NextResponse.json({ ok: true })
})

/** Ngừng dùng / mở lại điểm — chặn khi điểm còn giữ hàng (B2-10). */
export const POST = handle(async (req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  const { active } = await parseJson(req, diemTrangThaiSchema)
  await giaCongService.trangThaiDiem(user, id, active)
  return NextResponse.json({ ok: true })
})
