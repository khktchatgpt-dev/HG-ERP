import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { blockedService } from '@/modules/dept/warehouse/blocked.service'
import { traNccSchema } from '@/modules/dept/warehouse/blocked.schema'

/** Trả NCC từ khu chờ theo quyết định của Cung ứng (X3, rút rổ khoá). */
export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const input = await parseJson(req, traNccSchema)
  const doc = await blockedService.traNcc(user, {
    ...input,
    bin_id: input.bin_id ?? null,
  })
  return NextResponse.json(doc, { status: 201 })
})
