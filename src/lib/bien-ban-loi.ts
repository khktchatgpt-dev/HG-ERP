/**
 * BIÊN BẢN XỬ LÝ SẢN PHẨM LỖI (NCR) — bậc 1, logic THUẦN dùng chung server +
 * client + trang in (bản vẽ https://claude.ai/artifact/61sckCd7E3HewzPdATuCoH,
 * duyệt Q1–Q7 28/11/2026).
 *
 * Một biên bản = một phiếu báo sản lượng (Q1), gồm mọi dòng có Lỗi (phế) hoặc
 * Sửa lại. Số CHỤP lúc lập (Q4) — giấy đã ký phải khớp ERP; sổ sửa sau thì
 * `soDaDoi` nói đổi thế nào để màn báo, không tự đổi biên bản.
 */

export type NcrSeverity = 'critical' | 'major' | 'minor'

export const MUC_DO: { key: NcrSeverity; label: string }[] = [
  { key: 'critical', label: 'Nghiêm trọng' },
  { key: 'major', label: 'Nặng' },
  { key: 'minor', label: 'Nhẹ' },
]

/** Một dòng sổ chụp vào biên bản. */
export type NcrLine = {
  entry_id: string
  product_code: string | null
  product_name: string | null
  name: string
  cluster: string | null
  /** Đạt của dòng sổ — để tính SL kiểm tra. */
  qty: number
  /** Lỗi = phế bỏ hẳn. */
  defect: number
  /** Hỏng nhưng sửa lại được. */
  rework: number
  /** Lý do lỗi dạng chữ (nhãn danh mục, hoặc chữ gõ tự do). */
  reason: string
}

/** Dòng sổ tối thiểu để biết có lỗi không. */
export type DongCoLoi = { defect: number; rework?: number | null }

export const coLoi = (l: DongCoLoi) => l.defect > 0 || (l.rework ?? 0) > 0

/** SL kiểm tra = đạt + lỗi + sửa lại của dòng sổ (ghi chú dưới bảng in nói đúng câu này). */
export const soKiemTra = (l: Pick<NcrLine, 'qty' | 'defect' | 'rework'>) =>
  l.qty + l.defect + l.rework

/** Tỷ lệ lỗi = (lỗi + sửa lại) / SL kiểm tra; null khi SL kiểm tra = 0. */
export function tyLeLoi(l: Pick<NcrLine, 'qty' | 'defect' | 'rework'>): number | null {
  const kt = soKiemTra(l)
  return kt > 0 ? (l.defect + l.rework) / kt : null
}

export function tongNcr(lines: NcrLine[]) {
  const t = lines.reduce(
    (a, l) => ({
      qty: a.qty + l.qty,
      defect: a.defect + l.defect,
      rework: a.rework + l.rework,
    }),
    { qty: 0, defect: 0, rework: 0 },
  )
  return { ...t, kiemTra: soKiemTra(t), tyLe: tyLeLoi(t) }
}

/** "2,0%" — một chữ số lẻ, dấu phẩy kiểu Việt. */
export const pct = (r: number | null) =>
  r == null
    ? '—'
    : `${(r * 100).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`

/** Loại lỗi gộp của biên bản (mục 3): các lý do khác nhau, giữ thứ tự gặp. */
export function loaiLoi(lines: NcrLine[]): string {
  return [...new Set(lines.map((l) => l.reason.trim()).filter(Boolean))].join('; ')
}

/**
 * Sổ đã đổi sau khi lập? So số chụp với dòng sổ HIỆN TẠI theo `entry_id`.
 * null = khớp. Dòng chụp không còn trong sổ (đã xoá) tính lỗi hiện tại = 0; dòng
 * mới có lỗi thêm sau khi lập cũng tính vào số sau.
 */
