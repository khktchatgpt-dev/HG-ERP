import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { lamNgoaiService } from '@/modules/dept/production/lam-ngoai.service'
import { diemGiaCongSchema } from '@/modules/dept/production/lam-ngoai.schema'

/** Thêm điểm gia công tại chỗ → danh mục NCC, nhãn Gia công (trùng tên thì dùng lại). */
export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const input = await parseJson(req, diemGiaCongSchema)
  return NextResponse.json(await lamNgoaiService.addDiem(user, input))
})
