/**
 * LỆCH KHI NHẬN THEO ĐƠN — Kho ghi ngay trên phiếu, Cung ứng quyết
 * (B2 + B3 kế hoạch nhận hàng 06/12/2026, doc UTAagKxh2Sd3xCQiJP9GN6).
 *
 * Trước đây hàng sai / hỏng / ngoài đơn chỉ có hộp "Báo sự cố" tách rời phiếu
 * (cả hệ thống 1 sự cố), còn mã không có trong đơn phải lập phiếu ngoài đơn
 * riêng — không gắn đơn, không gắn NCC, Cung ứng không biết. Nay mỗi chuyện
 * lệch là MỘT dòng trong phiếu nhận theo đơn:
 *
 *   · thiếu — NCC hẹn giao bù / NCC không giao nữa (không đổi tồn);
 *   · sai quy cách, hỏng — phần đó vào KHU CHỜ (tồn khoá, chưa dùng được);
 *   · mã ngoài đơn — NCC giao kèm không tính tiền (vào tồn) / chưa rõ (khu chờ).
 *
 * Mỗi chuyện thành một sự cố trên đơn (`supply_po_issues`) — Cung ứng quyết
 * (Q3: người phụ trách đơn), Kho làm phần kho theo quyết định đó ở màn Hàng chờ
 * xử lý. Kho KHÔNG sửa đơn mua, KHÔNG đóng dòng thiếu (Q4).
 *
 * Thuần, có test — form, service và màn Hàng chờ dùng chung.
 */
import type { IssueKind } from './po-tracking'

export const LECH_LOAI = [
  'thieu_giao_bu',
  'thieu_khong_giao',
  'sai_quy_cach',
  'hong_loi',
] as const
export type LechLoai = (typeof LECH_LOAI)[number]

export const LECH_NHAN: Record<LechLoai, string> = {
  thieu_giao_bu: 'Thiếu · NCC giao bù',
  thieu_khong_giao: 'Thiếu · NCC không giao nữa',
  sai_quy_cach: 'Sai quy cách',
  hong_loi: 'Hỏng / lỗi',
}

/** Hàng ngoài đơn: NCC giao kèm (vào tồn) hay chưa rõ (khu chờ). */
export const NGOAI_DON_LOAI = ['kem', 'cho'] as const
export type NgoaiDonLoai = (typeof NGOAI_DON_LOAI)[number]
export const NGOAI_DON_NHAN: Record<NgoaiDonLoai, string> = {
  kem: 'NCC giao kèm, không tính tiền — vào tồn',
  cho: 'Chưa rõ — vào khu chờ, Cung ứng quyết',
}

/** Phần lệch này có NẰM trong phiếu (vào khu chờ) không — thiếu thì không. */
export function vaoKhuCho(loai: LechLoai): boolean {
  return loai === 'sai_quy_cach' || loai === 'hong_loi'
}

export function loaiSuCo(loai: LechLoai): IssueKind {
  return loai === 'sai_quy_cach'
    ? 'sai_quy_cach'
    : loai === 'hong_loi'
      ? 'hong_loi'
      : 'thieu_so_luong'
}

const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })

/**
 * Câu mô tả sự cố. Mở đầu bằng `[mã phiếu]` — màn Hàng chờ và trang đơn nối
 * sự cố với phiếu / lô bằng đúng tiền tố này (sổ sự cố không có cột phiếu).
 */
export function moTaLech(p: {
  docCode: string
  loai: LechLoai
  qty: number
  unit: string | null
  code: string | null
  name: string
  ghiChu: string
}): string {
  const hang = `${p.code ? `${p.code} ` : ''}${p.name}`
  const sl = `${so(p.qty)}${p.unit ? ` ${p.unit}` : ''}`
  const duoi =
    p.loai === 'thieu_giao_bu'
      ? 'NCC hẹn giao bù'
      : p.loai === 'thieu_khong_giao'
        ? 'NCC báo không giao nữa — chờ Cung ứng đóng dòng'
        : 'đang ở khu chờ, chờ Cung ứng quyết'
  const gc = p.ghiChu.trim() ? ` · ${p.ghiChu.trim()}` : ''
  return `[${p.docCode}] ${LECH_NHAN[p.loai]} ${sl} — ${hang} · ${duoi}${gc}`
}

export function moTaNgoaiDon(p: {
  docCode: string
  loai: NgoaiDonLoai
  qty: number
  unit: string | null
  code: string | null
  name: string
  ghiChu: string
}): string {
  const hang = `${p.code ? `${p.code} ` : ''}${p.name}`
  const sl = `${so(p.qty)}${p.unit ? ` ${p.unit}` : ''}`
  const duoi =
    p.loai === 'kem'
      ? 'NCC giao kèm, không tính tiền — Kho đã nhận vào tồn'
      : 'đang ở khu chờ, chờ Cung ứng quyết'
  const gc = p.ghiChu.trim() ? ` · ${p.ghiChu.trim()}` : ''
  return `[${p.docCode}] Mã ngoài đơn ${sl} — ${hang} · ${duoi}${gc}`
}

