import { NextResponse } from 'next/server'
import { z } from 'zod'
import { handle, parseQuery } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { noiNhanService } from '@/modules/dept/warehouse/noi-nhan.service'

const query = z.object({
  id: z.string().uuid(),
  tu: z.string().date().optional(),
  den: z.string().date().optional(),
})

/** Sổ xuất của một nơi nhận trong kỳ — dùng khi đổi kỳ / đổi nơi mà không tải lại trang. */
export const GET = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const q = parseQuery(new URL(req.url), query)
  return NextResponse.json(
    await noiNhanService.so(user, { recipient_id: q.id, tu: q.tu, den: q.den }),
  )
})
