import { NextResponse } from 'next/server'
import { handle, parseQuery } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { settingsService } from '@/modules/core/settings/settings.service'
import { giaCongThangQuerySchema } from '@/modules/dept/production/gia-cong.schema'
import { baoCaoThang } from '@/modules/dept/production/gia-cong-thang.service'
import { buildGiaCongThangExcel } from '@/modules/dept/production/gia-cong-excel'

/**
 * Báo cáo gia công tháng cho Kế toán (B4). `?dem=1` trả JSON đếm cho hộp xuất (chặn
 * tại chỗ khi tháng trống); không có `dem` thì trả file .xlsx — CÙNG payload.
 */
export const GET = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const q = parseQuery(new URL(req.url), giaCongThangQuerySchema)
  const p = await baoCaoThang(user, q.thang, q.diem)
  if (q.dem)
    return NextResponse.json({
      so_khoan: p.rows.length,
      so_diem: new Set(p.rows.map((r) => r.diem_id)).size,
      thang_co_phieu: p.thang_co_phieu,
    })
  const s = await settingsService.getAll()
  const buf = await buildGiaCongThangExcel(p, {
    name: s.company_name,
    address: s.company_address,
  })
  const filename = `bao-cao-gia-cong_${q.thang}.xlsx`
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': `attachment; filename="${filename}"`,
      'cache-control': 'no-store',
    },
  })
})
