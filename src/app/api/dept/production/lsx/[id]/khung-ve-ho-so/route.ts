import { NextResponse } from 'next/server'
import { handle, parseJson, parseQuery } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import {
  khungVeHoSoSchema,
  xemKhungVeHoSoSchema,
} from '@/modules/dept/production/khung-ve-ho-so.schema'
import { khungVeHoSoService } from '@/modules/dept/production/khung-ve-ho-so.service'

type Params = { params: Promise<{ id: string }> }

// Một sản phẩm có thể sửa vài chục dòng định mức, mỗi dòng một lượt ghi.
export const maxDuration = 60

/**
 * Bảng chi tiết của lệnh · KHUNG → định mức hồ sơ sản phẩm (Phần 4, 24/12/2026).
 * GET không `product_id` = cả lệnh, sản phẩm nào lệch bao nhiêu dòng; GET `?product_id=`
 * (+ `line_id`) = bản xem trước của một sản phẩm; POST = ghi đúng bản đã xem (mang
 * `phien` + các dòng đã tick bỏ). Quyền và điều kiện ở `khungVeHoSoService`.
 */
export const GET = handle(async (req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  const q = parseQuery(new URL(req.url), xemKhungVeHoSoSchema)
  if (!q.product_id)
    return NextResponse.json(await khungVeHoSoService.tongQuan(user, id))
  return NextResponse.json(
    await khungVeHoSoService.xemTruoc(user, {
      lsx_id: id,
      product_id: q.product_id,
      line_id: q.line_id,
    }),
  )
})

export const POST = handle(async (req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  const input = await parseJson(req, khungVeHoSoSchema)
  const kq = await khungVeHoSoService.capNhat(user, { lsx_id: id, ...input })
  return NextResponse.json({ ok: true, ...kq })
})
