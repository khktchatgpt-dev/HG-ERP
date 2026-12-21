import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { stageConfigService } from '@/modules/dept/production/stage-config.service'
import { stageOrderSchema } from '@/modules/dept/production/stage-config.schema'

/**
 * Đổi thứ tự danh mục công đoạn (nút ↑ ↓ ở Cấu hình công đoạn, Q5 bản vẽ Lộ trình
 * 21/12/2026). Thân = thứ tự MỚI của mọi mã; trả lại cả bộ cấu hình để màn vẽ lại.
 */
export const PUT = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const { codes } = await parseJson(req, stageOrderSchema)
  return NextResponse.json(await stageConfigService.reorder(user, codes))
})
