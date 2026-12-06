import { NextResponse } from 'next/server'
import { handle } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { blockedService } from '@/modules/dept/warehouse/blocked.service'

/** Hàng chờ xử lý (B2/B3, 06/12/2026) — lô khoá + quyết định của Cung ứng. */
export const GET = handle(async () => {
  const user = await authService.requireUser()
  return NextResponse.json({ rows: await blockedService.listVoiQuyet(user) })
})
