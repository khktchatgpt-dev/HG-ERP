import { NextResponse } from 'next/server'
import { z } from 'zod'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { noiNhanService } from '@/modules/dept/warehouse/noi-nhan.service'

const taoSchema = z.object({
  name: z.string().trim().min(2).max(120),
  grp: z.enum(['to', 'khoan', 'khac']).optional(),
})

/** Danh mục nơi nhận (ô chọn ở Xuất hàng / Hoàn kho). */
export const GET = handle(async () => {
  const user = await authService.requireUser()
  return NextResponse.json(await noiNhanService.list(user))
})

/** Thêm nơi nhận mới ngay từ ô chọn. */
export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const body = await parseJson(req, taoSchema)
  return NextResponse.json(await noiNhanService.create(user, body), { status: 201 })
})
