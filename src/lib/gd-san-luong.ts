import { shiftIso } from './local-date'

/**
 * SẢN LƯỢNG HẰNG NGÀY của Giám đốc (`/exec/san-luong`, bản vẽ duyệt
 * 28/12/2026, màn 4) — luật tính. Một tuần thứ hai tới chủ nhật, mỗi nơi làm một dòng;
 * trong đó là từng mã, từng cụm. Không bao giờ cộng cụm với chi tiết. Thuần, có test.
 */
/**
 * Công đoạn có đội khoán làm (sổ theo đội của Thống kê, 28/12/2026). Khi chưa có phiếu gia
 * công, hàng của đội nằm lẫn trong sổ tổ ở đúng hai công đoạn này nên màn phải nói ra.
 */
export const CD_DOI_KHOAN: readonly string[] = ['han', 'nguoi']

export type SlNguon = 'to' | 'gc'

/** Một lần ghi (sổ tổ) hoặc một lần nhận về (phiếu gia công). */
export type SlLanGhi = {
  ngay: string
  cd: string
  nguon: SlNguon
  noi: string
  don_vi: string
  lsx: { id: string; code: string }
  ma: string
  cum: string
  qty: number
  loi: number
}

/** Bảy ô theo thứ; null = không có dòng ghi nào ngày đó (khác số 0). */
export type SlTuan = (number | null)[]

export type SlCum = { ten: string; ngay: SlTuan; tong: number }
export type SlMa = {
  khoa: string
  lsx: { id: string; code: string }
  ma: string
  ngay: SlTuan
  tong: number
  cum: SlCum[]
}
export type SlNoi = {
  khoa: string
  noi: string
  nguon: SlNguon
  don_vi: string
  ngay: SlTuan
  tong: number
  truoc: number
  /** Từng ngày của tuần trước, cùng thứ với `ngay`. */
  truoc_ngay: SlTuan
  loi: number
  ma: SlMa[]
}

const r2 = (n: number) => Math.round(n * 100) / 100

/** Thứ hai của tuần chứa ngày này. */
export function thuHai(iso: string): string {
  const thu = new Date(`${iso}T00:00:00Z`).getUTCDay()
  return shiftIso(iso, -((thu + 6) % 7))
}

/** `?tuan=` hợp lệ → thứ hai của tuần đó, không vượt tuần này; sai → null. */
export function docTuan(v: string | undefined, today: string): string | null {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null
  const d = new Date(`${v}T00:00:00Z`)
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) return null
  const t = thuHai(v)
  return t > thuHai(today) ? null : t
}

/** Mở trang lần đầu: tuần này nếu đã có sổ, không thì tuần gần nhất có sổ. */
export const tuanMoDau = (ghiCuoi: string | null, today: string) =>
  thuHai(ghiCuoi && ghiCuoi < today ? ghiCuoi : today)

export const ngayTrongTuan = (t2: string) =>
  Array.from({ length: 7 }, (_, i) => shiftIso(t2, i))

const tuanRong = (): SlTuan => Array<number | null>(7).fill(null)

export function congTuan(ds: readonly { ngay: SlTuan }[]): SlTuan {
  return tuanRong().map((_, i) =>
    ds.reduce<number | null>(
      (a, x) => (x.ngay[i] == null ? a : r2((a ?? 0) + x.ngay[i])),
      null,
    ),
  )
}

const nhomTheo = <T>(ds: readonly T[], k: (x: T) => string) => {
  const m = new Map<string, T[]>()
  for (const x of ds) m.set(k(x), [...(m.get(k(x)) ?? []), x])
  return m
}

/** `ds` gồm cả tuần trước (để so); dòng ngoài hai tuần bị bỏ. */
export function dungBang(ds: readonly SlLanGhi[], t2: string, cd: string): SlNoi[] {
  const cotCua = (t: string) => new Map(ngayTrongTuan(t).map((n, i) => [n, i]))
  const cot = cotCua(t2)
  const truoc = shiftIso(t2, -7)
  const cotTruoc = cotCua(truoc)
  const tuan = (xs: readonly SlLanGhi[], theo = cot) => {
    const o = tuanRong()
    for (const x of xs) {
      const i = theo.get(x.ngay)
      if (i != null) o[i] = r2((o[i] ?? 0) + x.qty)
    }
    return { ngay: o, tong: r2(o.reduce<number>((a, x) => a + (x ?? 0), 0)) }
  }
  const lon = (a: { tong: number }, b: { tong: number }) => b.tong - a.tong
  const cua = ds.filter((x) => x.cd === cd && x.ngay >= truoc && x.ngay < shiftIso(t2, 7))
  return [...nhomTheo(cua, (x) => `${x.nguon}|${x.noi}|${x.don_vi}`)]
    .map(([khoa, xs]): SlNoi => {
      const nay = xs.filter((x) => cot.has(x.ngay))
      const ma = [...nhomTheo(nay, (x) => `${x.lsx.id}|${x.ma}`)].map(
        ([k, ms]): SlMa => ({
          khoa: `${khoa}|${k}`,
          lsx: ms[0].lsx,
          ma: ms[0].ma,
          ...tuan(ms),
          cum: [...nhomTheo(ms, (x) => x.cum)]
            .map(([ten, cs]) => ({ ten, ...tuan(cs) }))
            .sort(lon),
        }),
      )
      return {
        khoa,
        noi: xs[0].noi,
        nguon: xs[0].nguon,
        don_vi: xs[0].don_vi,
        ...tuan(nay),
        truoc: tuan(xs, cotTruoc).tong,
        truoc_ngay: tuan(xs, cotTruoc).ngay,
        loi: r2(nay.reduce((a, x) => a + x.loi, 0)),
        ma: ma.sort(lon),
      }
    })
    .sort((a, b) => lon(a, b) || b.truoc - a.truoc || a.noi.localeCompare(b.noi))
}

/** Tổng theo đơn vị, tuần này và tuần trước. */
export function tongDonVi(ds: readonly SlNoi[]) {
  return [...nhomTheo(ds, (x) => x.don_vi)].map(([don_vi, xs]) => ({
    don_vi,
    tong: r2(xs.reduce((a, x) => a + x.tong, 0)),
    truoc: r2(xs.reduce((a, x) => a + x.truoc, 0)),
  }))
}
