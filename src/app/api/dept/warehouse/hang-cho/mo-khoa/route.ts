import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { blockedService } from '@/modules/dept/warehouse/blocked.service'
import { moKhoaSchema } from '@/modules/dept/warehouse/blocked.schema'

/** Mở khoá lô chờ → tồn dùng được (C2). Lý do bắt buộc — đi theo lô. */
export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const input = await parseJson(req, moKhoaSchema)
  const doc = await blockedService.changeStatus(user, {
    ...input,
    bin_id: input.bin_id ?? null,
    from: 'blocked',
    to: 'ok',
  })
  return NextResponse.json(doc, { status: 201 })
})
