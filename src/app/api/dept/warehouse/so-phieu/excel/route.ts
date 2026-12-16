import { NextResponse } from 'next/server'
import { z } from 'zod'
import { Forbidden, handle, parseQuery } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { canEnterWorkspace } from '@/workspaces/access'
import { loadSoPhieuKy } from '@/modules/dept/warehouse/so-phieu.service'
import {
  buildSoPhieuExcel,
  soPhieuFilename,
} from '@/modules/dept/warehouse/so-phieu-excel'
import { kyTuThamSo, locSoPhieu, moTaLoc } from '@/lib/kho-so-phieu'
import { todayVn } from '@/lib/date-vn'

const query = z.object({
  loai: z.enum(['receipt', 'issue']),
  ky: z.string().max(10).default(''),
  // Bộ lọc tại chỗ của màn (15/12/2026) — thiếu = không lọc, như link cũ.
  q: z.string().max(200).default(''),
  ro: z.string().max(10).default('all'),
  ly_do: z.string().max(100).default(''),
  nguoi: z.string().max(64).default(''),
  noi: z.string().max(200).default(''),
  giu: z.string().max(64).default('tat_ca'),
})

/**
 * Tải EXCEL Sổ phiếu nhập / xuất của một kỳ (Kho B3, 07/12/2026) — cùng
 * `loadSoPhieuKy` với màn, nên số tiền khớp màn và phiếu in. Lọc bằng CÙNG
 * `locSoPhieu` màn dùng (15/12/2026): file ra đúng những phiếu đang thấy.
 */
export const GET = handle(async (req: Request) => {
  const user = await authService.requireUser()
  if (!(await canEnterWorkspace(user, 'warehouse'))) throw Forbidden()
  const q = parseQuery(new URL(req.url), query)
  const today = todayVn()
  const ky = kyTuThamSo(q.ky || undefined, today)
  const data = await loadSoPhieuKy(user, q.loai, ky, today)
  const loc = {
    q: q.q,
    ro: q.ro,
    lyDo: q.ly_do,
    nguoi: q.nguoi,
    noi: q.noi,
    giu: q.giu,
    me: user.id,
  }
  const { ds, dsDong } = locSoPhieu(q.loai, data.rows, data.dong, loc)
  const ten = new Map<string, string>()
  for (const n of data.nguoiKho) ten.set(n.id, n.name)
  for (const d of data.rows)
    if (d.created_by) ten.set(d.created_by, d.created_by_name ?? '—')
  const moTa = moTaLoc(q.loai, loc, (id) => ten.get(id) ?? id)
  const buf = await buildSoPhieuExcel(
    { ...data, rows: ds, dong: dsDong },
    { loai: q.loai, ky, today, loc: moTa },
  )
  const filename = soPhieuFilename(q.loai, ky)
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      'cache-control': 'no-store',
    },
  })
})
