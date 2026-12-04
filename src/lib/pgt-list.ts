/**
 * DANH SÁCH PHIẾU GIAO TỔ (B3, bản vẽ C3CFrTWYecbksn1AP3WNSV mục A, 02/12/2026).
 * Thuần — server tóm tắt dòng phiếu, client lọc tab bằng CÙNG các hàm này (số
 * trên tab = số hàng bày ra).
 */
import { choNhan } from './pgt-tabs'

export type PgtBriefLine = {
  qty: number
  received_qty: number | null
  cluster: string | null
  name: string
  unit: string
  product_code: string
}

/** Tổng theo ĐƠN VỊ — chi tiết và cụm không cộng dọc (luật B6). */
export type TheoDv = [unit: string, qty: number][]

export type PgtTomTat = {
  n: number
  giao: TheoDv
  /** null = chưa nhận (không phải "nhận 0"). */
  nhan: TheoDv | null
  /** Số dòng nhận ≠ giao, và chênh cộng theo đơn vị (âm = thiếu). */
  chenh_dong: number
  chenh: TheoDv
  /** "2722875 · Cụm chân, Cụm mê ngồi" — tối đa 2 mã SP, 3 cụm. */
  noi_dung: string
}

const r2 = (x: number) => Math.round(x * 1000) / 1000

function congTheoDv(m: Map<string, number>, unit: string, q: number) {
  m.set(unit, r2((m.get(unit) ?? 0) + q))
}

export function tomTatPhieu(lines: PgtBriefLine[], daNhan: boolean): PgtTomTat {
  const giao = new Map<string, number>()
  const nhan = new Map<string, number>()
  const chenh = new Map<string, number>()
  let chenhDong = 0
  const sp: string[] = []
  const cum: string[] = []
  for (const l of lines) {
    congTheoDv(giao, l.unit, l.qty)
    if (daNhan) {
      const r = l.received_qty ?? l.qty
      congTheoDv(nhan, l.unit, r)
      if (Math.abs(r - l.qty) > 0.0005) {
        chenhDong++
        congTheoDv(chenh, l.unit, r - l.qty)
      }
    }
    if (l.product_code && !sp.includes(l.product_code)) sp.push(l.product_code)
    const c = l.cluster ?? l.name
    if (c && !cum.includes(c)) cum.push(c)
  }
  const spTxt = sp.slice(0, 2).join(', ') + (sp.length > 2 ? ` +${sp.length - 2} SP` : '')
  const cumTxt =
    cum.slice(0, 3).join(', ') + (cum.length > 3 ? ` +${cum.length - 3}` : '')
  return {
    n: lines.length,
    giao: [...giao],
    nhan: daNhan ? [...nhan] : null,
    chenh_dong: chenhDong,
    chenh: [...chenh].filter(([, q]) => q !== 0),
    noi_dung: [spTxt, cumTxt].filter(Boolean).join(' · '),
  }
}

export type PgtListDoc = {
  status: 'da_giao' | 'da_nhan' | 'da_huy'
  reverses_doc_id: string | null
  from_team_id: string | null
  to_team_id: string | null
  chenh_dong: number
  /** Ngày giao (ISO) — cho tab Nhận trễ. */
  entry_date?: string
}

/** Số ngày từ ngày giao tới hôm nay (ISO yyyy-mm-dd). */
export function soNgay(tu: string, den: string): number {
  return Math.round(
    (Date.parse(`${den}T00:00:00Z`) - Date.parse(`${tu}T00:00:00Z`)) / 86_400_000,
  )
}

/** Q2 (bản vẽ KjjNMh9p…, 03/12/2026): chờ nhận QUÁ 1 ngày là nhận trễ. */
export const NHAN_TRE_NGAY = 1

export const DS_TABS = [
  'cho_nhan',
  'nhan_tre',
  'da_giao',
  'da_nhan',
  'co_chenh',
  'dao_huy',
  'tat_ca',
] as const
export type DsTab = (typeof DS_TABS)[number]

/** Chiều của tổ đang xem: cả hai / chỉ phiếu tổ NHẬN / chỉ phiếu tổ GIAO. */
export type Chieu = 'ca' | 'nhan' | 'giao'

/** Phiếu có dính tới tổ đang xem theo chiều đã chọn. Không chọn tổ = mọi phiếu. */
export function dinhToi(d: PgtListDoc, teamId: string | null, chieu: Chieu): boolean {
  if (!teamId) return true
  const giao = d.from_team_id === teamId
  const nhan = d.to_team_id === teamId
  return chieu === 'giao' ? giao : chieu === 'nhan' ? nhan : giao || nhan
}

export function trongTab(
  d: PgtListDoc,
  tab: DsTab,
  teamId: string | null,
  chieu: Chieu,
  today?: string,
): boolean {
  if (!dinhToi(d, teamId, chieu)) return false
  const dao = d.reverses_doc_id != null
  switch (tab) {
    case 'cho_nhan':
      // Có tổ: đúng vị từ badge sidebar. Không chọn tổ: mọi phiếu đang chờ nhận.
      return teamId ? choNhan(d, teamId) : d.status === 'da_giao' && !dao
    case 'nhan_tre':
      return (
        trongTab(d, 'cho_nhan', teamId, chieu) &&
        !!d.entry_date &&
        !!today &&
        soNgay(d.entry_date, today) > NHAN_TRE_NGAY
      )
    case 'da_giao':
      return (
        d.status === 'da_giao' && !dao && (teamId ? d.from_team_id === teamId : false)
      )
    case 'da_nhan':
      return d.status === 'da_nhan' && !dao
    case 'co_chenh':
      return d.status === 'da_nhan' && !dao && d.chenh_dong > 0
    case 'dao_huy':
      return d.status === 'da_huy' || dao
    case 'tat_ca':
      return true
  }
}
