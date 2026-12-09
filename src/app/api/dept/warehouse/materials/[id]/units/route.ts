import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { materialUnitsService } from '@/modules/dept/warehouse/material-units.service'
import { materialUnitsSchema } from '@/modules/dept/warehouse/material-units.schema'

type Params = { params: Promise<{ id: string }> }

/** Đơn vị khác của một vật tư (0314) — "1 unit = factor ĐVT kho". */
export const GET = handle(async (_req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  const [units, goi_y] = await Promise.all([
    materialUnitsService.list(user, id),
    materialUnitsService.goiY(user, id),
  ])
  return NextResponse.json({ units, goi_y })
})

/** Thay trọn danh sách (form Sửa mã của Kho gửi cả bảng gõ). */
export const PUT = handle(async (req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  const input = await parseJson(req, materialUnitsSchema)
  const units = await materialUnitsService.replace(user, id, input)
  return NextResponse.json({ units })
})
