import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { lamNgoaiService } from '@/modules/dept/production/lam-ngoai.service'
import { lamNgoaiUpdateSchema } from '@/modules/dept/production/lam-ngoai.schema'

type Params = { params: Promise<{ id: string }> }

/** Sửa một phương án làm ngoài (khoảng, điểm, SL, hạn, đơn, ghi chú). */
export const PATCH = handle(async (req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  const input = await parseJson(req, lamNgoaiUpdateSchema)
  await lamNgoaiService.update(user, id, input)
  return NextResponse.json({ ok: true })
})

/** Bỏ phương án (B1: chưa có phiếu giao nên xoá hẳn). */
export const DELETE = handle(async (_req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  await lamNgoaiService.remove(user, id)
  return NextResponse.json({ ok: true })
})
