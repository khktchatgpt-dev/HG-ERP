import { NextResponse } from 'next/server'
import { z } from 'zod'
import { handle, parseQuery } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { transferDocsService } from '@/modules/dept/production/transfer-docs.service'

const querySchema = z.object({ lsx: z.string().uuid() })

/** Hàng chờ giao (công đoạn còn hàng) của một lệnh — bảng cặp tổ ở Lập phiếu. */
export const GET = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const q = parseQuery(new URL(req.url), querySchema)
  return NextResponse.json(await transferDocsService.choGiaoLenh(user, q.lsx))
})
