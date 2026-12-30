import type { DhTinh } from '@/lib/kho-don-hang'
import type { KdTinh } from '@/lib/kho-don-theo-lenh'

/**
 * Dùng chung trang Kho · Đơn hàng (danh sách → một đơn hàng) và trang một đơn
 * mua của Kho. Không chạm DB — client + server cùng import.
 *
 * 01/12/2026: "Nhận hàng › Theo lệnh" (`/warehouse/nhap/theo-lenh`) thành mục
 * menu riêng "Đơn hàng" — link cũ chuyển ở `MOVED_PREFIXES` (proxy.ts).
 */
export const URL_DON_HANG = '/warehouse/don-hang'
export const donHangHref = (lsxId: string) => `${URL_DON_HANG}/${lsxId}`
/** Trang một đơn mua; mở từ đơn hàng thì mang đơn hàng theo (cột "phần của lệnh"). */
export const donHref = (poId: string, lsxId?: string | null) =>
  `/warehouse/don-mua/${poId}${lsxId ? `?lenh=${lsxId}` : ''}`

/** Trang đơn, tô sáng một dòng hàng. `tuMon`: mở từ Nhận hàng › Theo mặt hàng. */
export const donDongHref = (poId: string, lineId: string, tuMon = false) =>
  `/warehouse/don-mua/${poId}?dong=${lineId}${tuMon ? '&tu=mon' : ''}`

export const LA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Trạng thái lệnh (đơn hàng) — chữ ngắn cho cột "Sản xuất". */
export const LENH_TT: Record<string, string> = {
  approved: 'Đã duyệt',
  in_progress: 'Đang SX',
  completed: 'Đã xong',
}

/** Tình trạng một mã của đơn hàng (lưới Vật tư, dải Đường đi). */
export const DH_TINH_NHAN: Record<DhTinh, string> = {
  da_ve: 'Đã về',
  cho_ve: 'Chờ về',
  chua_dat: 'Chưa đặt',
  trong_kho: 'Trong kho',
  xong: 'Xong',
}

export const TINH_NHAN: Record<KdTinh, string> = {
  du: 'Về đủ',
  mot_phan: 'Về một phần',
  chua_ve: 'Chưa về',
  chua_dat: 'Chưa đặt',
  huy: 'Đơn huỷ có phiếu nhập',
}

/*
  Kho nhận được từ khi đơn ĐÃ DUYỆT (03/12/2026, chủ dự án: anh Hào kẹt 45 đơn chờ
  Cung ứng bấm “NCC xác nhận”). Như SAP/Odoo/Dynamics: xác nhận của NCC là tuỳ
  chọn, hàng đã về tức là đã có. Cùng tập với `RECEIVABLE` của máy chủ.
*/
const DUOC_NHAN = new Set(['approved', 'ordered', 'confirmed', 'in_transit', 'partial'])

/**
 * Vì sao chưa nhận hàng được đơn này — nói TẠI CHỖ (dưới đầu trang), không chỉ
 * tooltip. `null` = nhận được.
 */
export function lyDoKhoaNhan(
  d: { po_code: string; status: string; tinh: KdTinh } | null,
  canEdit: boolean,
): string | null {
  if (!d) return 'Chọn một đơn mua (hoặc một mã chỉ có một đơn đang chờ) trước'
  if (d.tinh === 'huy') return `${d.po_code} đã huỷ — Kho không nhận hàng cho đơn huỷ`
  if (d.tinh === 'chua_dat')
    return `${d.po_code} chưa được duyệt nên chưa nhận được. Người đặt bên Cung ứng phải gửi duyệt trước`
  if (d.tinh === 'du') return `${d.po_code} đã nhận đủ — không còn hàng để nhận`
  if (!DUOC_NHAN.has(d.status))
    return `${d.po_code} đang ở trạng thái chưa nhận hàng được`
  if (!canEdit) return 'Chỉ phòng Kho ghi phiếu nhập'
  return null
}
