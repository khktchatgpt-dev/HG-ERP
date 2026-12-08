/**
 * SỔ ĐÃ GHI (bản vẽ 13/11/2026 https://claude.ai/artifact/4ub2By9o62SJN4wCcXGrFe,
 * duyệt Q1–Q7) — logic THUẦN dùng chung server + client: hình dữ liệu, luật sửa
 * được không, kiểm ô gõ, tính lại kg. Màn "Sổ theo ngày" đã gỡ 08/12/2026 (bốn loại
 * "cần soát" + ô chữ của nó đi theo); phần còn lại phục vụ ngăn sửa của Sổ công đoạn
 * và trang phiếu (`lib/trang-phieu`).
 *
 * Luật sửa (Q3–Q5): dòng sổ sửa thẳng Đạt · Lỗi · Người làm · Lý do/Ghi chú tới
 * khi LỆNH ĐÓNG. Ghi nhầm chi tiết / lệnh / công đoạn / ngày thì xoá dòng rồi ghi
 * lại. Chốt sổ ngày đã gỡ 08/12/2026 (bản vẽ WufCimq4… Bước 2): không còn khoá
 * theo (tổ × ngày) — ghi là vào sổ, sai thì sửa phiếu.
 */

import type { NcrLine } from './bien-ban-loi'

export type SdgDocStatus = 'nhap' | 'cho_xac_nhan' | 'da_xac_nhan' | 'tu_choi'

export type SdgDoc = {
  id: string
  doc_no: string
  lsx_id: string
  lsx_code: string
  /** Lệnh đã đóng / huỷ → sổ khoá hẳn. */
  lsx_closed: boolean
  stage: string
  stage_label: string
  team_id: string | null
  team_name: string | null
  entry_date: string
  status: SdgDocStatus
  shift: number | null
  worker_count: number | null
  hours_per_worker: number | null
  labor_hours: number | null
  created_by: string | null
  created_at: string
}

export type SdgLine = {
  id: string
  /** null = dòng lẻ trước phiếu (0172) — coi như chính thức. */
  doc_id: string | null
  lsx_id: string
  entry_date: string
  team_id: string | null
  stage: string
  component_id: string
  product_code: string | null
  /** Tên SP (name_vi) — thống kê ở xưởng nhớ SP theo tên hơn theo mã HG. */
  product_name: string | null
  name: string
  cluster: string | null
  qty_per_unit: number | null
  /** ĐM kg / cái — cột "ĐM kg" của file Excel đối chiếu. */
  dm_kg: number | null
  /** Thứ tự trong Bảng chi tiết — lưới xếp theo đây, không theo giờ ghi. */
  sort: number
  /** Phải làm của chi tiết (Hồ sơ lệnh: total_needed). null = không tra được. */
  needed: number | null
  /** Đã làm luỹ kế CHÍNH THỨC ở công đoạn này — cùng số ô Hồ sơ lệnh. */
  done: number | null
  /** Khả dụng ở công đoạn này (wipNumbers). null = đầu lộ trình. */
  available: number | null
  qty: number
  defect: number
  /** Sửa lại (hỏng cứu được) — biên bản lỗi NCR đếm cả phế lẫn sửa lại (0307). */
  rework: number
  kg: number | null
  worker: string
  note: string
  defect_code: string | null
  defect_reason: string
  created_by: string | null
  created_at: string
}

/** Biên bản lỗi (NCR, 0307) của một phiếu — mới nhất trước; số chụp để so với sổ. */
export type SdgNcr = {
  id: string
  code: string
  doc_id: string
  cancelled_at: string | null
  cancel_reason: string | null
  lines: NcrLine[]
}

export const isDraftStatus = (s: SdgDocStatus | null | undefined) =>
  s === 'nhap' || s === 'tu_choi'

/**
 * Sửa được không — trả LÝ DO khoá (câu bày tại chỗ), null = sửa được.
 * Người ghi, quản đốc (manager) và admin sửa được; như `deleteEntry`.
 */
export function khoaVi(
  l: Pick<SdgLine, 'created_by'>,
  doc: Pick<SdgDoc, 'lsx_closed'> | null,
  ctx: { meId: string; canAll: boolean },
): string | null {
  if (doc?.lsx_closed) return 'Lệnh đã đóng — sổ khoá hẳn'
  if (!ctx.canAll && l.created_by !== ctx.meId) return 'Chỉ người ghi dòng này sửa được'
  return null
}

/**
 * Đọc số gõ kiểu Việt: "1.080" = 1080 (dấu chấm ngăn nghìn), "2,5" = 2,5.
 * Trống → 0. Trả null khi gõ không ra số.
 */
export function parseSo(raw: string): number | null {
  const s = raw.replace(/\s/g, '')
  if (!s) return 0
  const t = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)
    ? s.replace(/\./g, '').replace(',', '.')
    : s.replace(',', '.')
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

export type SdgDraft = {
  qty?: string
  defect?: string
  worker?: string
  /** Lý do lỗi khi có lỗi, ngược lại là ghi chú. */
  text?: string
}

/** Câu chặn của MỘT dòng đang sửa — null = lưu được. Cùng luật entryLineSchema. */
export function draftProblem(
  l: Pick<SdgLine, 'qty' | 'defect' | 'defect_code' | 'defect_reason'>,
  d: SdgDraft,
): { field: 'qty' | 'defect' | 'text'; msg: string } | null {
  const qty = d.qty != null ? parseSo(d.qty) : l.qty
  const defect = d.defect != null ? parseSo(d.defect) : l.defect
  if (qty == null || qty < 0) return { field: 'qty', msg: 'Đạt phải là số không âm' }
  if (defect == null || defect < 0)
    return { field: 'defect', msg: 'Lỗi phải là số không âm' }
  if (qty <= 0 && defect <= 0)
    return { field: 'qty', msg: 'Dòng không còn số nào — bấm Xoá thay vì để 0' }
  if (defect > 0) {
    // Ô chữ đang là lý do lỗi: trống (sau sửa) và chưa có mã → chặn.
    const lyDo = d.text != null ? d.text.trim() : l.defect_reason.trim()
    const coMa = d.text == null && !!l.defect_code
    if (!lyDo && !coMa) return { field: 'text', msg: 'Có lỗi thì phải ghi lý do' }
  }
  return null
}

/**
 * Kg sau khi đổi SL: giữ đúng tỉ lệ kg/cái của dòng (kg ghi lúc nhập = ĐM × SL,
 * hoặc kg gõ tay) — đổi 84 → 74 thì kg đổi theo. Dòng chưa có kg thì tính từ ĐM.
 */
export function scaleKg(
  oldKg: number | null,
  oldQty: number,
  newQty: number,
  dmKg: number | null,
): number | null {
  const r2 = (n: number) => Math.round(n * 100) / 100
  if (oldKg != null && oldQty > 0) return r2((oldKg * newQty) / oldQty)
  if (dmKg != null && dmKg > 0 && newQty > 0) return r2(dmKg * newQty)
  return oldKg != null && newQty === 0 ? 0 : null
}
