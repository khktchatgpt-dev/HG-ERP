import { handle, NotFound } from '@/server/http'
import { xlsxResponse } from '@/server/xlsx'
import { authService } from '@/modules/core/auth/auth.service'
import { buildVatTuLenhExcel } from '@/modules/dept/supply/vat-tu-lenh-excel'
import { xuatVatTuLenh } from '@/modules/dept/supply/vat-tu-lenh.service'
import { ngayGioVn, todayVn } from '@/lib/date-vn'

type Params = { params: Promise<{ lsx: string }> }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const THAM_SO = [
  'sp',
  'tab',
  'xem',
  'viec',
  'nhom',
  'q',
  'tre',
  'che',
  'hen',
  'mua',
  'bu',
] as const

/**
 * VẬT TƯ THEO LỆNH (.xlsx) — tờ Cả lệnh + mỗi sản phẩm một tờ + đơn ngoài bảng kê (bản vẽ
 * 7, 25/12/2026). Đọc: mọi nhân viên đã đăng nhập, cùng tư thế `so-lenh` / `lsx-report`.
 *
 * Địa chỉ mang bộ lọc của màn Vật tư (bản rà 8 bước 8) thì file là ĐÚNG thứ đang xem: một
 * tờ, đúng những hàng đang bày; `che=ve` ra sheet Hàng về. Không tham số = bản đủ cả lệnh.
 */
export const GET = handle(async (req: Request, { params }: Params) => {
  await authService.requireUser()
  const { lsx } = await params
  if (!UUID.test(lsx)) throw NotFound('Không có lệnh này')
  const u = new URL(req.url).searchParams
  const q = Object.fromEntries(THAM_SO.map((k) => [k, u.get(k)?.slice(0, 120) ?? null]))
  const today = todayVn()
  const data = await xuatVatTuLenh(lsx, today, ngayGioVn(new Date()), q)
  if (!data) throw NotFound('Không có lệnh này')
  const buf = await buildVatTuLenhExcel(data)
  const ma = data.lenh.code.replace(/[\\/:*?"<>|]+/g, '.').replace(/\s+/g, ' ')
  const loai = data.ve ? 'hang-ve' : data.loc != null ? 'vat-tu-dang-xem' : 'vat-tu-lenh'
  return xlsxResponse(buf, `${loai}_${ma}_${today}.xlsx`)
})