/** Mã phiếu ở đầu câu mô tả sự cố (`[PNK-…] …`), không có thì null. */
export function phieuCuaSuCo(moTa: string): string | null {
  const m = /^\[([A-Z]{2,4}-\d{4}-\d{3,6})\]/.exec(moTa)
  return m ? m[1] : null
}

/**
 * Cách Cung ứng xử lý — nút bấm nhanh khi đóng sự cố. Câu ghi nguyên văn vào
 * `resolution`; màn Hàng chờ đọc câu đầu để nói Kho phải làm gì tiếp.
 */
export const CACH_XU_LY = [
  { key: 'dung', label: 'Chấp nhận dùng', viecKho: 'mo_khoa' },
  { key: 'tra', label: 'Trả NCC', viecKho: 'xuat_tra' },
  { key: 'doi', label: 'NCC đổi hàng', viecKho: 'xuat_tra' },
  { key: 'mien_phi', label: 'Nhận không tính tiền', viecKho: 'mo_khoa' },
  { key: 'them_don', label: 'Thêm vào đơn', viecKho: 'mo_khoa' },
  { key: 'dong_dong', label: 'Đóng dòng thiếu', viecKho: null },
  { key: 'giao_bu', label: 'NCC đã giao bù', viecKho: null },
] as const
export type CachXuLy = (typeof CACH_XU_LY)[number]
export type ViecKho = 'mo_khoa' | 'xuat_tra'

/** Kho phải làm gì với lô chờ sau khi Cung ứng đã quyết (đọc từ câu xử lý). */
export function viecKhoTheoQuyet(resolution: string | null): ViecKho | null {
  if (!resolution) return null
  const r = resolution.trim().toLowerCase()
  for (const c of CACH_XU_LY)
    if (c.viecKho && r.startsWith(c.label.toLowerCase())) return c.viecKho
  return null
}

/** Nút gợi ý theo loại sự cố — thiếu thì không có "trả NCC", hỏng thì không có "đóng dòng". */
export function cachHopVoi(kind: IssueKind, ngoaiDon: boolean): CachXuLy[] {
  const k = (keys: string[]) => CACH_XU_LY.filter((c) => keys.includes(c.key))
  if (ngoaiDon) return k(['them_don', 'mien_phi', 'tra'])
  if (kind === 'thieu_so_luong') return k(['giao_bu', 'dong_dong'])
  if (kind === 'sai_quy_cach' || kind === 'hong_loi') return k(['dung', 'tra', 'doi'])
  return []
}

/** Sự cố có phải của hàng ngoài đơn không (đọc từ câu mô tả). */
export function laNgoaiDon(moTa: string): boolean {
  return /^\[[^\]]+\] Mã ngoài đơn /.test(moTa)
}

export type DongNhanLech = {
  po_line_id: string
  material_id: string
  /** Số ĐẠT vào tồn dùng được. */
  qty: number
  note?: string | null
  bin_id?: string | null
  qty2_actual?: number | null
  lech?: { loai: LechLoai; qty: number; ghi_chu: string } | null
}

/**
 * Tách dòng form thành dòng gửi server: phần đạt (`ok`) + phần sai / hỏng
 * (`blocked`, cùng dòng đơn, ghi chú = lý do). Dòng chỉ thiếu thì không thêm gì.
 * Dòng đạt 0 mà có phần khoá thì chỉ gửi phần khoá.
 */
export function tachDongGui<T extends DongNhanLech>(
  rows: T[],
): Array<Omit<T, 'lech'> & { stock_status?: 'blocked' }> {
  const out: Array<Omit<T, 'lech'> & { stock_status?: 'blocked' }> = []
  for (const r of rows) {
    const { lech, ...rest } = r
    if (r.qty > 0) out.push(rest)
    if (lech && vaoKhuCho(lech.loai) && lech.qty > 0)
      out.push({
        ...rest,
        qty: lech.qty,
        qty2_actual: null,
        bin_id: null,
        stock_status: 'blocked',
        note: `${LECH_NHAN[lech.loai]}${lech.ghi_chu.trim() ? ` — ${lech.ghi_chu.trim()}` : ''}`,
      })
  }
  return out
}

