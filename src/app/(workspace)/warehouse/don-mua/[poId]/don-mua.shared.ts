import type { HangCuaDonData } from '../../nhap/tai-hang-cua-don'

/** Kiểu, hằng dùng chung giữa các khối trang một đơn mua (B2 07/12/2026 tách file). */

export type DonTab = 'dong' | 'phieu' | 'dot' | 'su_co'

/** Phần của MỘT lệnh trong đơn — khi trang mở từ trang lệnh (`?lenh=`). */
export type PhanLenh = {
  lsx_id: string
  code: string
  /** Lệnh chính của đơn khi lệnh đang xem chỉ là lệnh đi kèm. */
  lenh_chinh: string | null
  gop: string[]
  /** Theo id dòng đơn — dòng không có ở đây không thuộc lệnh này. */
  dong: Record<string, { dat: number; ve: number; chia: boolean }>
}

export type DongDon = HangCuaDonData['lines'][number]
export type PhieuDon = HangCuaDonData['docs'][number]

export const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })

export const TAB_TEN: Record<DonTab, string> = {
  dong: 'Dòng hàng',
  phieu: 'Phiếu kho',
  dot: 'Đợt giao',
  su_co: 'Sự cố',
}

export const LOAI_PHIEU: Record<string, string> = {
  receipt: 'Phiếu nhập',
  return: 'Trả NCC',
  reversal: 'Phiếu đảo',
  adjustment: 'Điều chỉnh',
}

/** Phiếu còn hiệu lực (chưa bị đảo) — nguồn meta cho cột phiếu và lịch sử dòng. */
export const phieuHieuLuc = (docs: readonly PhieuDon[]) =>
  docs
    .filter((d) => !d.reversed_by)
    .map((d) => ({
      doc_id: d.doc_id,
      code: d.code,
      at: d.at,
      so_ncc: d.so_ncc ?? null,
      nguoi_lap: d.nguoi_lap ?? null,
    }))
