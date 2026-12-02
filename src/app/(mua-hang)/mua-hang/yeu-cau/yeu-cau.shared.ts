import {
  MEETING_LEVEL,
  type MeetingOwner,
  type MeetingRiskLevel,
} from '@/lib/supply-meeting'

/** Một đơn mua trên lệnh — vừa đủ cho dòng bung ra dưới lệnh. */
export type YcDon = {
  id: string
  code: string
  supplier: string
  status: string
  expected_at: string | null
  late: boolean
  /** Đơn MUA CHUNG của lệnh khác, có mua hộ lệnh này (0125). */
  shared: boolean
  assignee: string | null
  /** Số dòng đã về đủ / tổng số dòng — đếm theo DÒNG, không cộng số lượng. */
  lines_done: number
  lines_total: number
}

export type YeuCauRow = {
  id: string
  code: string
  customer_name: string
  order_codes: string[]
  ship_date: string | null
  materials_due_at: string | null
  products: number
  posTotal: number
  posUnsent: number
  posOpen: number
  posLate: number
  level: MeetingRiskLevel
  reason: string
  owner: MeetingOwner
  action: string
  /** Lệnh có đơn của người đang xem (lib/supply-scope). */
  mine: boolean
  /** Người phụ trách các đơn trên lệnh — "người đảm nhận". */
  buyers: string[]
  pos: YcDon[]
}

/** Tab trên màn: tất cả · Cung ứng đang giữ · năm mức rủi ro. */
export type YcTab = 'all' | 'toi' | MeetingRiskLevel

/** Lớp màu chữ theo tone của mức rủi ro (chữ, không hộp nền — nền đặc là thứ bấm được). */
const LOP_TONE: Record<string, string> = {
  stop: 'st-x',
  warn: 'st-w',
  muted: 'st-n',
  primary: 'st-p',
  done: 'st-d',
}
export const lopMuc = (level: MeetingRiskLevel) =>
  LOP_TONE[MEETING_LEVEL[level].tone] ?? ''

export const ngay = (iso: string | null) =>
  iso ? iso.slice(0, 10).split('-').reverse().join('/') : ''

/** Số ngày từ hôm nay tới `iso` (âm = đã qua). */
export function conLai(iso: string | null, today: string): number | null {
  if (!iso) return null
  const d = (s: string) => Date.parse(s.slice(0, 10) + 'T00:00:00Z')
  return Math.round((d(iso) - d(today)) / 86_400_000)
}

/** Mốc vật tư của lệnh; chưa đặt thì lấy ngày giao khách. */
export const mocCuaLenh = (r: Pick<YeuCauRow, 'materials_due_at' | 'ship_date'>) =>
  r.materials_due_at ?? r.ship_date
