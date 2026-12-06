import { NextResponse } from 'next/server'
import { z } from 'zod'
import { Forbidden, handle, parseQuery } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { canEnterWorkspace } from '@/workspaces/access'
import { loadSoDonMua } from '@/modules/dept/warehouse/so-don-mua.service'
import {
  buildSoDonMuaExcel,
  soDonMuaFilename,
} from '@/modules/dept/warehouse/so-don-mua-excel'
import { NGOAI_LENH, SDM_RO, dsTrongRo } from '@/lib/kho-so-don-mua'
import { todayVn } from '@/lib/date-vn'

const query = z.object({
  ro: z.enum(SDM_RO as [string, ...string[]]).default('all'),
  q: z.string().max(80).default(''),
  lenh: z.string().max(120).default(''),
  ncc: z.string().max(200).default(''),
  nhom: z.string().max(120).default(''),
  nguoi: z.string().max(120).default(''),
  ky: z.enum(['', '7', '30', '90']).default(''),
})

/**
 * Tải EXCEL Sổ đơn mua của Kho — cùng tham số với màn (`?ro=&q=&lenh=&ncc=&nhom=
 * &nguoi=&ky=`), lọc lại bằng `dsTrongRo` nên ra đúng các dòng màn đang bày.
 */
export const GET = handle(async (req: Request) => {
  const user = await authService.requireUser()
  if (!(await canEnterWorkspace(user, 'warehouse'))) throw Forbidden()
  const { ro, ...loc } = parseQuery(new URL(req.url), query)
  const today = todayVn()
  const ds = dsTrongRo(
    await loadSoDonMua(today),
    { ...loc, ky: loc.ky as '' | '7' | '30' | '90' },
    ro as (typeof SDM_RO)[number],
    today,
  )
  const moTaLoc = [
    loc.q && `“${loc.q}”`,
    loc.lenh && (loc.lenh === NGOAI_LENH ? 'ngoài lệnh' : `lệnh ${loc.lenh}`),
    loc.ncc && `NCC ${loc.ncc}`,
    loc.nhom && `nhóm ${loc.nhom}`,
    loc.nguoi && `người mua ${loc.nguoi}`,
    loc.ky && `nhận trong ${loc.ky} ngày`,
  ]
    .filter(Boolean)
    .join(' · ')
  const buf = await buildSoDonMuaExcel(ds, {
    ro: ro as (typeof SDM_RO)[number],
    moTaLoc,
    today,
  })
  const filename = soDonMuaFilename(today)
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      'cache-control': 'no-store',
    },
  })
})
