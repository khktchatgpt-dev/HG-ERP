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
import { kyTuThamSo } from '@/lib/kho-so-phieu'
import { todayVn } from '@/lib/date-vn'

const query = z.object({
  loai: z.enum(['receipt', 'issue']),
  ky: z.string().max(10).default(''),
})

/**
 * Tải EXCEL Sổ phiếu nhập / xuất của một kỳ (Kho B3, 07/12/2026) — cùng
 * `loadSoPhieuKy` với màn, nên số tiền khớp màn và phiếu in.
 */
export const GET = handle(async (req: Request) => {
  const user = await authService.requireUser()
  if (!(await canEnterWorkspace(user, 'warehouse'))) throw Forbidden()
  const q = parseQuery(new URL(req.url), query)
  const today = todayVn()
  const ky = kyTuThamSo(q.ky || undefined, today)
  const data = await loadSoPhieuKy(user, q.loai, ky, today)
  const buf = await buildSoPhieuExcel(data, { loai: q.loai, ky, today })
  const filename = soPhieuFilename(q.loai, ky)
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      'cache-control': 'no-store',
    },
  })
})
