import { NextResponse } from 'next/server'
import { handle } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { stockService } from '@/modules/dept/warehouse/stock.service'
import { hangLenhService } from '@/modules/dept/warehouse/hang-lenh.service'
import { gan, giaTriTonService, locRo } from '@/modules/dept/warehouse/gia-tri-ton.service'
import { buildGiaTriTonExcel, giaTriTonFilename } from '@/modules/dept/warehouse/gia-tri-ton-excel'
import { tatCaCoTon } from '@/modules/dept/warehouse/ton-co-ton'
import { docBoLocTon } from '@/app/(workspace)/warehouse/ton/bo-loc'
import { RO_NHAN } from '@/app/(workspace)/warehouse/ton/ro-ton'

/**
 * Tải EXCEL GIÁ TRỊ TỒN KHO (B1, bản vẽ SWXCvdRe… duyệt 02/12/2026) — cùng tham
 * số URL với màn `/warehouse/ton` (`ro`, `q`, `nhom`), ra CẢ rổ đang xem. Quyền:
 * service (ai vào được khu Kho).
 */
export const GET = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const sp = Object.fromEntries(new URL(req.url).searchParams)
  const f = await docBoLocTon(user, sp)
  const coTon = tatCaCoTon({ q: f.q, group_name: f.nhom })
  // Rổ short / chung lọc trong bộ nhớ ở listStockPage — lấy id của cả rổ từ đó.
  const tap =
    f.ro === 'short' || f.ro === 'chung'
      ? stockService.listStockPage(user, {
          q: f.q,
          group_name: f.nhom,
          bucket: f.ro,
          page: 1,
          page_size: 1,
          coTon,
          cuaLenh:
            f.ro === 'chung'
              ? hangLenhService
                  .tatCa(user)
                  .then((x) => new Set(x.rows.filter((r) => r.chia > 1e-6).map((r) => r.material_id))) // prettier-ignore
              : undefined,
        })
      : null
  const [bg, rows, t] = await Promise.all([giaTriTonService.bangGia(user), coTon, tap])
  const ds = locRo(
    rows.map((r) => gan(r, bg.gia.get(r.material_id))),
    f.ro,
    t?.tapIds,
  )
  const boLoc = [
    RO_NHAN[f.ro],
    f.q ? `tìm "${f.q}"` : null,
    f.nhomHieuLuc === 'toi' ? 'nhóm của tôi' : f.nhom && typeof f.nhom === 'string' ? `nhóm ${f.nhom}` : 'mọi nhóm', // prettier-ignore
  ]
    .filter(Boolean)
    .join(' · ')
  const buf = await buildGiaTriTonExcel(ds, { homNay: bg.homNay, boLoc })
  const filename = giaTriTonFilename(bg.homNay)
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': `attachment; filename="${filename.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      'cache-control': 'no-store',
    },
  })
})
