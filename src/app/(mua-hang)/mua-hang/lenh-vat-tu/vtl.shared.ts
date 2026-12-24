import { VTL_LOC, type VtlLoc, type VtlVatTu } from '@/lib/vat-tu-theo-lenh'

/**
 * VẬT TƯ THEO LỆNH — kiểu, hằng và hàm nhỏ dùng chung giữa các tờ của màn. KHÔNG
 * gắn 'use client': trang máy chủ cũng gọi các hàm đọc tham số URL ở đây. Ô lưới
 * dùng chung nằm ở `o-luoi.tsx`.
 */

export const GOC = '/mua-hang/lenh-vat-tu'

/**
 * Đường tới trang BẢNG KÊ MUA của một lệnh (bản vẽ 5): `sp` mở tờ của sản phẩm, `dong`
 * mở thẳng một dòng bảng kê, `ra` bật sẵn một ô lọc theo việc rà.
 */
export function duongBangKe(
  lsx: string,
  q: { sp?: string | null; dong?: string | null; ra?: string | null } = {},
): string {
  const u = new URLSearchParams()
  if (q.sp) u.set('sp', q.sp)
  if (q.dong) u.set('dong', q.dong)
  if (q.ra) u.set('ra', q.ra)
  const s = u.toString()
  return `${GOC}/${lsx}/bang-ke${s ? `?${s}` : ''}`
}

/**
 * Tờ ngoài các tờ sản phẩm của trang Bảng kê mua: danh sách chỗ cần hỏi của cả lệnh
 * (`?tab=hoi`). Nằm ở file này vì trang máy chủ cũng đọc — hằng xuất từ file
 * 'use client' sang máy chủ chỉ là một tham chiếu, không phải giá trị.
 */
export const TO_HOI = 'hoi'

/**
 * Một lệnh trên ô chọn. `coBangKe`: lệnh có bảng kê mua; `coHoSo`: chưa có bảng kê
 * nhưng hồ sơ sản phẩm có định mức vật tư mua để lấy số cần.
 */
export type LenhGon = { id: string; code: string; coBangKe: boolean; coHoSo?: boolean }

/** Trang hồ sơ sản phẩm, mở tab Định mức — nơi Kỹ thuật khai và gắn mã kho. */
export const duongHoSoSp = (spId: string) => `/thu-vien/${spId}?tab=dinh-muc`

/** Ghép lớp bằng mảng — hook format lột khoảng trắng trong template string. */
export const lop = (...a: (string | false | null | undefined)[]) =>
  a.filter(Boolean).join(' ')

/** Ô lọc của một tờ: tất cả, hoặc một trong bốn ô (bản vẽ 3). */
export type Xem = 'tat_ca' | VtlLoc
export const xemHopLe = (s: string | undefined): Xem | null =>
  s === 'tat_ca' || (VTL_LOC as readonly string[]).includes(s ?? '') ? (s as Xem) : null

/**
 * Tờ đang mở của trang Theo dõi, như sheet của file Excel: mỗi sản phẩm một tờ (khoá =
 * id sản phẩm), rồi ba tờ của cả lệnh. URL: `?sp=<id>` hoặc `?tab=lenh|ngoai|khung`.
 */
export const TO_KHAC = ['lenh', 'ngoai', 'khung'] as const
export type ToKhac = (typeof TO_KHAC)[number]
export const laToKhac = (s: string | undefined): s is ToKhac =>
  (TO_KHAC as readonly string[]).includes(s ?? '')

/**
 * Ghi tham số lên URL mà không đi qua router (không tải lại máy chủ). State PHẢI
 * là null: Next coi state mang cờ nội bộ là lệnh của chính nó.
 */
export function ghiUrl(doi: Record<string, string | null>) {
  const u = new URL(window.location.href)
  for (const [k, v] of Object.entries(doi)) {
    if (v == null) u.searchParams.delete(k)
    else u.searchParams.set(k, v)
  }
  window.history.replaceState(null, '', u.pathname + u.search)
}

/**
 * Chữ nhỏ trên tab của một tờ: còn thiếu bao nhiêu dòng, hay đủ. Tờ mà KHÔNG dòng nào
 * so được (định mức chưa gắn mã kho) ghi "không so" — "đủ" ở đó là nói sai.
 */
export const nhanTab = (c: { tong: number; thieu: number; khongSo: number }): string =>
  c.tong === 0
    ? 'chưa có'
    : c.thieu > 0
      ? `thiếu ${c.thieu}`
      : c.khongSo === c.tong
        ? 'không so'
        : 'đủ'

/** Đơn vị của các số cả lệnh, viết gọn ("Bì (104 sợi)" → "bì"). */
export const dvtGon = (v: VtlVatTu) =>
  v.quyDoi != null ? v.dvtCan.split(/[ (]/)[0].toLowerCase() : v.dvtCan

/**
 * Vật tư phải bày HAI dòng trên tờ sản phẩm: dòng của sản phẩm (định mức, cần) và
 * dòng con mang số của cả lệnh. Đúng khi đơn mua không tách được cho riêng dòng
 * bảng kê này — vật tư gom nhiều dòng, hoặc mua theo đơn vị khác đơn vị định mức.
 */
export const haiDong = (v: VtlVatTu) => v.soDong > 1 || v.quyDoi != null

/** Mã trên URL có đúng dạng uuid không — sai thì 404, không để Postgres ném lỗi. */
export const laUuid = (s: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
