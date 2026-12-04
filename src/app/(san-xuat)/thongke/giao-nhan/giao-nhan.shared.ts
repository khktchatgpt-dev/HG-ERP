import type {
  DanhSachPayload,
  PgtListRow,
  TransferSourceRow,
} from '@/modules/dept/production/transfer-docs.service'
import { soNgay, type DsTab } from '@/lib/pgt-list'

export type Payload = DanhSachPayload
export type Row = PgtListRow
export type SourceRow = TransferSourceRow

/** Tab màn danh sách: 'cho_giao' là việc (lệnh × công đoạn còn tồn), không phải phiếu. */
export type Tab = DsTab | 'cho_giao' | 'theo_lenh'
export type ChoGiao = DanhSachPayload['cho_giao'][number]

export const TAB_LABEL: Record<Tab, string> = {
  cho_giao: 'Chờ giao',
  cho_nhan: 'Chờ tổ nhận',
  nhan_tre: 'Nhận trễ',
  da_giao: 'Đã giao, chờ tổ khác',
  da_nhan: 'Đã nhận',
  co_chenh: 'Có chênh',
  dao_huy: 'Đã huỷ / đảo',
  tat_ca: 'Tất cả',
  theo_lenh: 'Theo lệnh',
}

export const fmt = (n: number) => n.toLocaleString('vi-VN')
export const dmy = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
export const num = (s: string | undefined) => {
  if (!s) return 0
  const n = Number(s.replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

/** "1.644 cái · 12 cụm" — tổng theo đơn vị, không cộng dọc khác đơn vị. */
export const theoDv = (xs: [string, number][] | null) =>
  xs == null ? '' : xs.map(([u, q]) => `${fmt(q)} ${u}`).join(' · ')

/**
 * Ghép lớp. KHÔNG dùng template string có khoảng trắng đầu (` r`): hook format
 * (sắp lớp Tailwind) lột khoảng trắng trong chuỗi mẫu → "edr" (bẫy B3, 03/11).
 */
export const cx = (...xs: (string | false | null | undefined | 0)[]) =>
  xs.filter(Boolean).join(' ')

/**
 * Câu trạng thái MỘT phiếu (danh sách + trang lệnh dùng chung): huỷ · đảo · chờ
 * nhận (trễ > 1 ngày tô đỏ) · đã đảo · nhận thiếu / dư · đã nhận.
 */
export function trangThaiPhieu(
  r: Pick<
    Row,
    | 'status'
    | 'reverses_doc_no'
    | 'reversed_by_no'
    | 'entry_date'
    | 'to_team_id'
    | 'chenh_dong'
    | 'chenh'
  >,
  today: string,
  teamName: (id: string | null) => string,
): { txt: string; tone?: string } {
  if (r.status === 'da_huy') return { txt: 'Đã huỷ', tone: 'mut' }
  if (r.reverses_doc_no) return { txt: `Đảo ${r.reverses_doc_no}`, tone: 'mut' }
  if (r.status === 'da_giao') {
    const n = soNgay(r.entry_date, today)
    return {
      txt: `Chờ ${teamName(r.to_team_id)} nhận${n > 1 ? ` · trễ ${n} ngày` : ''}`,
      tone: n > 1 ? 'stop' : 'warn',
    }
  }
  if (r.reversed_by_no) return { txt: `Đã đảo bởi ${r.reversed_by_no}`, tone: 'mut' }
  if (r.chenh_dong > 0) {
    const am = r.chenh.some(([, q]) => q < 0)
    const t = r.chenh.map(([u, q]) => `${fmt(Math.abs(q))} ${u}`).join(' · ')
    return { txt: `Nhận ${am ? 'thiếu' : 'dư'} ${t}`, tone: am ? 'stop' : 'warn' }
  }
  return { txt: 'Đã nhận' }
}
