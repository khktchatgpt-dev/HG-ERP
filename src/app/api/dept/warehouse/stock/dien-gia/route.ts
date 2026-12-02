import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { giaTriTonService } from '@/modules/dept/warehouse/gia-tri-ton.service'
import { dienGiaSchema } from '@/modules/dept/warehouse/gia.schema'

/** ĐIỀN GIÁ NHIỀU MÃ (giá trị tồn B2) — rổ "Chưa có giá" của Tồn kho. */
export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const { items } = await parseJson(req, dienGiaSchema)
  return NextResponse.json(await giaTriTonService.dienGiaNhieu(user, items))
})
