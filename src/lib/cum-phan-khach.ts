import { khoaCum } from './khoa-cum'

/**
 * MẢNH KHÁCH ↔ CỤM ĐỊNH MỨC (C1, 16/12/2026 — bản vẽ "Đặt một phần của SP", duyệt K1–K5).
 *
 * Đơn hàng bù đặt MỘT PHẦN của SP; khách gọi phần bằng hậu tố sau mã SKU của họ
 * (`1705778.P1`, `1705778.FIX`). Phần = CỤM trong định mức; cụm mang hậu tố đó ở
 * `customer_part_code`. Thuần — dùng chung hồ sơ SP (client) và màn Lệnh SX · Hồ sơ
 * SP (server).
 */

/**
 * Hậu tố phần của mã khách, hoặc null nếu mã là SP nguyên chiếc. Đuôi chỉ có số
 * (`1705777.11`, `.12`) là mã biến thể bộ của SP nguyên chiếc (LAURA 01/02), KHÔNG
 * phải phần — phần phải có chữ (`P1`, `FIX`).
 */
export function hauToPhan(customerCode: string | null | undefined): string | null {
  const s = (customerCode ?? '').trim()
  const i = s.lastIndexOf('.')
  if (i <= 0 || i === s.length - 1) return null
  const suf = s.slice(i + 1).trim()
  return /[a-z]/i.test(suf) ? suf.toUpperCase() : null
}

/** Khoá so mã phần — không phân biệt hoa thường, bỏ khoảng trắng. */
export const khoaPhan = (code: string | null | undefined): string =>
  (code ?? '').trim().toUpperCase()

/** Một mảnh khách đã đặt trên lệnh (dòng lệnh hàng bù). */
export type ManhDat = {
  customer_item_code: string
  name_vi: string | null
  unit: string | null
  qty: number
  lsx_code: string
}

/** Mảnh gom theo hậu tố: một mảnh có thể nằm ở nhiều lệnh. */
export type ManhGom = {
  phan: string
  /** Mã khách đầy đủ lần đầu gặp (`1705778.P1`). */
  ma_khach: string
  /** Tên cụm gợi ý: phần trước " - " của tên Việt ("Khung ngồi - Ghế Hali…" → "Khung ngồi"). */
  ten: string
  unit: string | null
  qty: number
  lenh: string[]
}

/** "Khung ngồi - Ghế Hali dây dù màu đen" → "Khung ngồi" (cắt ở " - " ĐẦU TIÊN). */
export function tenPhan(nameVi: string | null, fallback: string): string {
  const s = (nameVi ?? '').trim()
  const i = s.indexOf(' - ')
  const t = (i > 0 ? s.slice(0, i) : s).trim()
  return t || fallback
}

/** Gom mảnh theo hậu tố, giữ thứ tự gặp đầu tiên. Dòng không phải phần bị bỏ. */
export function gomManh(lines: ManhDat[]): ManhGom[] {
  const out = new Map<string, ManhGom>()
  for (const l of lines) {
    const phan = hauToPhan(l.customer_item_code)
    if (!phan) continue
    const cur = out.get(phan)
    if (cur) {
      cur.qty += l.qty
      if (!cur.lenh.includes(l.lsx_code)) cur.lenh.push(l.lsx_code)
      continue
    }
    out.set(phan, {
      phan,
      ma_khach: l.customer_item_code.trim(),
      ten: tenPhan(l.name_vi, phan),
      unit: l.unit,
      qty: l.qty,
      lenh: [l.lsx_code],
    })
  }
  return [...out.values()]
}

/** Mảnh CHƯA có cụm mang đúng mã phần (K1). */
export function manhChoChia(
  manh: ManhGom[],
  clusters: { customer_part_code: string | null }[],
): ManhGom[] {
  const co = new Set(clusters.map((c) => khoaPhan(c.customer_part_code)).filter(Boolean))
  return manh.filter((m) => !co.has(khoaPhan(m.phan)))
}

/**
 * Tên cụm không trùng cụm đã có (so bằng `khoaCum` như service): Aria
 * có P1 và P9 cùng tên "Nệm tựa" → cụm thứ hai thành "Nệm tựa (P9)". Không đổi tên
 * thì service gán mã phần vào cụm CŨ cùng tên — mất cụm thứ hai.
 */
export function tenCumKhongTrung(ten: string, phan: string, daCo: string[]): string {
  const set = new Set(daCo.map(khoaCum))
  if (!set.has(khoaCum(ten))) return ten
  return `${ten} (${phan})`
}

/** Dòng lệnh mảnh khách cần nối cụm (C2, 0320). */
export type DongNoi = {
  id: string
  product_code: string | null
  customer_item_code: string | null
  cluster_id: string | null
}

/**
 * Cụm ĐÚNG của từng dòng mảnh khách: SP gốc theo mã HG → cụm mang mã phần = hậu tố
 * mã khách. Trả chỉ những dòng phải ĐỔI (kể cả về null khi cụm bỏ mã / đổi mã) —
 * gọi lại bao nhiêu lần cũng ra một kết quả.
 */
export function ghepCum(
  lines: DongNoi[],
  pidTheoMa: Map<string, string>,
  clusters: { id: string; product_id: string; customer_part_code: string | null }[],
): { id: string; cluster_id: string | null }[] {
  const cum = new Map<string, string>()
  for (const c of clusters)
    if (c.customer_part_code) cum.set(`${c.product_id}|${khoaPhan(c.customer_part_code)}`, c.id)
  const out: { id: string; cluster_id: string | null }[] = []
  for (const l of lines) {
    const phan = hauToPhan(l.customer_item_code)
    const pid = l.product_code ? pidTheoMa.get(l.product_code) : undefined
    const dung = phan && pid ? (cum.get(`${pid}|${phan}`) ?? null) : null
    if (dung !== l.cluster_id) out.push({ id: l.id, cluster_id: dung })
  }
  return out
}
