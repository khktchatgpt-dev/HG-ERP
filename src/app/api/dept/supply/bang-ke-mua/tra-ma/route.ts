import { NextResponse } from 'next/server'
import { handle, parseQuery } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { traMaSchema } from '@/modules/dept/supply/bang-ke-mua.schema'
import { bangKeMuaService } from '@/modules/dept/supply/bang-ke-mua.service'

/**
 * Vật tư theo lệnh · ô tra mã của ngăn sửa — tìm trong danh mục vật tư. Cùng cổng
 * đăng nhập với ô chọn vật tư của form soạn đơn (GET po-materials).
 */
export const GET = handle(async (req: Request) => {
  await authService.requireUser()
  const { q } = parseQuery(new URL(req.url), traMaSchema)
  return NextResponse.json({ ma: await bangKeMuaService.traMa(q) })
})
