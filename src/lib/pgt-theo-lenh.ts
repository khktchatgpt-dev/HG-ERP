import { NHAN_TRE_NGAY, soNgay, type TheoDv } from './pgt-list'

/**
 * TAB "THEO LỆNH" của Giao nhận (B3, bản vẽ KjjNMh9pwVjAxHbD72gsPP màn 3, duyệt
 * Q1–Q6 03/12/2026): quản lý nhìn chỗ kẹt — một hàng một lệnh đang chạy, một
 * cột một công đoạn GIAO. Ô gom ba thứ đã có sẵn ở hai tab kia, KHÔNG tính lại:
 * tồn chưa giao (hàng Chờ giao), phiếu chờ nhận / nhận trễ, phiếu có chênh
 * (danh sách phiếu, cùng vị từ `trongTab`). Thuần, có test.
 */

/** Tồn chưa giao nằm QUÁ ngần này ngày (kể từ lần giao / ghi sổ cuối) thì tô vàng (Q2). */
export const TON_LAU_NGAY = 2

export type TheoLenhTon = {
  lsx_id: string
  stage: string
  ton: TheoDv
  ghi_cuoi: string | null
  giao_cuoi: string | null
}

export type TheoLenhPhieu = {
  lsx_id: string
  from_stage: string
  status: 'da_giao' | 'da_nhan' | 'da_huy'
  reverses_doc_id: string | null
  chenh_dong: number
  entry_date: string
}

export type TheoLenhLsx = {
  id: string
  code: string
  customer_name: string
  ship_date: string | null
  closed: boolean
}

export type TheoLenhO = {
  /** null = không còn gì chưa giao ở công đoạn này. */
  ton: TheoDv | null
  /** Tồn nằm quá `TON_LAU_NGAY` ngày. */
  lau: boolean
  /** Phiếu đi từ công đoạn này còn chờ tổ nhận. */
  cho: number
  /** Trong số đó, chờ quá `NHAN_TRE_NGAY` ngày. */
  tre: number
  /** Phiếu đã nhận lệch số giao (trong kỳ đang xem). */
  chenh: number
  /** Đã có phiếu đi qua mà không còn tồn / chờ / chênh — "✓". */
  xong: boolean
}

export type TheoLenhHang = {
  lsx: TheoLenhLsx
  o: Record<string, TheoLenhO>
  /** Ô cần động vào (tồn lâu, nhận trễ, chênh) — xếp lệnh kẹt lên đầu. */
  ket: number
}

const rong = (): TheoLenhO => ({
  ton: null,
  lau: false,
  cho: 0,
  tre: 0,
  chenh: 0,
  xong: false,
})

export function theoLenh(
  lsx: TheoLenhLsx[],
  ton: TheoLenhTon[],
  phieu: TheoLenhPhieu[],
  stages: string[],
  today: string,
): { cols: string[]; rows: TheoLenhHang[] } {
  const dangChay = new Map(lsx.filter((l) => !l.closed).map((l) => [l.id, l]))
  const by = new Map<string, Map<string, TheoLenhO>>()
  const o = (lsxId: string, stage: string) => {
    let m = by.get(lsxId)
    if (!m) by.set(lsxId, (m = new Map()))
    let c = m.get(stage)
    if (!c) m.set(stage, (c = rong()))
    return c
  }
  const diQua = new Set<string>()

  for (const t of ton) {
    if (!dangChay.has(t.lsx_id)) continue
    const c = o(t.lsx_id, t.stage)
    c.ton = t.ton
    const moc = t.giao_cuoi ?? t.ghi_cuoi
    c.lau = moc != null && soNgay(moc, today) > TON_LAU_NGAY
  }
  for (const p of phieu) {
    if (!dangChay.has(p.lsx_id) || p.status === 'da_huy' || p.reverses_doc_id) continue
    const c = o(p.lsx_id, p.from_stage)
    diQua.add(`${p.lsx_id}|${p.from_stage}`)
    if (p.status === 'da_giao') {
      c.cho++
      if (soNgay(p.entry_date, today) > NHAN_TRE_NGAY) c.tre++
    } else if (p.chenh_dong > 0) c.chenh++
  }

  const dung = new Set<string>()
  const rows: TheoLenhHang[] = []
  for (const [lsxId, m] of by) {
    let ket = 0
    for (const [stage, c] of m) {
      c.xong = !c.ton && c.cho === 0 && c.chenh === 0 && diQua.has(`${lsxId}|${stage}`)
      if (c.lau) ket++
      if (c.tre) ket++
      if (c.chenh) ket++
      dung.add(stage)
    }
    rows.push({ lsx: dangChay.get(lsxId)!, o: Object.fromEntries(m), ket })
  }
  const k = (s: string | null) => s ?? '9999-99-99'
  rows.sort(
    (a, b) =>
      b.ket - a.ket ||
      k(a.lsx.ship_date).localeCompare(k(b.lsx.ship_date)) ||
      a.lsx.code.localeCompare(b.lsx.code),
  )
  return { cols: stages.filter((s) => dung.has(s)), rows }
}