/**
 * Câu báo sau khi ghi sổ phiếu nhận theo đơn — nói RIÊNG phần vào tồn dùng được,
 * phần vào khu chờ, phần giao kèm. Trước đây gộp "n dòng · x đơn vị — tồn đã
 * cộng", nên phiếu chỉ có hàng hỏng báo "0 dòng · 0 đơn vị — tồn đã cộng".
 */
export function cauDaGhiNhan(p: {
  soDong: number
  lanNay: number
  /** Dòng chọn trạng thái khoá trên lưới (đường cũ, đang ẩn). */
  vaoKhoa: number
  lech: { loai: LechLoai; qty: number }[]
  ngoai: { loai: NgoaiDonLoai; qty: number }[]
  anh: number
  anhLoi: number
}): string {
  const cho = [
    ...p.lech.filter((x) => vaoKhuCho(x.loai)),
    ...p.ngoai.filter((x) => x.loai === 'cho'),
  ]
  const kem = p.ngoai.filter((x) => x.loai === 'kem')
  const choQty = cho.reduce((s, x) => s + x.qty, 0) + p.vaoKhoa
  const suCo = p.lech.length + p.ngoai.length
  return [
    p.soDong > 0 ? `${p.soDong} dòng · ${so(p.lanNay)} đơn vị vào tồn dùng được` : '',
    choQty > 0 ? `${so(choQty)} đơn vị vào khu chờ` : '',
    kem.length > 0 ? `${kem.length} mã ngoài đơn giao kèm vào tồn` : '',
    suCo > 0 ? `${suCo} sự cố gửi Cung ứng` : '',
    p.anh > 0
      ? p.anhLoi
        ? `${p.anh - p.anhLoi}/${p.anh} ảnh phiếu giao đã đính — ${p.anhLoi} ảnh lỗi, đính lại ở đơn mua`
        : `${p.anh} ảnh phiếu giao`
      : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

/**
 * Đạt + lệch của MỘT dòng đơn không được quá số còn chờ (kiểm thử 06/12/2026):
 * hàng sai / hỏng vào khu chờ là hàng NCC đã giao — máy chủ tính nó vào "đã về"
 * và chặn "Nhận vượt số còn thiếu"; thiếu thì đạt + thiếu > còn chờ là vô nghĩa.
 * Báo TẠI CHỖ thay vì để người dùng bấm Ghi sổ rồi mới ăn lỗi.
 */
export function lechVuotConCho(p: {
  conCho: number
  lanNay: number
  loai: LechLoai
  qty: number
  unit?: string | null
}): string | null {
  if (p.lanNay + p.qty <= p.conCho + 1e-9) return null
  const u = p.unit ? ` ${p.unit}` : ''
  const toiDa = Math.max(0, p.conCho - p.lanNay)
  return `Đạt ${so(p.lanNay)} + ${LECH_NHAN[p.loai].toLowerCase()} ${so(p.qty)} vượt số còn chờ ${so(p.conCho)}${u} — lệch tối đa ${so(toiDa)}${u}, hoặc bớt cột Lần này`
}

/** Câu chặn của một dòng lệch (null = ổn). */
export function loiLech(l: {
  loai: LechLoai
  qty: number
  ghi_chu: string
}): string | null {
  if (!(l.qty > 0)) return 'Ghi số lượng lệch'
  if (vaoKhuCho(l.loai) && l.ghi_chu.trim().length < 3)
    return 'Ghi rõ sai / hỏng thế nào (ít nhất 3 ký tự)'
  return null
}

/**
 * Sự cố của một LÔ CHỜ (màn Hàng chờ xử lý). Sổ sự cố không có cột phiếu / vật
 * tư, nên ghép bằng: cùng đơn + mã phiếu ở đầu câu mô tả + (cùng dòng đơn, hoặc
 * — hàng ngoài đơn — câu mô tả nêu mã vật tư). Lấy sự cố MỚI NHẤT khớp; lô khoá
 * từ trước B3 (không có sự cố đi kèm) trả null — Kho tự quyết như cũ.
 */
export function suCoCuaLo<
  I extends {
    po_id: string
    po_line_id: string | null
    description: string
    created_at: string
  },
>(
  lo: {
    po_id: string | null
    po_line_id: string | null
    doc_code: string | null
    material_code: string | null
  },
  issues: I[],
): I | null {
  if (!lo.po_id || !lo.doc_code) return null
  const khop = issues.filter(
    (i) =>
      i.po_id === lo.po_id &&
      phieuCuaSuCo(i.description) === lo.doc_code &&
      (lo.po_line_id
        ? i.po_line_id === lo.po_line_id
        : i.po_line_id == null &&
          laNgoaiDon(i.description) &&
          !!lo.material_code &&
          i.description.includes(` ${lo.material_code} `)),
  )
  if (khop.length === 0) return null
  return khop.reduce((a, b) => (b.created_at > a.created_at ? b : a))
}
