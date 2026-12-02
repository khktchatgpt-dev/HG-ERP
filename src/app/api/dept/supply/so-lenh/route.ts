import { handle } from '@/server/http'
import { xlsxResponse } from '@/server/xlsx'
import { authService } from '@/modules/core/auth/auth.service'
import { loadSoLenh } from '@/modules/dept/supply/so-lenh.service'
import { buildSoLenhExcel } from '@/modules/dept/supply/so-lenh-excel'
import { todayVn } from '@/lib/date-vn'

/**
 * SỔ LỆNH CUNG ỨNG (.xlsx) — `?ids=a,b,c` = đúng các lệnh đang hiện trên danh sách
 * lệnh; `?loc=` là câu mô tả bộ lọc ghi lên đầu file. Không `ids` = mọi lệnh đang
 * chạy. Đọc: mọi NV đã đăng nhập, cùng tư thế `hop-report` / `lsx-report`.
 */
export const GET = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const today = todayVn()
  const url = new URL(req.url)
  const raw = url.searchParams.get('ids')
  const ids = raw
    ? raw
        .split(',')
        .map((s) => s.trim())
        .filter((s) => /^[0-9a-f-]{36}$/i.test(s))
        .slice(0, 500)
    : null
  const boLoc = (url.searchParams.get('loc') ?? 'mọi lệnh đang chạy').slice(0, 200)
  const data = await loadSoLenh(user, today, ids, boLoc)
  const buf = await buildSoLenhExcel(data)
  return xlsxResponse(buf, `so-lenh-cung-ung_${today}.xlsx`)
})
