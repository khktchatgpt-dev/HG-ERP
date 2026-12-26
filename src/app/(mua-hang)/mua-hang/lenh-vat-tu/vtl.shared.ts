import {
  VTL_LOC,
  VTL_VIEC,
  type VtlLoc,
  type VtlVatTu,
  type VtlViec,
} from '@/lib/vat-tu-theo-lenh'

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
 * Bộ lọc của màn Vật tư (`[lsx]/vat-tu`) viết trên URL: `sp` mở sản phẩm, `tab` mở Cả
 * lệnh hoặc đơn ngoài bảng kê; `xem` ô lọc tình trạng, `viec` một việc trong ô Còn phải
 * đặt, `nhom` nhóm vật tư, `q` ô tìm, `tre` chỉ dòng trễ hẹn. Trang một vật tư mang nguyên bộ này theo — để "vật tư trước /
 * sau" đi đúng tập đang lọc và lối quay về mở lại đúng danh sách.
 *
 * Chế độ xem (bản rà 8 bước 3) KHÔNG có tham số riêng cho Cần đặt / Gắn mã / Tất cả —
 * chúng là ô `xem`. Chỉ Hàng về có `che=ve` (đổi đơn vị của hàng), kèm `hen` lọc đơn trễ
 * hẹn / chưa ghi hẹn. `xep` là cột đang xếp (`thieu.g`).
 *
 * `mua` (bản rà 8 bước 4): phần của một người mua — id người, hoặc `chua_ai`; đi theo mọi
 * chế độ và mọi tờ. `bu` (bước 6): chỉ vật tư còn phải đặt mà tồn kho đủ bù — chỉ có nghĩa
 * trong ô Còn phải đặt.
 */
export type LocUrl = {
  sp?: string | null
  tab?: string | null
  xem?: string | null
  viec?: string | null
  nhom?: string | null
  q?: string | null
  tre?: boolean | null
  che?: string | null
  hen?: string | null
  xep?: string | null
  mua?: string | null
  bu?: boolean | null
}

const thamSoLoc = (q: LocUrl): string => {
  const u = new URLSearchParams()
  if (q.sp) u.set('sp', q.sp)
  else if (q.tab) u.set('tab', q.tab)
  // Hàng về có bộ lọc phụ của riêng nó; ô tình trạng, việc, "trễ hẹn" theo vật tư không áp.
  const ve = q.che === 've'
  if (ve) {
    u.set('che', 've')
    if (q.hen) u.set('hen', q.hen)
  } else if (q.xem) u.set('xem', q.xem)
  // Việc chỉ có nghĩa trong ô Còn phải đặt — ô khác thì không ghi lên URL.
  if (!ve && q.viec && q.xem === 'con') u.set('viec', q.viec)
  if (!ve && q.bu && q.xem === 'con') u.set('bu', '1')
  if (q.mua) u.set('mua', q.mua)
  if (q.nhom) u.set('nhom', q.nhom)
  if (q.q) u.set('q', q.q)
  if (!ve && q.tre) u.set('tre', '1')
  if (q.xep) u.set('xep', q.xep)
  const s = u.toString()
  return s ? `?${s}` : ''
}

/**
 * Đường tới màn VẬT TƯ của một lệnh (`[lsx]/vat-tu`, bản vẽ 7 màn ②). Địa chỉ `[lsx]`
 * trần là màn Tổng quan của lệnh.
 */
export const duongTo = (lsx: string, q: LocUrl = {}): string =>
  `${GOC}/${lsx}/vat-tu${thamSoLoc(q)}`

/**
 * File Excel của lệnh (bản vẽ 7, tính năng 13). Không có `q` = bản đủ: tờ Cả lệnh + mỗi sản
 * phẩm một tờ + đơn ngoài bảng kê. Có `q` (bản rà 8 bước 8) = ĐÚNG thứ đang xem ở màn Vật
 * tư: một tờ, đúng bộ lọc; chế độ Hàng về ra danh sách đơn đang chờ hàng.
 */
