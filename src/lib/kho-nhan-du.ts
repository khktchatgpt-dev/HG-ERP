/**
 * NHẬN DƯ HÀNG (07/12/2026 — chủ dự án OK đề xuất sau khi đo 3 phiếu nhận vượt:
 * PNK-0139 dư 7,5 · PNK-0144 dư 5 · PNK-0145 dư 18, cả ba đều được định giá
 * theo đơn mua dù không ai biết NCC có tính tiền phần dư hay không).
 *
 * Hai việc, thuần, có test:
 *
 *  1. GHI: khi người nhận xác nhận nhận vượt và chọn "NCC KHÔNG tính tiền phần
 *     dư", phần dư tách thành DÒNG RIÊNG giá 0 (`tachPhanDu`) — vẫn gắn dòng đơn
 *     (Cung ứng thấy cột Dư), vẫn vào tồn, nhưng thành tiền 0 nên giá trị phiếu
 *     = số tiền phải trả. Giá 0 chứ không để trống: trống thì bình quân bỏ qua
 *     lượng này và định giá nó theo giá mua (cùng luật hàng ngoài đơn "NCC giao kèm").
 *     Không migration: dòng được nhận ra bằng dấu `NHAN_DU_KHONG_TIEN` trong ghi chú.
 *
 *  2. BÀY: phiếu in / trang phiếu ghi "còn phải nhận LÚC LẬP PHIẾU" thay cho SL
 *     đặt cả dòng (đơn nhiều đợt: đặt 100, đợt 1 nhận 60, đợt 2 nhận 45 → phiếu
 *     đợt 2 từng in "100 / 45", trông như thiếu trong khi đã dư 5) và câu "Dư x".
 */

/** Dấu trong ghi chú dòng sổ của phần dư NCC không tính tiền. */
export const NHAN_DU_KHONG_TIEN = '[Dư không tính tiền]'

const EPS = 1e-6

export const laDongDuKhongTien = (note: string | null | undefined): boolean =>
  !!note && note.includes(NHAN_DU_KHONG_TIEN)

type DongNhanTach = {
  po_line_id?: string | null
  qty: number
  qty_rejected?: number
  stock_status?: string
  note?: string | null
  qty2_actual?: number | null
}

/**
 * Tách phần dư (`du`: dòng đơn → lượng dư) ra dòng riêng có `du_khong_tien`.
 * Bóc từ dòng ĐẠT cuối cùng của dòng đơn trước (hàng dư là hàng tốt NCC giao
 * thêm), thiếu thì bóc tiếp các dòng trước đó; chỉ bóc phần đạt (`qty`), không
 * đụng SL QC loại. Dòng bóc trọn thì đánh dấu tại chỗ, không đẻ dòng mới.
 * Kg cân thực ở lại dòng gốc (dòng dư không cân riêng).
 */
export function tachPhanDu<T extends DongNhanTach>(
  lines: readonly T[],
  du: ReadonlyMap<string, number>,
): (T & { du_khong_tien?: true })[] {
  type Out = T & { du_khong_tien?: true }
  const out: Out[] = lines.map((l) => ({ ...l }))
  for (const [poLine, tong] of du) {
    let con = tong
    if (con <= EPS) continue
    // Thứ tự bóc: dòng đạt (không khoá) từ cuối lên, rồi tới dòng còn lại.
    const viTri = out
      .map((l, i) => ({ l, i }))
      .filter(({ l }) => l.po_line_id === poLine && !l.du_khong_tien && l.qty > EPS)
      .sort((a, b) => {
        const ka = a.l.stock_status === 'blocked' ? 1 : 0
        const kb = b.l.stock_status === 'blocked' ? 1 : 0
        return ka - kb || b.i - a.i
      })
      .map(({ i }) => i)
    // Chèn dòng mới SAU dòng gốc — đi từ chỉ số lớn xuống để chỉ số còn đúng.
    const chen: { sau: number; dong: Out }[] = []
    for (const i of viTri) {
      if (con <= EPS) break
      const l = out[i]
      const boc = Math.min(con, l.qty)
      con -= boc
      if (l.qty - boc <= EPS) {
        out[i] = { ...l, du_khong_tien: true, qty2_actual: null }
      } else {
        out[i] = { ...l, qty: l.qty - boc }
        chen.push({
          sau: i,
          dong: {
            ...l,
            qty: boc,
            qty_rejected: 0,
            qty2_actual: null,
            du_khong_tien: true,
          },
        })
      }
    }
    for (const c of chen.sort((a, b) => b.sau - a.sau)) out.splice(c.sau + 1, 0, c.dong)
  }
  return out
}

