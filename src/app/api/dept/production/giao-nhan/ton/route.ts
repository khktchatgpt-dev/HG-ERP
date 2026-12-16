import { NextResponse } from 'next/server'
import { z } from 'zod'
import { Forbidden, handle, parseQuery } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { isProductionStaff } from '@/modules/dept/production/perms'
import { transferDocsService } from '@/modules/dept/production/transfer-docs.service'
import { buildTonBtpExcel } from '@/modules/dept/production/ton-btp-excel'
import { vnTodayIso } from '@/lib/local-date'

const querySchema = z.object({
  lsx: z.string().uuid().optional(),
  xem: z.enum(['cho_giao', 'ton']).optional(),
})

/**
 * EXCEL màn Tồn BTP (Q5 bản vẽ v2, 10/12/2026): không `lsx` = tầng 1, có = tầng 2.
 * Cùng gác quyền với trang (`taiLuanChuyen`) và cùng payload `luanChuyen` — file
 * đổ từ số màn đang bày, không tính lại.
 */
export const GET = handle(async (req: Request) => {
  const user = await authService.requireUser()
  if (user.role !== 'admin' && !(await isProductionStaff(user)))
    throw Forbidden('Chỉ nhân sự sản xuất xem được tồn bán thành phẩm')
  const q = parseQuery(new URL(req.url), querySchema)
  const den = vnTodayIso()
  const p = await transferDocsService.luanChuyen(user, { tu: den, den, lsxId: null })
  const { buf, ten } = await buildTonBtpExcel(p, q.lsx ?? null, q.xem ?? 'cho_giao')
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': `attachment; filename="${ten}"`,
      'cache-control': 'no-store',
    },
  })
})
