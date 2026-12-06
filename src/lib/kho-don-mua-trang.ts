/**
 * KHO · TRANG MỘT ĐƠN MUA — lưới dòng × phiếu nhập (B2, 07/12/2026, bản vẽ
 * `1YfP3gef9pt79kv2j7NM6u` M2, V1 duyệt). Thuần, client và test dùng chung.
 *
 * Nguồn cột là `loadReceiptBatches` — CÙNG nguồn với bảng "Đợt n" ở trang đơn
 * của Cung ứng (NhanHangPanel), nên hai bên không thể ra số khác nhau: phiếu đã
 * đảo không thành cột, phiếu mở khoá (DCK) là một cột riêng. Thêm vào đó phần hàng
 * vào KHU CHỜ ở từng phiếu (`khu_cho`, sổ `blocked`) — không tính là đã nhận (quy
 * tắc 06/12), bày "+n K" cạnh số của phiếu.
 */

export type PhieuVe = {
  /** yyyy-mm-dd */
  date: string
  doc_id: string | null
  doc_code: string | null
  supplier_doc_no: string | null
  by_line: Record<string, { qty: number; rejected: number }>
}

/** doc_id → (dòng đơn → lượng vào khu chờ ở phiếu đó). */
export type KhuChoVao = Record<string, Record<string, number>>

export type PhieuMeta = {
  doc_id: string
  code: string
  /** yyyy-mm-dd (giờ VN) */
  at: string
  so_ncc: string | null
  nguoi_lap: string | null
}

export type CotPhieu = {
  key: string
  doc_id: string | null
  /** Mã đầy đủ (PNK-2026-0173); null = nhận không phiếu (dữ liệu cũ). */
  code: string | null
  date: string
  mo_khoa: boolean
  so_ncc: string | null
  dong: Record<string, { qty: number; rejected: number; khu_cho: number }>
}

/** Từ 7 phiếu trở lên thì không đủ chỗ ngang — gộp về một cột (V1). */
export const GOP_TU = 7

export const laMoKhoa = (code: string | null) => !!code && code.startsWith('DCK')

/** PNK-2026-0173 → PNK-0173 (đầu cột hẹp). */
export function maGon(code: string | null): string {
  if (!code) return 'không phiếu'
  return code.replace(/^([A-Z]{2,4})-\d{4}-/, '$1-')
}

/** yyyy-mm-dd → dd/mm */
export const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/**
 * Cột phiếu của lưới, theo ngày rồi mã. Phiếu chỉ có hàng vào khu chờ (không
 * dòng `ok` nào) vẫn thành cột — không thì lần nhận đó biến mất khỏi lưới.
 */
export function dungCotPhieu(
  batches: readonly PhieuVe[],
  khuCho: KhuChoVao,
  docs: readonly PhieuMeta[],
): CotPhieu[] {
  const meta = new Map(docs.map((d) => [d.doc_id, d]))
  const cot = new Map<string, CotPhieu>()
  for (const b of batches) {
    const key = b.doc_id ?? `day:${b.date}`
    const dong: CotPhieu['dong'] = {}
    for (const [id, v] of Object.entries(b.by_line))
      dong[id] = { qty: v.qty, rejected: v.rejected, khu_cho: 0 }
    cot.set(key, {
      key,
      doc_id: b.doc_id,
      code: b.doc_code,
      date: b.date,
      mo_khoa: laMoKhoa(b.doc_code),
      so_ncc: b.supplier_doc_no,
      dong,
    })
  }
  for (const [docId, theoDong] of Object.entries(khuCho)) {
    let c = cot.get(docId)
    if (!c) {
      const m = meta.get(docId)
      // Phiếu đã đảo không có trong `docs` hiệu lực của màn → không dựng cột.
      if (!m) continue
      c = {
        key: docId,
        doc_id: docId,
        code: m.code,
        date: m.at,
        mo_khoa: laMoKhoa(m.code),
        so_ncc: m.so_ncc,
        dong: {},
      }
      cot.set(docId, c)
    }
    for (const [id, q] of Object.entries(theoDong)) {
      if (!(q > 0)) continue
      const cur = c.dong[id] ?? { qty: 0, rejected: 0, khu_cho: 0 }
      c.dong[id] = { ...cur, khu_cho: cur.khu_cho + q }
    }
  }
  return [...cot.values()].sort(
    (a, b) => a.date.localeCompare(b.date) || (a.code ?? '').localeCompare(b.code ?? ''),
  )
}

/** Phần NCC giao DƯ so với đặt — "Còn chờ" không trừ phần này. */
export function duCuaDong(dat: number, daNhan: number): number {
  const d = daNhan - dat
  return d > 1e-9 ? Math.round(d * 1e6) / 1e6 : 0
}

export type MocNhan = {
  key: string
  date: string
  doc_id: string | null
  code: string | null
  mo_khoa: boolean
  qty: number
  rejected: number
  khu_cho: number
  so_ncc: string | null
  nguoi: string | null
}

/** Lịch sử nhận của MỘT dòng (bung dưới dòng) — theo thứ tự ngày như cột. */
export function lichSuDong(
  lineId: string,
  cot: readonly CotPhieu[],
  docs: readonly PhieuMeta[],
): MocNhan[] {
  const meta = new Map(docs.map((d) => [d.doc_id, d]))
  const out: MocNhan[] = []
  for (const c of cot) {
    const v = c.dong[lineId]
    if (!v || (v.qty <= 0 && v.khu_cho <= 0)) continue
    const m = c.doc_id ? meta.get(c.doc_id) : undefined
    out.push({
      key: c.key,
      date: c.date,
      doc_id: c.doc_id,
      code: c.code,
      mo_khoa: c.mo_khoa,
      qty: v.qty,
      rejected: v.rejected,
      khu_cho: v.khu_cho,
      so_ncc: c.so_ncc ?? m?.so_ncc ?? null,
      nguoi: m?.nguoi_lap ?? null,
    })
  }
  return out
}

/** Số dòng đơn có hàng ở một phiếu (cột "Số dòng" của tab Phiếu kho). */
export function soDongCuaPhieu(cot: readonly CotPhieu[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const c of cot) if (c.doc_id) m.set(c.doc_id, Object.keys(c.dong).length)
  return m
}
