/**
 * Chọn nhiều SP trong Thư viện để xuất file (25/11/2026) — hàm thuần, không đụng
 * React. Lựa chọn giữ theo ID qua các trang và khi đổi bộ lọc.
 */

/** Trần một lần xuất — khớp `spExcelExportIdsSchema` ở server. */
export const CHON_TOI_DA = 500

export function boChonHoacThem(chon: ReadonlySet<string>, id: string): Set<string> {
  const n = new Set(chon)
  if (n.has(id)) n.delete(id)
  else if (n.size < CHON_TOI_DA) n.add(id)
  return n
}

/** Thêm cả nhóm (một trang, một khu…) — không vượt trần; trả thêm bao nhiêu và lý do. */
export function themNhom(
  chon: ReadonlySet<string>,
  ids: readonly string[],
): { chon: Set<string>; boQua: number } {
  const n = new Set(chon)
  let boQua = 0
  for (const id of ids) {
    if (n.has(id)) continue
    if (n.size >= CHON_TOI_DA) {
      boQua++
      continue
    }
    n.add(id)
  }
  return { chon: n, boQua }
}

/** Số SP đã chọn mà KHÔNG nằm trong danh sách đang hiện (trang / bộ lọc). */
export function dangAn(chon: ReadonlySet<string>, hien: readonly string[]): number {
  const trong = new Set(hien)
  let n = 0
  for (const id of chon) if (!trong.has(id)) n++
  return n
}
