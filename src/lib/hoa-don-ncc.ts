/**
 * SỐ HOÁ ĐƠN NCC TRÊN PHIẾU NHẬP (0306, bản vẽ XrJg473jDFvKXHZfKAX6vA bản 2).
 *
 * Luật thuần — client (thanh ghi hoá đơn ở sổ một NCC) và server (service ghi)
 * dùng CHUNG, để câu nhắc trên màn và câu từ chối của máy chủ là một.
 *
 *   Q2  một hoá đơn gom nhiều phiếu, nhưng chỉ của MỘT NCC
 *   Q3  mỗi phiếu một hoá đơn
 *   Q4  sai dạng chỉ NHẮC (hoá đơn giấy cũ vẫn có); có số thì phải có ngày
 *   Q5  cùng số ở NCC khác → chặn; cùng NCC → được (gắn thêm)
 */

export type HoaDon = {
  symbol: string | null
  no: string
  /** YYYY-MM-DD */
  date: string
}

/** Ký hiệu: bỏ khoảng trắng, viết hoa; rỗng → null. */
export function chuanKyHieu(s: string | null | undefined): string | null {
  const v = (s ?? '').replace(/\s+/g, '').toUpperCase()
  return v || null
}

/** Số hoá đơn: bỏ khoảng trắng; toàn chữ số và ≤ 8 thì đệm 0 tới 8 (`418` → `00000418`). */
export function chuanSoHd(s: string | null | undefined): string | null {
  const v = (s ?? '').replace(/\s+/g, '')
  if (!v) return null
  return /^\d{1,8}$/.test(v) ? v.padStart(8, '0') : v
}

/**
 * Ký hiệu hoá đơn điện tử theo TT 78: [loại 1–6] C|K [năm 2 số] [3 chữ] — vd
 * `1C26TMT`. Nhiều nơi ghi bỏ số loại (`C26TMT`) nên chấp nhận cả 6 ký tự.
 */
const KY_HIEU = /^[1-6]?[CK]\d{2}[A-Z]{3}$/

/** Câu NHẮC (không chặn) về dạng ký hiệu / số; null = trông đúng dạng. */
export function nhacDang(symbol: string | null, no: string | null): string | null {
  if (no && !/^\d{1,8}$/.test(no))
    return 'Số hoá đơn thường là 1–8 chữ số. Kiểm lại tờ hoá đơn; đúng là hoá đơn giấy thì cứ để.'
  if (symbol && !KY_HIEU.test(symbol))
    return `Ký hiệu thường có 6–7 ký tự (vd 1C26TMT). Kiểm lại tờ hoá đơn; đúng là hoá đơn giấy thì cứ để.`
  if (no && !symbol)
    return 'Chưa có ký hiệu — hoá đơn điện tử luôn có ký hiệu (vd 1C26TMT).'
  return null
}

/** Khoá so trùng: ký hiệu + số. */
export const khoaHd = (h: { symbol: string | null; no: string }) =>
  `${h.symbol ?? ''}|${h.no}`

/** `1C26TMT 00001207` — cách bày một hoá đơn trên màn. */
export const nhanHd = (h: { symbol: string | null; no: string }) =>
  [h.symbol, h.no].filter(Boolean).join(' ')

export type PhieuChon = {
  doc_id: string
  doc_code: string
  supplier_id: string
  supplier_name: string
  /** Chỉ phiếu nhập (`in`) mang hoá đơn; phiếu đảo / trả hàng thì không. */
  kind: 'in' | 'reversal' | 'return' | 'unreversal'
  invoice: HoaDon | null
}

/**
 * Câu CHẶN của một lượt chọn (null = ghi được). Thứ tự: không có phiếu nhập →
 * lẫn NCC. Lẫn NCC nói rõ NCC nào để người dùng bỏ đúng phiếu.
 */
export function chanChon(ds: PhieuChon[]): string | null {
  const nhap = ds.filter((d) => d.kind === 'in')
  if (nhap.length === 0)
    return 'Chưa chọn phiếu nhập nào — phiếu đảo / trả hàng không mang hoá đơn.'
  const ncc = new Map(nhap.map((d) => [d.supplier_id, d.supplier_name]))
  if (ncc.size > 1)
    return `Các phiếu thuộc ${ncc.size} NCC (${[...ncc.values()].join(', ')}). Một hoá đơn chỉ của một NCC.`
  return null
}

/** Phiếu đã chọn đang mang hoá đơn KHÁC — ghi sẽ đổi hoá đơn của chúng. */
export function phieuDoiHd(
  ds: PhieuChon[],
  moi: { symbol: string | null; no: string },
): PhieuChon[] {
  const k = khoaHd(moi)
  return ds.filter((d) => d.kind === 'in' && d.invoice && khoaHd(d.invoice) !== k)
}

/**
 * Câu chặn đầy đủ của form ghi (trừ trùng NCC khác — cần DB, server kiểm).
 * `null` = ghi được.
 */
export function chanGhi(input: {
  ds: PhieuChon[]
  symbol: string | null
  no: string | null
  date: string | null
}): string | null {
  const chon = chanChon(input.ds)
  if (chon) return chon
  if (!input.no) return 'Ghi số hoá đơn.'
  if (!input.date) return 'Có số hoá đơn thì phải có ngày hoá đơn.'
  return null
}
