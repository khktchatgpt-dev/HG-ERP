/**
 * ĐƯỜNG DẪN VÀO MÀN GHI SẢN LƯỢNG từ một màn ĐANG XEM MỘT NGÀY (07/12/2026). Thuần, có test.
 *
 * Nút "Ghi sản lượng" ở Sổ theo ngày / Sổ ngày từng trỏ `/thongke/ghi` trần: đang xem
 * sổ ngày 05/12, bấm sang ghi thì màn mở ra ngày HÔM NAY — phiếu PBS-2026-1127 (431 SP)
 * định ghi cho 05/12 đã rơi vào 07/12. Màn nào có "ngày đang xem" thì dựng lối sang
 * Ghi sản lượng qua hàm này, không gõ đường dẫn trần.
 *
 * Ngày hôm nay (hoặc ngày sai dạng / chưa tới) thì KHÔNG mang `?date=` — màn ghi tự lấy
 * hôm nay, và máy chủ cũng bỏ ngày chưa tới.
 */
const ISO = /^\d{4}-\d{2}-\d{2}$/

export function ghiSanLuongHref(o: {
  /** Ngày màn đang xem (yyyy-mm-dd). */
  date?: string | null
  /** Hôm nay theo giờ VN — máy chủ truyền xuống, client không đọc đồng hồ. */
  today: string
  /** Tổ đang lọc; `null` / 'all' = mọi tổ. */
  team?: string | null
  lsx?: string | null
  stage?: string | null
  /**
   * Ca của phiếu đang xem (08/12/2026, Bước 5) — "Ghi thêm dòng" phải mở đúng ca, vì
   * ca nằm trong khoá cộng phiếu: mở ca 1 cho phiếu ca 2 là số rơi sang phiếu khác.
   */
  shift?: number | null
}): string {
  const q = new URLSearchParams({
    ...(o.lsx ? { lsx: o.lsx } : {}),
    ...(o.stage ? { stage: o.stage } : {}),
    ...(o.date && ISO.test(o.date) && o.date < o.today ? { date: o.date } : {}),
    ...(o.team && o.team !== 'all' ? { team: o.team } : {}),
    ...(o.shift === 1 || o.shift === 2 || o.shift === 3 ? { ca: String(o.shift) } : {}),
  }).toString()
  return q ? `/thongke/ghi?${q}` : '/thongke/ghi'
}
