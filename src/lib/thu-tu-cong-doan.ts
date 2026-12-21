/**
 * THỨ TỰ CÔNG ĐOẠN — nút ↑ ↓ và "Đứng sau" ở Cấu hình công đoạn (Q5 bản vẽ Lộ trình
 * 21/12/2026 https://claude.ai/artifact/9H2dqyyoyk7jCZF21G48Ut).
 *
 * Thứ tự danh mục (`catalog_items.sort_order`) là thứ tự cột ở Lộ trình, Ghi sản
 * lượng, Báo cáo — và là thứ `countingOf` đọc để suy công đoạn GHÉP (công đoạn
 * đếm cụm đầu tiên) cùng CHẶNG THÀNH PHẨM. Vì vậy không phải thứ tự nào cũng dùng
 * được; `lyDoThuTu` là MỘT luật cho cả màn (khoá nút, nói vì sao) lẫn máy chủ (chặn
 * lần cuối). Thuần, client dùng được.
 */
import { COUNT_LEVEL_LABEL, countingOf, type StageMeta } from './stage-config'

export type MucThuTu = {
  code: string
  label: string
  is_active: boolean
  meta: StageMeta
}

/**
 * Đổi chỗ công đoạn `code` với công đoạn ĐANG DÙNG liền trên (-1) / liền dưới (1) —
 * công đoạn đã ngừng dùng nằm giữa thì bỏ qua, để một lần bấm luôn thấy dòng nhích.
 * Trả danh sách MÃ theo thứ tự mới; null khi không nhích được (đầu / cuối, ngừng dùng).
 */
export function doiCho(
  ds: readonly MucThuTu[],
  code: string,
  huong: -1 | 1,
): string[] | null {
  const i = ds.findIndex((s) => s.code === code)
  if (i < 0 || !ds[i].is_active) return null
  let j = i + huong
  while (j >= 0 && j < ds.length && !ds[j].is_active) j += huong
  if (j < 0 || j >= ds.length) return null
  const codes = ds.map((s) => s.code)
  ;[codes[i], codes[j]] = [codes[j], codes[i]]
  return codes
}

/** Chèn mã mới đứng ngay sau `sau`; null hoặc mã không có → cuối danh mục. */
export function chenSau(
  codes: readonly string[],
  moi: string,
  sau: string | null,
): string[] {
  const i = sau ? codes.indexOf(sau) : -1
  if (i < 0) return [...codes, moi]
  return [...codes.slice(0, i + 1), moi, ...codes.slice(i + 1)]
}

/** Xếp danh mục theo danh sách mã (mã thiếu trong danh sách giữ chỗ cuối, đúng thứ tự cũ). */
export function theoThuTu<T extends { code: string }>(
  ds: readonly T[],
  codes: readonly string[],
): T[] {
  const pos = new Map(codes.map((c, i) => [c, i]))
  return [...ds].sort(
    (a, b) => (pos.get(a.code) ?? codes.length) - (pos.get(b.code) ?? codes.length),
  )
}

/**
 * Vì sao thứ tự `sau` KHÔNG dùng được so với `truoc` (null = được). Chỉ xét công
 * đoạn đang dùng. Hai luật:
 *   1. chặng thành phẩm (đếm bộ) luôn ở cuối — công đoạn đếm chi tiết / cụm đứng sau
 *      Lắp ráp thì sổ đếm cụm trên hàng đã thành bộ;
 *   2. công đoạn GHÉP không đổi — đổi là số cũ ở công đoạn đó đếm sai đơn vị (chi
 *      tiết thành cụm ở chỗ khác). Muốn đổi thật thì đổi "Đếm bằng", không đổi chỗ.
 */
export function lyDoThuTu(
  truoc: readonly MucThuTu[],
  sau: readonly MucThuTu[],
): string | null {
  const a = truoc.filter((s) => s.is_active)
  const b = sau.filter((s) => s.is_active)
  const ten = (code: string | null) =>
    (code && [...a, ...b].find((s) => s.code === code)?.label) || code || '—'

  const iBo = b.findIndex((s) => s.meta.count_level === 'unit')
  if (iBo >= 0) {
    const lac = b.slice(iBo + 1).find((s) => s.meta.count_level !== 'unit')
    if (lac)
      return `${lac.label} đếm theo ${COUNT_LEVEL_LABEL[lac.meta.count_level]} không đứng sau ${b[iBo].label} được — chặng thành phẩm đếm theo bộ, luôn ở cuối`
  }

  const ja = countingOf(a).join
  const jb = countingOf(b).join
  if (ja !== jb)
    return `${ten(jb)} sẽ thành công đoạn ghép thay ${ten(ja)} (chi tiết thành cụm từ đó) — ${ten(ja)} phải là công đoạn đếm cụm đầu tiên`
  return null
}
