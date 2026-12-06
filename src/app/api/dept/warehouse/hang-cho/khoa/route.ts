import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { blockedService } from '@/modules/dept/warehouse/blocked.service'
import { khoaLaiSchema } from '@/modules/dept/warehouse/blocked.schema'

/**
 * KHOÁ LẠI hàng dùng được → khu chờ (C3) — mở khoá nhầm, hoặc phát hiện lỗi sau
 * khi đã vào tồn. Hàng dời về kệ hàng khoá; lý do bắt buộc, đi theo lô.
 */
export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const input = await parseJson(req, khoaLaiSchema)
  const doc = await blockedService.khoaLai(user, input)
  return NextResponse.json(doc, { status: 201 })
})
