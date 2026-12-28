import type { HangDem } from './dem-gop-dot'
import { thuHai, type SlLanGhi } from './gd-san-luong'
import { shiftIso } from './local-date'

/**
 * BÁO CÁO TỔNG HỢP SẢN XUẤT của Giám đốc (`/exec/bao-cao-san-xuat`) — luật tính. Một
 * tháng hoặc một tuần, mọi lệnh: ra được bao nhiêu bộ, còn thiếu bao nhiêu, hàng ghi dư,
 * chỗ sổ lệch giữa hai công đoạn, hàng lỗi. Thuần, có test.
 */
const r2 = (n: number) => Math.round(n * 100) / 100

export type BcKieu = 'thang' | 'tuan'
export type BcKhoang = { tu: string; den: string }
/** `sau` null = kỳ sau chưa tới. */
export type BcKy = BcKhoang & { kieu: BcKieu; truoc: BcKhoang; sau: string | null }

const dauThang = (iso: string) => `${iso.slice(0, 7)}-01`
const thangSau = (iso: string) => dauThang(shiftIso(dauThang(iso), 31))

const khoangCua = (kieu: BcKieu, ngay: string): BcKhoang => {
  if (kieu === 'tuan') {
    const t2 = thuHai(ngay)
    return { tu: t2, den: shiftIso(t2, 6) }
  }
  return { tu: dauThang(ngay), den: shiftIso(thangSau(ngay), -1) }
}

/** Kỳ chứa `ngay`; ngày sai hoặc chưa tới thì lấy `macDinh`. */
export function docKy(
  kieu: string | undefined,
  ngay: string | undefined,
  macDinh: string,
  today: string,
): BcKy {
  const k: BcKieu = kieu === 'tuan' ? 'tuan' : 'thang'
  const d =
    ngay && /^\d{4}-\d{2}-\d{2}$/.test(ngay) ? new Date(`${ngay}T00:00:00Z`) : null
  const dung =
    d &&
    !Number.isNaN(d.getTime()) &&
    d.toISOString().slice(0, 10) === ngay &&
    ngay <= today
  const nay = khoangCua(k, dung ? ngay : macDinh)
  const sau = shiftIso(nay.den, 1)
  return {
    kieu: k,
    ...nay,
    truoc: khoangCua(k, shiftIso(nay.tu, -1)),
    sau: sau > today ? null : sau,
  }
}

type Cot = { code: string; label: string }
export type BcCho = { lsx: { id: string; code: string }; ma: string }

/** Một cụm / chi tiết ghi vượt số cần ở một công đoạn. */
export type BcDu = BcCho & {
  khoa: string
  ten: string
  don_vi: string
  cd: string
  can: number
  lam: number
  du: number
}

/** Công đoạn sau ghi nhiều hơn công đoạn liền trước của cùng một cụm / chi tiết. */
export type BcLech = BcCho & {
  khoa: string
  ten: string
  don_vi: string
  truoc: string
  so_truoc: number
  sau: string
  so_sau: number
  lech: number
}

const tenHang = (h: HangDem) =>
  h.level === 'part' && h.cum ? `${h.ten} (${h.cum})` : h.ten

export function soatHang(
  cho: BcCho,
  hang: readonly HangDem[],
  cot: readonly Cot[],
): { du: BcDu[]; lech: BcLech[] } {
  const du: BcDu[] = []
  const lech: BcLech[] = []
  for (const h of hang) {
    const qua = cot.filter((c) => (h.cd[c.code]?.needed ?? 0) > 0)
    const chung = { ...cho, ten: tenHang(h), don_vi: h.unit }
    qua.forEach((c, i) => {
      const o = h.cd[c.code]
      const khoa = `${cho.lsx.id}|${cho.ma}|${h.khoa}|${c.code}`
      if (o.done > o.needed)
        du.push({ ...chung, khoa, cd: c.label, can: o.needed, lam: o.done, du: r2(o.done - o.needed) }) // prettier-ignore
      if (i === 0) return
      const t = h.cd[qua[i - 1].code]
      if (o.done > t.done)
        lech.push({ ...chung, khoa, truoc: qua[i - 1].label, so_truoc: t.done, sau: c.label, so_sau: o.done, lech: r2(o.done - t.done) }) // prettier-ignore
    })
  }
  return { du, lech }
}

/** Số của một kỳ: tổng và số ngày có ghi. */
export type BcSo = { qty: number; ngay: number }
export type BcCongDoan = {
  khoa: string
  cd: string
  don_vi: string
  nay: BcSo
  truoc: BcSo
  lenh: { id: string; code: string; nay: BcSo; truoc: BcSo }[]
}

const trong = (k: BcKhoang) => (x: SlLanGhi) => x.ngay >= k.tu && x.ngay <= k.den
const soCua = (ds: readonly SlLanGhi[]): BcSo => ({
  qty: r2(ds.reduce((a, x) => a + x.qty, 0)),
  ngay: new Set(ds.filter((x) => x.qty > 0).map((x) => x.ngay)).size,
})

/** Bình quân một ngày CÓ GHI sổ; hai kỳ dài ngắn khác nhau vẫn so được. */
export const binhQuan = (s: BcSo) => (s.ngay ? Math.round(s.qty / s.ngay) : null)

/** Sản lượng từng công đoạn, tách đơn vị, kèm phần của từng lệnh. */
export function gomCongDoan(
  ds: readonly SlLanGhi[],
  ky: Pick<BcKy, 'tu' | 'den' | 'truoc'>,
  cot: readonly Cot[],
): BcCongDoan[] {
  return cot.flatMap((c) => {
    const cua = ds.filter((x) => x.cd === c.code)
    return [...new Set(cua.map((x) => x.don_vi))]
      .map((don_vi): BcCongDoan => {
        const xs = cua.filter((x) => x.don_vi === don_vi)
        const hai = (ys: SlLanGhi[]) => ({
          nay: soCua(ys.filter(trong(ky))),
          truoc: soCua(ys.filter(trong(ky.truoc))),
        })
        const lenh = [...new Map(xs.map((x) => [x.lsx.id, x.lsx.code]))]
          .map(([id, code]) => ({ id, code, ...hai(xs.filter((x) => x.lsx.id === id)) }))
          .sort((a, b) => b.nay.qty - a.nay.qty || b.truoc.qty - a.truoc.qty)
        return { khoa: `${c.code}|${don_vi}`, cd: c.label, don_vi, ...hai(xs), lenh }
      })
      .filter((x) => x.nay.qty !== 0 || x.truoc.qty !== 0)
  })
}

/** Ô của bảng theo lệnh: bộ ra thêm trong kỳ và bộ còn thiếu; null = không tính được. */
export type BcO = { ky: number | null; con: number | null }

export function congBo(ds: readonly Record<string, BcO>[]): Record<string, BcO> {
  const cong = (a: number | null, b: number | null) => (b == null ? a : r2((a ?? 0) + b))
  const out: Record<string, BcO> = {}
  for (const d of ds)
    for (const [cd, o] of Object.entries(d)) {
      const c = out[cd] ?? { ky: null, con: null }
      out[cd] = { ky: cong(c.ky, o.ky), con: cong(c.con, o.con) }
    }
  return out
}