export const duongExcel = (lsx: string, q?: LocUrl): string =>
  `/api/dept/supply/vat-tu-lenh/${lsx}/excel${q ? thamSoLoc(q) : ''}`

/**
 * Trang IN bảng họp (bản vẽ 7, tính năng 14). Không có `sp` / `tab` = mỗi sản phẩm một
 * trang; có thì in đúng tờ đang xem, kèm bộ lọc đang áp.
 */
export const duongIn = (lsx: string, q: LocUrl = {}): string =>
  `/print/supply/vat-tu-lenh/${lsx}${thamSoLoc(q)}`

/** Đường tới trang MỘT VẬT TƯ trong lệnh (bản vẽ 7 màn ③), mang theo bộ lọc đang xem. */
export const duongVatTu = (lsx: string, vt: string, q: LocUrl = {}): string =>
  `${GOC}/${lsx}/vat-tu/${encodeURIComponent(vt)}${thamSoLoc(q)}`

/**
 * Tờ ngoài các tờ sản phẩm của trang Bảng kê mua: danh sách chỗ cần hỏi của cả lệnh
 * (`?tab=hoi`). Nằm ở file này vì trang máy chủ cũng đọc — hằng xuất từ file
 * 'use client' sang máy chủ chỉ là một tham chiếu, không phải giá trị.
 */
export const TO_HOI = 'hoi'

/**
 * Một lệnh trên ô chọn. `coBangKe`: lệnh có bảng kê mua; `coHoSo`: chưa có bảng kê
 * nhưng hồ sơ sản phẩm có định mức vật tư mua để lấy số cần. `ngayXuat` (yyyy-mm-dd):
 * ô chọn xếp theo ngày này.
 */
export type LenhGon = {
  id: string
  code: string
  coBangKe: boolean
  coHoSo?: boolean
  ngayXuat?: string | null
}

/** Trang hồ sơ sản phẩm, mở tab Định mức — nơi Kỹ thuật khai và gắn mã kho. */
export const duongHoSoSp = (spId: string) => `/thu-vien/${spId}?tab=dinh-muc`

/** Ghép lớp bằng mảng — hook format lột khoảng trắng trong template string. */
export const lop = (...a: (string | false | null | undefined)[]) =>
  a.filter(Boolean).join(' ')

/** Ô lọc của một tờ: tất cả, hoặc một ô tình trạng (`VTL_LOC`). */
export type Xem = 'tat_ca' | VtlLoc
export const xemHopLe = (s: string | undefined): Xem | null =>
  s === 'tat_ca' || (VTL_LOC as readonly string[]).includes(s ?? '') ? (s as Xem) : null

/** Việc trên URL (`?viec=`) — chỉ nhận khi đang ở ô Còn phải đặt; sai thì coi như không lọc. */
export const viecHopLe = (xem: Xem | null, s: string | undefined): VtlViec | null =>
  xem === 'con' && (VTL_VIEC as readonly string[]).includes(s ?? '')
    ? (s as VtlViec)
    : null

/**
 * Thứ đang xem ở màn Vật tư: một sản phẩm (khoá = id sản phẩm), hoặc hai danh sách của cả
 * lệnh. URL: `?sp=<id>` hoặc `?tab=lenh|ngoai`.
 */
export const TO_KHAC = ['lenh', 'ngoai'] as const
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

/** Đơn vị của các số cả lệnh, viết gọn ("Bì (104 sợi)" → "bì"). */
export const dvtGon = (v: VtlVatTu) =>
  v.quyDoi != null ? v.dvtCan.split(/[ (]/)[0].toLowerCase() : v.dvtCan

/** Mã trên URL có đúng dạng uuid không — sai thì 404, không để Postgres ném lỗi. */
export const laUuid = (s: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
