import { boSo0, khopDuoiTen } from './ghep-ten'

/**
 * TÌM MÃ TRÊN MÁY ĐỂ GHÉP NGAY TRONG HỒ SƠ NHÂN VIÊN (15/12/2026) — hàm thuần, không chạm DB.
 *
 * Trước đó muốn ghép mã 7049 cho chị Ý Phương phải sang Chấm công › Mã trên máy, bấm đúng ô
 * lọc "Mã có quẹt, chưa ghép người" (ô tìm ở các ô lọc khác không đọc số trên máy), mà ô đó
 * chỉ bày mã có quẹt trong 45 ngày. Nay hồ sơ gõ SỐ là ra mã trên mọi máy, kể cả mã đang là
 * của người khác (để thấy và chuyển), và tự GỢI Ý mã chưa ghép có tên máy khớp đuôi họ tên.
 */

export type MaMayVao = {
  id: string
  may: string
  ma: string
  ten: string | null
  /** Nhân viên đang giữ mã này, null = chưa ghép. */
  chu: { id: string; code: string; hoTen: string } | null
}

export type MaTimThay = MaMayVao & {
  /** 'so' = khớp số gõ vào; 'ten' = gợi ý vì tên trên máy khớp họ tên. */
  vi: 'so' | 'ten'
}

/** Số gõ vào có dùng được không: chỉ chữ số, bỏ số 0 đầu. Rỗng = không tìm theo số. */
export function chuanSo(so: string | null | undefined): string {
  const s = (so ?? '').replace(/\s+/g, '')
  return /^\d{1,9}$/.test(s) ? boSo0(s) : ''
}

/**
 * Mã khớp số (mọi máy, mọi chủ) đi trước; sau đó gợi ý mã CHƯA GHÉP có tên máy khớp đuôi họ
 * tên người đang xem. Bỏ mã đã là của chính người đó. Tối đa `toiDa` dòng gợi ý theo tên.
 */
export function timMaMay(
  rows: MaMayVao[],
  q: { so?: string | null; nvId: string; hoTen: string },
  toiDa = 8,
): MaTimThay[] {
  const so = chuanSo(q.so)
  const khongPhaiCuaMinh = (r: MaMayVao) => r.chu?.id !== q.nvId
  const theoSo = so
    ? rows.filter((r) => khongPhaiCuaMinh(r) && boSo0(r.ma) === so)
    : []
  const daCo = new Set(theoSo.map((r) => r.id))
  const theoTen = rows
    .filter((r) => !r.chu && !daCo.has(r.id) && khopDuoiTen(q.hoTen, r.ten))
    .slice(0, toiDa)
  const xep = (a: MaMayVao, b: MaMayVao) =>
    a.may.localeCompare(b.may) || a.ma.localeCompare(b.ma, 'vi', { numeric: true })
  return [
    ...theoSo.sort(xep).map((r) => ({ ...r, vi: 'so' as const })),
    ...theoTen.sort(xep).map((r) => ({ ...r, vi: 'ten' as const })),
  ]
}
