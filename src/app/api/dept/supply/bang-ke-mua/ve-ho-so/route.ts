import { NextResponse } from 'next/server'
import { handle, parseJson, parseQuery } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { veHoSoSchema, xemVeHoSoSchema } from '@/modules/dept/supply/bang-ke-mua.schema'
import { bangKeVeHoSoService } from '@/modules/dept/supply/bang-ke-ve-ho-so.service'

/**
 * Vật tư theo lệnh · trang Bảng kê mua — CẬP NHẬT MỘT LOẠI của bảng kê mua vào định mức
 * hồ sơ sản phẩm (Phần 2, 24/12/2026). GET = bản xem trước (`?product_id=&loai=`), POST =
 * ghi đúng bản đã xem (mang `phien`). Quyền và điều kiện ở `bangKeVeHoSoService`.
 */
export const GET = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const input = parseQuery(new URL(req.url), xemVeHoSoSchema)
  return NextResponse.json(await bangKeVeHoSoService.xemTruoc(user, input))
})

export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const input = await parseJson(req, veHoSoSchema)
  return NextResponse.json(await bangKeVeHoSoService.capNhat(user, input))
})
