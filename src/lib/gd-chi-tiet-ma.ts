import type { HangDem } from './dem-gop-dot'

/**
 * CHI TIẾT MỘT MÃ trong một lệnh (`/exec/production/[id]/[ma]`, bản vẽ duyệt 28/12/2026,
 * màn 3) — luật tính. Từ các hàng cụm / chi tiết đã gộp đợt (`demHang`) suy ra: đủ bao
 * nhiêu BỘ qua từng công đoạn, cụm nào kìm lại, hàng nào còn thiếu hay ghi dư. Thuần, có test.
 */
export type CotCd = { code: string; label: string }

export type CtmHang = {
  khoa: string
  ten: string
  loai: HangDem['level']
  don_vi: string
  quy_cach: string | null
  moi_bo: number
  can: number
  cd: Record<string, { needed: number; done: number }>
  /** Công đoạn đầu tiên còn thiếu; null = đủ mọi công đoạn đang bày. */
  thieu: string | null
  soat: string[]
}

/** Một cụm kèm các chi tiết của nó; `cum` null = nhóm chi tiết không có dòng cụm riêng. */
export type CtmNhom = { ten: string; cum: CtmHang | null; ct: CtmHang[] }

const r2 = (n: number) => Math.round(n * 100) / 100
const fmt = (n: number) => n.toLocaleString('vi-VN')

export type BoDu = { bo: number; it_nhat: string | null }

/**
 * Số BỘ đủ mọi cụm / chi tiết ở một công đoạn, trên `sl` bộ cần. Không cộng dồn: 500 chân
 * mà 0 giằng thì vẫn là 0 bộ. `it_nhat` = thứ đang kìm; null = đã đủ cả lệnh.
 * null = mã không đi qua công đoạn này.
 */
export function boDu(hang: readonly HangDem[], stage: string, sl: number): BoDu | null {
  let hut = 0
  let it_nhat: string | null = null
  let qua = false
  for (const h of hang) {
    const o = h.cd[stage]
    if (!o || o.needed <= 0 || h.bo <= 0) continue
    qua = true
    // Chi tiết chỉ có ở vài đợt thì mỗi bộ tính trên số bộ của các đợt đó.
    const thieu = Math.ceil(r2((o.needed - o.done) / (o.needed / h.bo)))
    if (thieu > hut) {
      hut = thieu
      it_nhat = h.ten
    }
  }
  return qua ? { bo: Math.max(sl - hut, 0), it_nhat } : null
}

export function dungHang(
  h: HangDem,
  cot: readonly CotCd[],
  quy_cach: string | null = null,
): CtmHang {
  const qua = cot.filter((c) => (h.cd[c.code]?.needed ?? 0) > 0)
  const can = qua.length ? h.cd[qua[0].code].needed : 0
  const hut = qua.find((c) => h.cd[c.code].done < h.cd[c.code].needed)
  const soat: string[] = []
  qua.forEach((c, i) => {
    const o = h.cd[c.code]
    if (o.done > o.needed) soat.push(`${c.label} dư ${fmt(r2(o.done - o.needed))}`)
    const hon = i > 0 ? r2(o.done - h.cd[qua[i - 1].code].done) : 0
    if (hon > 0) soat.push(`${c.label} hơn ${qua[i - 1].label} ${fmt(hon)}`)
  })
  return {
    khoa: h.khoa,
    ten: h.ten,
    loai: h.level,
    don_vi: h.unit,
    quy_cach,
    moi_bo: h.bo > 0 ? r2(can / h.bo) : 0,
    can,
    cd: Object.fromEntries(qua.map((c) => [c.code, h.cd[c.code]])),
    thieu: hut
      ? `${hut.label} thiếu ${fmt(r2(h.cd[hut.code].needed - h.cd[hut.code].done))}`
      : null,
    soat,
  }
}

/** Xếp cụm rồi tới chi tiết của cụm đó, giữ thứ tự bảng chi tiết. */
export function chiaCum(
  hang: readonly HangDem[],
  cot: readonly CotCd[],
  quyCach: (h: HangDem) => string | null = () => null,
): CtmNhom[] {
  const bay = hang.filter((h) => cot.some((c) => (h.cd[c.code]?.needed ?? 0) > 0))
  const nhom: CtmNhom[] = bay
    .filter((h) => h.level !== 'part')
    .map((h) => ({ ten: h.ten, cum: dungHang(h, cot, quyCach(h)), ct: [] }))
  for (const h of bay) {
    if (h.level !== 'part') continue
    const ten = h.cum ?? 'Chi tiết chưa gắn cụm'
    let n = nhom.find((x) => x.ten === ten)
    if (!n) nhom.push((n = { ten, cum: null, ct: [] }))
    n.ct.push(dungHang(h, cot, quyCach(h)))
  }
  return nhom
}

/** Một dòng sổ của mã. */
export type CtmLanGhi = {
  id: string
  ngay: string
  cd: string
  /** Khoá của chính cụm / chi tiết được ghi. */
  khoa: string
  /** Khoá hàng mà số này được đếm vào ở công đoạn đó (khác `khoa` khi cụm là cụm suy ra). */
  o: string
  ten: string
  don_vi: string
  qty: number
  loi: number
  sua: number
  to: string | null
  /** Số phiếu; null = số từ phiếu gia công. */
  phieu: string | null
  /** Ngày nhập vào ERP khi nhập sau ngày làm từ `NGAY_NHAP_BU` ngày. */
  nhap_bu: string | null
}

export const NGAY_NHAP_BU = 2

export const locLanGhi = (ds: readonly CtmLanGhi[], khoa: string, cd: string) =>
  ds.filter((x) => (!khoa || x.khoa === khoa || x.o === khoa) && (!cd || x.cd === cd))

/** Tổng theo đơn vị — không cộng cụm với chi tiết. */
export function tongLanGhi(ds: readonly CtmLanGhi[]): { don_vi: string; qty: number }[] {
  const m = new Map<string, number>()
  for (const x of ds) m.set(x.don_vi, r2((m.get(x.don_vi) ?? 0) + x.qty))
  return [...m].map(([don_vi, qty]) => ({ don_vi, qty }))
}
