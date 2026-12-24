import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { luuDongSchema, xoaDongSchema } from '@/modules/dept/supply/bang-ke-mua.schema'
import { bangKeMuaService } from '@/modules/dept/supply/bang-ke-mua.service'

type Params = { params: Promise<{ id: string }> }

/**
 * Vật tư theo lệnh · ngăn sửa — MỘT lượt Lưu của một dòng bảng kê mua (0329): gắn /
 * gỡ mã vật tư, sửa định mức / đơn vị / quy đổi / không so, đánh dấu đã rà. Quyền và
 * thứ tự ghi ở `bangKeMuaService.luuDong`.
 */
export const PATCH = handle(async (req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  const input = await parseJson(req, luuDongSchema)
  return NextResponse.json(await bangKeMuaService.luuDong(user, id, input))
})

/**
 * Xoá một dòng bảng kê mua (bước 3). Thân yêu cầu mang mốc sửa người bấm đã thấy; nhật
 * ký giữ lại nội dung dòng đã xoá (`bangKeMuaService.xoaDong`).
 */
export const DELETE = handle(async (req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  const input = await parseJson(req, xoaDongSchema)
  return NextResponse.json(await bangKeMuaService.xoaDong(user, id, input))
})
