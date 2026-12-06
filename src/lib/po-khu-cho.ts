/**
 * HÀNG Ở KHU CHỜ KHÔNG TÍNH LÀ ĐÃ VỀ (06/12/2026, chủ dự án: "hàng hỏng không
 * tính là đã về, NCC giao bù khi giao thiếu hoặc hàng hỏng").
 *
 * View `supply_po_line_status` cộng MỌI dòng sổ gắn dòng đơn, kể cả phần Kho
 * khoá vào khu chờ (hỏng / sai quy cách / dư). Không sửa được view lúc này nên
 * trừ ở tầng mã: "khu chờ của dòng" = Σ nhập blocked − Σ xuất blocked của dòng đó.
 * Các lối vào / ra khu chờ:
 *   - Nhận hỏng (PNK, blocked, po_line_id) — vào;
 *   - Trả NCC (X3, xuất blocked, po_line_id) — ra; view cũng trừ → không trừ đôi;
 *   - Đảo phiếu nhập — xuất ngược đúng trạng thái + dòng đơn của dòng gốc;
 *   - Mở khoá (DCK C2) — ra. Cặp dòng DCK KHÔNG mang po_line_id (gắn vào thì ~25
 *     chỗ đọc sổ theo dòng đơn — danh sách phiếu, đợt về, công nợ… — thấy phiếu
 *     chuyển trạng thái như phiếu nhận / trả); dòng đơn ghi ở `ref_no`
 *     dạng `po_line:<id>` (`refDongDon`). DCK trước 06/12/2026 không có — chỉ dữ liệu thử.
 */

const REF = 'po_line:'

/** Giá trị `ref_no` của dòng sổ DCK mở khoá lô thuộc dòng đơn này. */
export const refDongDon = (poLineId: string) => REF + poLineId

/** Dòng đơn mà một dòng sổ thuộc về — po_line_id, hoặc ref_no của DCK. */
export function dongDonCua(r: {
  po_line_id?: string | null
  ref_no?: string | null
}): string | null {
  if (r.po_line_id) return r.po_line_id
  return r.ref_no?.startsWith(REF) ? r.ref_no.slice(REF.length) : null
}

export type DongSoKhoa = {
  po_line_id: string | null
  ref_no?: string | null
  direction: 'in' | 'out' | string
  qty: number | string | null
}

/** dòng đơn → lượng đang ở khu chờ (> 0). Chỉ đưa vào dòng sổ blocked. */
export function khuChoTheoDong(rows: DongSoKhoa[]): Map<string, number> {
  const net = new Map<string, number>()
  for (const r of rows) {
    const id = dongDonCua(r)
    if (!id) continue
    const q = Number(r.qty ?? 0) || 0
    net.set(id, (net.get(id) ?? 0) + (r.direction === 'in' ? q : -q))
  }
  for (const [k, v] of net) {
    if (v <= 1e-9) net.delete(k)
    else net.set(k, Math.round(v * 1e6) / 1e6)
  }
  return net
}

export type SoDongDon = {
  qty_ordered?: unknown
  qty_received?: unknown
  qty_missing?: unknown
  qty_open?: unknown
  closed_short_at?: string | null
}

/**
 * Trừ phần khu chờ khỏi các cột của view. Chỉ đụng cột có mặt trong `row`.
 * qty_open = 0 nếu dòng đã chốt thiếu, không thì max(đặt − đã về, 0) — cần
 * `qty_ordered`; thiếu nó thì cộng thẳng phần khu chờ vào số còn chờ.
 */
export function truKhuCho<T extends SoDongDon>(
  row: T,
  khuCho: number,
): T & { qty_khu_cho: number } {
  const k = Math.max(khuCho, 0)
  if (k === 0) return { ...row, qty_khu_cho: 0 }
  const out: T & { qty_khu_cho: number } = { ...row, qty_khu_cho: k }
  const rec = row.qty_received != null ? Number(row.qty_received) - k : null
  if (rec != null) out.qty_received = rec as T['qty_received']
  if (row.qty_missing != null)
    out.qty_missing = (Number(row.qty_missing) + k) as T['qty_missing']
  if (row.qty_open != null) {
    let open: number
    if (row.closed_short_at) open = 0
    else if (row.qty_ordered != null && rec != null)
      open = Math.max(Number(row.qty_ordered) - rec, 0)
    else if (row.qty_missing != null) open = Math.max(Number(row.qty_missing) + k, 0)
    else open = Number(row.qty_open) + k
    out.qty_open = open as T['qty_open']
  }
  return out
}

/**
 * MỞ KHOÁ chia theo dòng đơn (06/12/2026): lượng mở khoá rút khỏi khu chờ của
 * các dòng đơn đang có hàng chờ (theo thứ tự `conCho`, cũ trước), phần dư
 * (hàng khoá không gắn đơn — khoá lại từ Tồn kho) không gắn dòng nào. Mỗi phần
 * thành một cặp dòng sổ DCK mang `refDongDon`, nên hàng dùng được tính là đã về.
 */
export function chiaMoKhoa(
  conCho: [string, number][],
  qty: number,
): { po_line_id: string | null; qty: number }[] {
  const out: { po_line_id: string | null; qty: number }[] = []
  let left = qty
  for (const [id, q] of conCho) {
    if (left <= 1e-9) break
    const lay = Math.min(q, left)
    if (lay <= 1e-9) continue
    out.push({ po_line_id: id, qty: Math.round(lay * 1e6) / 1e6 })
    left -= lay
  }
  if (left > 1e-9) out.push({ po_line_id: null, qty: Math.round(left * 1e6) / 1e6 })
  return out
}
