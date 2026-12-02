import type { LsxSupplyDetail } from '@/modules/dept/supply/lsx-supply.service'

export type LenhSanPham = LsxSupplyDetail['products'][number]
export type LenhDon = LsxSupplyDetail['pos'][number]
export type LenhXem = 'don' | 'vat-tu' | 'can-doi' | 'thay-doi'

export const ngay = (iso: string | null) =>
  iso ? iso.slice(0, 10).split('-').reverse().join('/') : ''

export const conLai = (iso: string | null, today: string): number | null => {
  if (!iso) return null
  const t = (s: string) => Date.parse(s.slice(0, 10) + 'T00:00:00Z')
  return Math.round((t(iso) - t(today)) / 86_400_000)
}

/** Số luôn hiện, kể cả 0. */
export const sl = (v: number) => v.toLocaleString('vi-VN')

/**
 * TỔNG SỐ LƯỢNG THEO ĐVT — cộng riêng từng đơn vị, KHÔNG quy đổi. Lệnh khai theo
 * Bộ mà in "350 cái" là con số sai nghĩa; nhiều ĐVT thì bày cạnh nhau.
 */
export function tongTheoDvt(products: readonly LenhSanPham[]): string {
  const theo = new Map<string, number>()
  for (const p of products) {
    const dv = p.unit?.trim() ?? ''
    theo.set(dv, (theo.get(dv) ?? 0) + p.qty)
  }
  return [...theo].map(([dv, tong]) => `${sl(tong)}${dv ? ` ${dv}` : ''}`).join(' · ')
}

/** Tiền của các đơn còn hiệu lực, cộng RIÊNG từng loại tiền. */
export function tienTheoLoai(pos: readonly LenhDon[]): string {
  const tien: Record<string, number> = {}
  for (const p of pos) {
    if (p.status === 'cancelled') continue
    tien[p.currency] = (tien[p.currency] ?? 0) + (p.amount ?? 0)
  }
  return Object.entries(tien)
    .filter(([, v]) => v > 0)
    .map(
      ([c, v]) =>
        `${v.toLocaleString('vi-VN', { maximumFractionDigits: c === 'VND' ? 0 : 2 })} ${c === 'VND' ? '₫' : c}`,
    )
    .join(' · ')
}

/** Lớp màu chữ theo tone của đơn. */
export const lopDon = (p: Pick<LenhDon, 'status' | 'late'>) =>
  p.status === 'received'
    ? 'st-d'
    : p.status === 'cancelled'
      ? 'st-n'
      : p.late
        ? 'st-x'
        : ''
