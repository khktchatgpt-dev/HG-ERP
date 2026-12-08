import { NextResponse } from 'next/server'
import { z } from 'zod'
import { handle, parseQuery } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { phieuDaGhiService } from '@/modules/dept/production/phieu-da-ghi.service'
import { buildPhieuDaGhiExcel } from '@/modules/dept/production/phieu-da-ghi-excel'
import {
  khoaNguoi,
  khoaTo,
  laTab,
  locPhieu,
  PDG_TABS,
  theoTab,
  type PdgLoc,
} from '@/lib/phieu-da-ghi'

const querySchema = z.object({
  tu: z.string().optional(),
  den: z.string().optional(),
  tab: z.string().optional(),
  lsx: z.string().optional(),
  cd: z.string().optional(),
  to: z.string().optional(),
  nguoi: z.string().optional(),
  q: z.string().max(200).optional(),
})

/**
 * EXCEL màn Phiếu đã ghi — cùng tham số URL với `/thongke/phieu`, đổ từ CÙNG payload
 * `phieuDaGhiService.load` và lọc bằng CÙNG hàm (`locPhieu` + `theoTab`) với màn: file
 * tải về đúng các hàng đang bày. Đọc: mọi NV đã đăng nhập (như Sổ theo ngày, Năng suất).
 */
export const GET = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const q = parseQuery(new URL(req.url), querySchema)
  const p = await phieuDaGhiService.load(user, q)

  const loc: PdgLoc = {
    lsx: q.lsx || null,
    stage: q.cd || null,
    team: q.to || null,
    actor: q.nguoi || null,
    tim: q.q ?? '',
  }
  const tab = laTab(q.tab) ? q.tab : 'all'
  const rows = theoTab(locPhieu(p.rows, loc), tab)

  const mau = (test: (r: (typeof p.rows)[number]) => boolean) => p.rows.find(test)
  const moTa = [
    loc.lsx && mau((r) => r.lsx_id === loc.lsx)?.lsx_code,
    loc.stage && (p.stages.find((s) => s.code === loc.stage)?.label ?? loc.stage),
    loc.team && (mau((r) => khoaTo(r) === loc.team)?.team_name ?? 'chưa gắn tổ'),
    loc.actor &&
      (mau((r) => khoaNguoi(r) === loc.actor)?.actor_name ?? 'không rõ người ghi'),
    loc.tim.trim() && `tìm "${loc.tim.trim()}"`,
    tab !== 'all' && `tab ${PDG_TABS.find((t) => t.key === tab)?.label}`,
  ]
    .filter(Boolean)
    .join(' · ')

  const buf = await buildPhieuDaGhiExcel(p, rows, moTa)
  const filename = `phieu-da-ghi_${p.tu}_${p.den}.xlsx`
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': `attachment; filename="${filename}"`,
      'cache-control': 'no-store',
    },
  })
})
