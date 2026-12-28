import type { HangDem } from './dem-gop-dot'
import { boDu } from './gd-chi-tiet-ma'
import type { SlLanGhi } from './gd-san-luong'

/**
 * SẢN LƯỢNG THEO NGÀY của Giám đốc (`/exec/san-luong/theo-ngay`) — luật tính. Một ngày
 * hoặc một khoảng ngày: từng lệnh, từng mã, từng cụm / chi tiết làm được bao nhiêu ở mỗi
 * công đoạn, và ra được bao nhiêu SẢN PHẨM. Thuần, có test.
 */
const r2 = (n: number) => Math.round(n * 100) / 100

export type TnGhi = { don_vi: string; qty: number }

/** Một công đoạn: sản phẩm đủ thêm (null = không tính được) và số đã ghi theo đơn vị. */
export type TnO = { sp: number | null; ghi: TnGhi[] }

export type TnCum = { ten: string; o: Record<string, TnO> }
export type TnMa = {
  khoa: string
  ma: string
  ten: string
  sl: number
  don_vi: string
  o: Record<string, TnO>
  cum: TnCum[]
}
export type TnLenh = { id: string; code: string; o: Record<string, TnO>; ma: TnMa[] }

const NGAY = /^\d{4}-\d{2}-\d{2}$/
const hopLe = (v: string | undefined, today: string): string | null => {
  if (!v || !NGAY.test(v) || v > today) return null
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null
}

/** Khoảng ngày trên địa chỉ; thiếu một đầu thì là một ngày, ngược đầu thì đảo lại. */
export function docKhoang(
  tu: string | undefined,
  den: string | undefined,
  today: string,
): { tu: string; den: string } | null {
  const a = hopLe(tu, today) ?? hopLe(den, today)
  if (!a) return null
  const b = hopLe(den, today) ?? a
  return a <= b ? { tu: a, den: b } : { tu: b, den: a }
}

/**
 * Số sản phẩm ĐỦ THÊM ở một công đoạn: đủ mọi cụm / chi tiết tới hết kỳ, trừ đi số đã đủ
 * trước kỳ. Hàn 500 chân mà thiếu giằng thì vẫn là 0; hôm sau hàn giằng thì hôm sau mới ra
 * sản phẩm. Âm khi sổ bị điều chỉnh giảm. null = mã không đi qua công đoạn.
 */
export function spThem(
  truoc: readonly HangDem[],
  sau: readonly HangDem[],
  stage: string,
  sl: number,
): number | null {
  const b = boDu(sau, stage, sl)
  if (!b) return null
  return r2(b.bo - (boDu(truoc, stage, sl)?.bo ?? 0))
}

const ghiCua = (ds: readonly SlLanGhi[]): TnGhi[] => {
  const m = new Map<string, number>()
  for (const x of ds) m.set(x.don_vi, r2((m.get(x.don_vi) ?? 0) + x.qty))
  return [...m].map(([don_vi, qty]) => ({ don_vi, qty }))
}

const nhom = <T>(ds: readonly T[], k: (x: T) => string) => {
  const m = new Map<string, T[]>()
  for (const x of ds) {
    const a = m.get(k(x))
    if (a) a.push(x)
    else m.set(k(x), [x])
  }
  return [...m]
}

const oTheoCd = (ds: readonly SlLanGhi[], sp: (cd: string) => number | null) =>
  Object.fromEntries(
    nhom(ds, (x) => x.cd).map(([cd, xs]): [string, TnO] => [
      cd,
      { sp: sp(cd), ghi: ghiCua(xs) },
    ]),
  )

/** Cộng nhiều ô; sản phẩm null thì bỏ qua, tất cả null thì vẫn là null. */
export function congO(ds: readonly { o: Record<string, TnO> }[]): Record<string, TnO> {
  const out: Record<string, TnO> = {}
  for (const d of ds)
    for (const [cd, o] of Object.entries(d.o)) {
      const c = (out[cd] ??= { sp: null, ghi: [] })
      if (o.sp != null) c.sp = r2((c.sp ?? 0) + o.sp)
      for (const g of o.ghi) {
        const x = c.ghi.find((y) => y.don_vi === g.don_vi)
        if (x) x.qty = r2(x.qty + g.qty)
        else c.ghi.push({ ...g })
      }
    }
  return out
}

/** `ds` là các lần ghi đã lọc trong kỳ; `tt` và `sp` cho biết hồ sơ và sản phẩm của mã. */
export function dungTheoNgay(
  ds: readonly SlLanGhi[],
  tt: (lsxId: string, ma: string) => { ten: string; sl: number; don_vi: string },
  sp: (lsxId: string, ma: string, cd: string) => number | null,
): TnLenh[] {
  return nhom(ds, (x) => x.lsx.id)
    .map(([id, cua]): TnLenh => {
      const ma = nhom(cua, (x) => x.ma).map(([m, ms]): TnMa => ({
        khoa: `${id}|${m}`,
        ma: m,
        ...tt(id, m),
        o: oTheoCd(ms, (cd) => sp(id, m, cd)),
        cum: nhom(ms, (x) => x.cum)
          .map(([ten, cs]) => ({ ten, o: oTheoCd(cs, () => null) }))
          .sort((a, b) => a.ten.localeCompare(b.ten, 'vi')),
      }))
      ma.sort((a, b) => a.ma.localeCompare(b.ma, 'vi'))
      return { id, code: cua[0].lsx.code, o: congO(ma), ma }
    })
    .sort((a, b) => a.code.localeCompare(b.code, 'vi'))
}