export function soDaDoi(
  chup: NcrLine[],
  hienTai: { id: string; defect: number; rework: number }[],
): { truoc: number; sau: number } | null {
  const now = new Map(hienTai.map((h) => [h.id, h]))
  const truoc = chup.reduce((a, l) => a + l.defect + l.rework, 0)
  let khac = false
  let sau = 0
  for (const l of chup) {
    const h = now.get(l.entry_id)
    const v = h ? h.defect + h.rework : 0
    if (!h || h.defect !== l.defect || h.rework !== l.rework) khac = true
    sau += v
  }
  const daCo = new Set(chup.map((l) => l.entry_id))
  for (const h of hienTai) {
    if (daCo.has(h.id) || h.defect + h.rework <= 0) continue
    khac = true
    sau += h.defect + h.rework
  }
  return khac ? { truoc, sau } : null
}

// ── Tab "Biên bản lỗi" của Báo cáo (bản vẽ 3vDLL5jp…, Q4–Q7) ───────────────

export type NcrTrangThai = 'hieu_luc' | 'doi' | 'huy' | 'chua'

/** Một dòng tab Biên bản lỗi: một biên bản, hoặc một phiếu lỗi CHƯA lập (Q5). */
export type NcrBaoCaoRow = {
  kind: 'ncr' | 'chua'
  /** id biên bản (kind ncr) hoặc id phiếu (kind chua) — khoá React. */
  key: string
  ncr_id: string | null
  code: string | null
  doc_no: string
  entry_date: string
  lsx_code: string
  product_codes: string
  stage_label: string
  team_name: string
  defect: number
  rework: number
  ty_le: number | null
  severity: NcrSeverity | null
  detector: string | null
  trang_thai: NcrTrangThai
  doi: { truoc: number; sau: number } | null
  cancel_reason: string | null
}

export const NCR_TRANG_THAI_LABEL: Record<NcrTrangThai, string> = {
  hieu_luc: 'còn hiệu lực',
  doi: 'sổ đã đổi',
  huy: 'đã huỷ',
  chua: 'chưa lập',
}

/** Chip lọc — số trên chip đếm bằng ĐÚNG hàm lọc này. */
export const NCR_CHIPS: { id: 'all' | NcrTrangThai; label: string; test: (r: NcrBaoCaoRow) => boolean }[] = [
  { id: 'all', label: 'Tất cả', test: () => true },
  { id: 'hieu_luc', label: 'Còn hiệu lực', test: (r) => r.trang_thai === 'hieu_luc' },
  { id: 'doi', label: 'Sổ đã đổi', test: (r) => r.trang_thai === 'doi' },
  { id: 'huy', label: 'Đã huỷ', test: (r) => r.trang_thai === 'huy' },
  { id: 'chua', label: 'Phiếu lỗi chưa lập', test: (r) => r.trang_thai === 'chua' },
]

/** Số trên tab (Q7): biên bản còn hiệu lực (kể cả sổ đã đổi) — không gồm đã huỷ, chưa lập. */
export const soTabBienBan = (rows: NcrBaoCaoRow[]) =>
  rows.filter((r) => r.trang_thai === 'hieu_luc' || r.trang_thai === 'doi').length

/** Ô tìm của tab: mã NCR, số phiếu, mã lệnh, mã hàng — không phân biệt hoa thường. */
export function khopTim(r: NcrBaoCaoRow, q: string): boolean {
  const k = q.trim().toLowerCase()
  if (!k) return true
  return [r.code, r.doc_no, r.lsx_code, r.product_codes]
    .filter(Boolean)
    .some((s) => (s as string).toLowerCase().includes(k))
}

/** Biên bản trước (mới nhất trên), phiếu chưa lập đứng cuối (Q5). */
export function xepBaoCao(rows: NcrBaoCaoRow[]): NcrBaoCaoRow[] {
  const by = (a: NcrBaoCaoRow, b: NcrBaoCaoRow) =>
    b.entry_date.localeCompare(a.entry_date) || (b.code ?? b.doc_no).localeCompare(a.code ?? a.doc_no)
  return [...rows.filter((r) => r.kind === 'ncr').sort(by), ...rows.filter((r) => r.kind === 'chua').sort(by)]
}
