import type { TinhTrang } from '@/lib/gia-cong-so'
import type {
  DiemPayload,
  DongSo,
  PhieuTomTat,
} from '@/modules/dept/production/gia-cong.service'

/**
 * Kiểu + chữ dùng chung của khu Gia công ngoài (B2 bước 2, bản vẽ
 * https://claude.ai/artifact/CqEaovg9cit5uZL1ZyqpsR). Số luôn đến từ máy chủ qua
 * lib/gia-cong-so — màn KHÔNG tự cộng lại.
 */

export type { DiemPayload, DongSo, PhieuTomTat }
export type StageLite = { code: string; label: string }

export type SoPayload = {
  today: string
  rows: DongSo[]
  diem: DiemPayload[]
  phieu: PhieuTomTat[]
  stages: StageLite[]
  can_edit: boolean
}

export type TabSo = TinhTrang | 'tat_ca' | 'phieu' | 'diem'

export const TAB_SO: { key: TabSo; label: string }[] = [
  { key: 'dang', label: 'Đang ở điểm' },
  { key: 'lau', label: 'Lâu chưa nhận ≥14 ngày' },
  { key: 'lech', label: 'Lệch' },
  { key: 'chua_giao', label: 'Chưa giao' },
  { key: 'du', label: 'Đã đủ' },
  { key: 'tat_ca', label: 'Tất cả' },
  { key: 'phieu', label: 'Phiếu đã ghi' },
  { key: 'diem', label: 'Điểm gia công' },
]

/** Tab "Đang ở điểm" gồm cả khoản lâu chưa nhận (lâu là một kiểu đang ở điểm). */
export function hopTab(t: TabSo, tt: TinhTrang): boolean {
  if (t === 'tat_ca') return true
  if (t === 'dang') return tt === 'dang' || tt === 'lau'
  return t === tt
}

export const LOAI_PHIEU: Record<string, string> = {
  giao: 'Giao đi',
  nhan: 'Nhận về',
  chuyen: 'Chuyển điểm',
}
export const KIEU_CHUYEN: Record<string, string> = {
  lam_xong: 'làm xong',
  nguyen_trang: 'nguyên trạng',
}

export const fmt = (n: number) => n.toLocaleString('vi-VN')
export const dmy = (iso: string | null) =>
  iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : ''
export const dm = (iso: string | null) =>
  iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : ''

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

export function nhanCongDoan(stages: StageLite[], code: string) {
  return stages.find((s) => s.code === code)?.label ?? code
}

/** "Hàn" hoặc "Phôi → Đóng gói". */
export function khoangChu(stages: StageLite[], from: string, to: string) {
  return from === to
    ? nhanCongDoan(stages, from)
    : `${nhanCongDoan(stages, from)} → ${nhanCongDoan(stages, to)}`
}

/** Đã rời điểm = giao − ở điểm (đạt + lỗi về + chuyển đi + thiếu khi chuyển). */
export const daRoi = (r: DongSo) => r.so.giao - r.so.o_diem

export function chuTinhTrang(r: DongSo): { txt: string; tone: string } {
  switch (r.tinh_trang) {
    case 'lech':
      return { txt: `rời điểm vượt giao ${fmt(-r.so.o_diem)}`, tone: 'stop' }
    case 'du':
      return { txt: 'đủ', tone: 'ok' }
    case 'chua_giao':
      return { txt: 'chưa giao', tone: 'mut' }
    case 'lau':
      return {
        txt: r.so.lan_nhan_cuoi
          ? `lâu chưa nhận · nhận cuối ${dm(r.so.lan_nhan_cuoi)}`
          : 'lâu chưa nhận · chưa nhận lần nào',
        tone: 'warn',
      }
    default:
      return { txt: 'đang làm', tone: '' }
  }
}

export const phieuHref = (docNo: string) =>
  `/thongke/gia-cong/phieu/${encodeURIComponent(docNo)}`

/** "1.390" = 1390 (luật số VN), "12,5" = 12,5. Trống = 0. */
export function soNhap(s: string): number {
  const t = s.replace(/\s/g, '')
  if (!t) return 0
  const n = /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t.replace(',', '.')
  const v = Number(n)
  return Number.isFinite(v) && v >= 0 ? v : NaN
}
