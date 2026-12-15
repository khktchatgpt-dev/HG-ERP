import { NextResponse } from 'next/server'
import { handle, parseQuery } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { chamCongService } from '@/modules/dept/hr/cham-cong/cham-cong.service'
import { timMaQuerySchema } from '@/modules/dept/hr/cham-cong/cham-cong.schema'

/** Hồ sơ NV › Mã trên máy: `?nv=<id>&so=7049` — mã theo số + gợi ý theo tên. */
export const GET = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const q = parseQuery(new URL(req.url), timMaQuerySchema)
  return NextResponse.json(await chamCongService.timMa(user, q.nv, q.so ?? null))
})
