import { isoToVn, vnToIso } from './date-vn'
import { canReschedule } from './po-reschedule'
import { GHI_TOI_DA } from './vat-tu-ghi-lenh'

/**
 * GHI HẸN LẠI trên hàng đơn của khu Vật tư theo lệnh (bản rà 8 bước 5, duyệt 25/12/2026:
 * https://claude.ai/artifact/MX2ddoNwuoPuRqWy1Gnraj) — phần luật thuần, có test.
 *
 * KHÔNG mở đường ghi mới: màn gọi đúng route dời hẹn của trang đơn mua
 * (`POST /api/dept/supply/pos/<id>/reschedule`), nên trạng thái nào dời được và ai dời được
 * là luật của đơn (`canReschedule` + "đơn của ai"). Các hàm ở đây chỉ để màn nói TRƯỚC
 * vì sao một đơn chưa ghi hẹn lại được — máy chủ vẫn kiểm lại lúc ghi.
 */

/** Người đang xem: `duoc` = soạn được đơn mua; `moiDon` = trưởng phòng Cung ứng / quản trị. */
export type ToiHenLai = { id: string; duoc: boolean; moiDon: boolean }

export type DuocHenLai = { ok: true } | { ok: false; lyDo: string }

export function duocHenLai(
  d: { status: string; nhap: boolean; nguoiId?: string | null; nguoi?: string | null },
  toi: ToiHenLai,
): DuocHenLai {
  if (!toi.duoc)
    return { ok: false, lyDo: 'Chỉ người soạn đơn mua của Cung ứng ghi hẹn lại được' }
  if (d.nhap)
    return { ok: false, lyDo: 'Đơn còn nháp — sửa ngày giao ngay trên đơn rồi gửi duyệt' }
  const g = canReschedule(d.status)
  if (!g.ok) return { ok: false, lyDo: g.reason }
  if (!toi.moiDon && d.nguoiId && d.nguoiId !== toi.id)
    return {
      ok: false,
      lyDo: `Đơn do ${d.nguoi || 'người khác'} phụ trách — nhờ người đó hoặc trưởng phòng Cung ứng ghi hẹn lại`,
    }
  return { ok: true }
}

/**
 * Kiểm ô "Hẹn mới" (gõ dd/mm/yyyy): trả ngày ISO hoặc câu chặn. Hẹn mới phải từ hôm nay
 * trở đi (hẹn đã qua thì đơn vẫn nằm ở "trễ hẹn") và khác ngày đang ghi trên đơn.
 */
export function ngayHenMoi(
  go: string,
  homNay: string,
  henCu: string | null,
): { iso: string } | { loi: string } {
  const t = go.trim()
  if (!t) return { loi: 'Chưa gõ ngày hẹn mới.' }
  const iso = vnToIso(t)
  if (!iso) return { loi: 'Ngày hẹn gõ theo dạng ngày/tháng/năm, ví dụ 10/01/2027.' }
  if (iso < homNay)
    return { loi: `Ngày hẹn mới phải từ hôm nay (${isoToVn(homNay)}) trở đi.` }
  if (henCu && iso === henCu.slice(0, 10))
    return { loi: 'Ngày này đang là ngày hẹn của đơn — gõ ngày khác.' }
  return { iso }
}

/** Dòng ghi vào Ghi chú của lệnh khi dời hẹn có kèm lý do. */
export function ghiChuHenLai(
  poCode: string,
  henCu: string | null,
  henMoi: string,
  lyDo: string,
): string {
  const cu = henCu ? isoToVn(henCu.slice(0, 10)) : 'chưa hẹn'
  return `Hẹn lại ${poCode}: ${cu} → ${isoToVn(henMoi)} · ${lyDo.trim()}`.slice(
    0,
    GHI_TOI_DA,
  )
}
