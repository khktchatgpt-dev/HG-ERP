import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { lamNgoaiService } from '@/modules/dept/production/lam-ngoai.service'
import { lamNgoaiCreateSchema } from '@/modules/dept/production/lam-ngoai.schema'

/** Khai phương án làm ngoài trên lệnh (gia công ngoài B1, 0322) — một dòng mỗi cụm. */
export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const input = await parseJson(req, lamNgoaiCreateSchema)
  return NextResponse.json(await lamNgoaiService.create(user, input))
})
