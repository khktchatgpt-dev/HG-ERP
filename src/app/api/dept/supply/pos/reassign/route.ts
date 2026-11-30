import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { posService } from '@/modules/dept/supply/pos.service'
import { poReassignManySchema } from '@/modules/dept/supply/pos.schema'

/**
 * Bàn giao NHIỀU đơn một lượt (thanh chọn ở màn Đơn mua, 30/11/2026). Trả từng
 * đơn xong / hỏng — màn bỏ tích đơn xong, giữ tích đơn hỏng kèm lý do.
 */
export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const input = await parseJson(req, poReassignManySchema)
  return NextResponse.json(await posService.reassignMany(user, input.ids, input.user_id))
})
