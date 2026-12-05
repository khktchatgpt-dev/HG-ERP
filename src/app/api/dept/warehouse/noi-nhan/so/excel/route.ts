import { NextResponse } from 'next/server'
import { z } from 'zod'
import { handle, parseQuery } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { noiNhanService } from '@/modules/dept/warehouse/noi-nhan.service'
import {
  buildNoiNhanExcel,
  noiNhanFilename,
} from '@/modules/dept/warehouse/noi-nhan-excel'

const query = z.object({
  id: z.string().uuid(),
  tu: z.string().date().optional(),
  den: z.string().date().optional(),
})

/** Tải EXCEL Sổ xuất theo nơi nhận — `?id=&tu=&den=` (cùng tham số API `so`). */
export const GET = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const q = parseQuery(new URL(req.url), query)
  const so = await noiNhanService.so(user, { recipient_id: q.id, tu: q.tu, den: q.den })
  const buf = await buildNoiNhanExcel(so.rows, {
    ten: so.noi_nhan.name,
    tu: so.tu,
    den: so.den,
  })
  const filename = noiNhanFilename(so.noi_nhan.name, so.tu, so.den)
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': `attachment; filename="${filename.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      'cache-control': 'no-store',
    },
  })
})
