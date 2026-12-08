/**
 * CHUYỂN "SỔ THEO NGÀY" / "SỔ NGÀY & CHỐT SỔ" CŨ → PHIẾU ĐÃ GHI (08/12/2026, bản vẽ
 * WufCimq4… Bước 4, Q6: "đường dẫn cũ tự chuyển sang màn mới"). Hai màn đó đã gỡ; link
 * trong tin nhắn, dấu trang của thống kê và các màn chưa kịp đổi vẫn tới đúng chỗ.
 * `proxy.ts` gọi hàm thuần này, chạy trước gác đăng nhập.
 *
 *   /thongke/da-ghi?phieu=X[&lap=1]       → /thongke/phieu/X[?lap=1]     (trang phiếu)
 *   /thongke/da-ghi?date=D[&to=T][&cd=C]  → /thongke/phieu?tu=D&den=D[&to=T][&cd=C]
 *   /thongke/da-ghi                       → /thongke/phieu?tu=<hôm nay>&den=<hôm nay>
 *   /thongke/ngay…                        → như /thongke/da-ghi…
 *
 * `to=all` (mọi tổ) của màn cũ = không lọc tổ ở màn mới. Ngày sai dạng thì coi như
 * không có — về hôm nay, đúng mặc định của Sổ theo ngày.
 */
const ISO = /^\d{4}-\d{2}-\d{2}$/
const CU = ['/thongke/da-ghi', '/thongke/ngay']

export function chuyenSoTheoNgay(
  pathname: string,
  search: string,
  /** Hôm nay theo giờ VN (yyyy-mm-dd). */
  today: string,
): string | null {
  if (!CU.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null
  const sp = new URLSearchParams(search)

  const phieu = sp.get('phieu')?.trim()
  if (phieu)
    return `/thongke/phieu/${encodeURIComponent(phieu)}${sp.get('lap') === '1' ? '?lap=1' : ''}`

  const date = sp.get('date')
  const ngay = date && ISO.test(date) ? date : today
  const q = new URLSearchParams({ tu: ngay, den: ngay })
  const to = sp.get('to')
  if (to && to !== 'all') q.set('to', to)
  const cd = sp.get('cd')
  if (cd) q.set('cd', cd)
  return `/thongke/phieu?${q}`
}
