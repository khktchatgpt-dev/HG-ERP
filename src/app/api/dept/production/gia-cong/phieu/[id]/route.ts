import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { giaCongService } from '@/modules/dept/production/gia-cong.service'
import { phieuGiaCongSuaSchema } from '@/modules/dept/production/gia-cong.schema'

type Params = { params: Promise<{ id: string }> }

/** Trang phiếu (B2 Màn 3) — `id` là uuid hoặc số phiếu PGC-…. */
export const GET = handle(async (_req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  return NextResponse.json(await giaCongService.chiTiet(user, decodeURIComponent(id)))
})

/** Sửa tại chỗ một lượt (Q9) — đầu phiếu + số từng dòng; dòng vắng mặt = xoá. */
export const PUT = handle(async (req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  const input = await parseJson(req, phieuGiaCongSuaSchema)
  return NextResponse.json(await giaCongService.sua(user, decodeURIComponent(id), input))
})

/** Xoá phiếu — người ghi + quản trị. */
export const DELETE = handle(async (_req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  await giaCongService.xoa(user, decodeURIComponent(id))
  return NextResponse.json({ ok: true })
})