/** Ghi chú của dòng dư không tính tiền — giữ ghi chú người nhận, dấu đứng cuối. */
export const ghiChuDuKhongTien = (note: string | null | undefined): string =>
  [note?.trim(), NHAN_DU_KHONG_TIEN].filter(Boolean).join(' · ')

export type DuDong = {
  /** Còn phải nhận lúc lập phiếu — chỉ ở dòng ĐẦU của mỗi dòng đơn, còn lại null. */
  con: number | null
  /** Lượng dư của dòng đơn trên phiếu này — chỉ ở dòng đầu, còn lại 0. */
  du: number
  /** Dòng đơn này có dòng dư NCC không tính tiền trên phiếu. */
  duKhongTien: boolean
  /** Chính dòng này là phần dư không tính tiền. */
  laDuKhongTien: boolean
}

/**
 * Còn phải nhận + dư cho từng dòng phiếu nhập theo đơn.
 * `truoc`: dòng đơn → lượng đã nhận RÒNG trước phiếu này (vào − ra, gồm QC loại).
 * Dòng không gắn đơn / thiếu SL đặt: không có mục.
 */
export function duCuaPhieu(
  lines: readonly {
    id: string
    po_line_id: string | null
    qty: number
    qty_rejected?: number
    qty_ordered: number | null
    note?: string | null
  }[],
  truoc: ReadonlyMap<string, number>,
): Map<string, DuDong> {
  const nhan = new Map<string, number>()
  const coDuKhongTien = new Set<string>()
  for (const l of lines) {
    if (!l.po_line_id) continue
    nhan.set(l.po_line_id, (nhan.get(l.po_line_id) ?? 0) + l.qty + (l.qty_rejected ?? 0))
    if (laDongDuKhongTien(l.note)) coDuKhongTien.add(l.po_line_id)
  }
  const out = new Map<string, DuDong>()
  const daBay = new Set<string>()
  for (const l of lines) {
    if (!l.po_line_id || l.qty_ordered == null) continue
    const laDuKhongTien = laDongDuKhongTien(l.note)
    const duKhongTien = coDuKhongTien.has(l.po_line_id)
    if (daBay.has(l.po_line_id)) {
      out.set(l.id, { con: null, du: 0, duKhongTien, laDuKhongTien })
      continue
    }
    daBay.add(l.po_line_id)
    const con = Math.max(0, l.qty_ordered - (truoc.get(l.po_line_id) ?? 0))
    const du = Math.max(0, (nhan.get(l.po_line_id) ?? 0) - con)
    out.set(l.id, { con, du: du > EPS ? du : 0, duKhongTien, laDuKhongTien })
  }
  return out
}

/** Câu dưới tên vật tư: chính dòng dư không tính tiền, hoặc "Dư x" ở dòng đầu. */
export function cauDongDu(
  d: DuDong | undefined,
  unit: string | null | undefined,
): string | null {
  if (!d) return null
  return d.laDuKhongTien ? 'Phần dư · NCC không tính tiền' : cauDu(d, unit)
}

/** Bản gửi xuống client: theo id dòng phiếu — còn phải nhận (null = dòng sau) + câu dư. */
export type DuHien = Record<string, { con: number | null; cau: string | null }>

export function hienDu(
  du: ReadonlyMap<string, DuDong>,
  unitCua: (id: string) => string | null | undefined,
): DuHien {
  return Object.fromEntries(
    [...du].map(([id, d]) => [id, { con: d.con, cau: cauDongDu(d, unitCua(id)) }]),
  )
}

const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })

/** "Dư 7,5 kg · tính tiền theo giá đơn" / "Dư 5 Cái · NCC không tính tiền". */
export function cauDu(d: DuDong, unit: string | null | undefined): string | null {
  if (d.du <= 0) return null
  return `Dư ${so(d.du)}${unit ? ` ${unit}` : ''} · ${
    d.duKhongTien ? 'NCC không tính tiền' : 'tính tiền theo giá đơn'
  }`
}
