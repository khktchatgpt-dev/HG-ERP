import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { themDongSchema } from '@/modules/dept/supply/bang-ke-mua.schema'
import { bangKeMuaService } from '@/modules/dept/supply/bang-ke-mua.service'

/**
 * Vật tư theo lệnh · trang Bảng kê mua — THÊM một dòng gõ tay vào bảng kê mua (0329)
 * của một sản phẩm (bước 3 của bản vẽ 4). Quyền và điều kiện ở
 * `bangKeMuaService.themDong`. Sửa và xoá một dòng: `./[id]/route.ts`.
 */
export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const input = await parseJson(req, themDongSchema)
  return NextResponse.json(await bangKeMuaService.themDong(user, input), { status: 201 })
})
