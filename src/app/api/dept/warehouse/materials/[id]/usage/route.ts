import { NextResponse } from 'next/server'
import { handle } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { materialsService } from '@/modules/dept/warehouse/warehouse.service'

type Params = { params: Promise<{ id: string }> }

/** Mã đang nằm ở đâu — panel Sửa dùng để chọn "Xoá mã" hay "Ngừng dùng". */
export const GET = handle(async (_req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  const [usage, chan] = await Promise.all([
    materialsService.usage(user, id),
    // Thứ giữ mã lại, không cho ngừng dùng (18/12/2026) — cùng hàm setActive chặn.
    materialsService.retireBlockers(user, id),
  ])
  return NextResponse.json({ usage, chan })
})
