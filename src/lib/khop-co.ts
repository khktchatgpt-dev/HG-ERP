import { expandAbbrevs, nod } from '@/lib/material-key'
import { sameUnit } from '@/lib/po-paste'
import { chuanCo } from '@/lib/search-text'

/**
 * SO TÊN + CỠ của dòng trên tờ với mã trong danh mục (30/12/2026).
 *
 * Tờ ghi "Bulon xi trắng" | "6x20x13", danh mục ghi "Bulon 6×20×13, xi trắng": cỡ nằm
 * lúc ở tên lúc ở cột quy cách, dấu nhân viết ba kiểu. Gộp tên + quy cách của mỗi bên
 * rồi tách ra cụm cỡ / số rời / chữ, so từng thứ. Kết quả chỉ để ĐỀ CỬ: người soạn
 * vẫn soát, nên luật nghiêng về phía "không chọn" khi có hai mã cùng hợp.
 */
export type CoTen = {
  /** Cụm kích thước: "650x100" → [650, 100]. */
  cum: string[][]
  /** Số đứng rời: "dày 5mm" → 5. */
  so: string[]
  /** Chữ và ký hiệu lẫn số: "bulon", "3l", "d12", "h6229b". */
  chu: string[]
}

const SO = '\\d+(?:\\.\\d+)?'
const nhan10 = (s: string) => String(Math.round(Number(s) * 1000) / 100)
/** Chữ không phân biệt được món hàng. */
const BO = new Set(['mau', 'loai', 'quy', 'cach', 'size', 'kt', 'mm', 'ly', 'li'])

export function tachCo(...phan: (string | null | undefined)[]): CoTen {
  let s = expandAbbrevs(nod(phan.filter(Boolean).join(' | ')))
    .replace(/(\d),(?=\d)/g, '$1.')
    .replace(/(\d)\s*(?:mm|ly|li)\b/g, '$1 ')
    .replace(/(\d)\s*lop\b/g, '$1l ')
    .replace(/\b(?:day|dai|rong|kho|cao)\s*(?=\d)/g, ' ')
    .replace(/\bbu\s?long?\b/g, 'bulon')
    .replace(/\bvis\b/g, 'vit')
  s = chuanCo(s)
    .replace(/\bm(?=\d+x\d)/g, '')
    // cm về mm để "5cm" và "50mm" là một.
    .replace(new RegExp(`${SO}(?:x${SO})*(?=\\s*cm\\b)`, 'g'), (m) =>
      m.split('x').map(nhan10).join('x'),
    ) // prettier-ignore
    .replace(/(\d)\s*cm\b/g, '$1 ')
  const cum: string[][] = []
  s = s.replace(new RegExp(`(?<![a-z0-9.])${SO}(?:x${SO})+(?![a-z0-9])`, 'g'), (m) => {
    cum.push(m.split('x').map((x) => String(Number(x))))
    return ' '
  })
  const so: string[] = []
  const chu: string[] = []
  for (const t of s.split(/[^a-z0-9.]+/)) {
    const w = t.replace(/^\.+|\.+$/g, '')
    if (!w || BO.has(w)) continue
    if (/^\d+(\.\d+)?$/.test(w)) so.push(String(Number(w)))
    else chu.push(...w.split('.').filter(Boolean))
  }
  return { cum, so: [...new Set(so)], chu: [...new Set(chu)] }
}

/**
 * Tờ có đủ dấu hiệu để tự đề cử không: có cụm cỡ, có ký hiệu từ ba chữ số trở lên
 * ("H6229B"), hoặc ký hiệu kèm số ("PL06-495"). Chỉ có chữ thì không — "Nệm Halli" trúng
 * đúng một mã cũng chưa nói được là món nào.
 */
export function duDauHieu(t: CoTen): boolean {
  const kyHieu = t.chu.filter((c) => /\d/.test(c))
  return (
    t.cum.length > 0 ||
    kyHieu.some((c) => (c.match(/\d/g) ?? []).length >= 3) ||
    (kyHieu.length > 0 && t.so.length > 0)
  )
}

/** Mọi cỡ ghi trên tờ đều có ở mã; cỡ của mã không được dư số mà tờ không nói tới. */
export function hopCo(to: CoTen, ma: CoTen): boolean {
  const moiSo = new Set([...ma.so, ...ma.cum.flat()])
  const soTo = new Set([...to.so, ...to.cum.flat()])
  return (
    to.so.every((n) => moiSo.has(n)) &&
    to.cum.every((c) =>
      ma.cum.some((k) => {
        const con = [...k]
        for (const n of c) {
          const i = con.indexOf(n)
          if (i < 0) return false
          con.splice(i, 1)
        }
        return con.every((n) => soTo.has(n))
      }),
    )
  )
}

type Hang = { name: string; spec?: string | null; unit?: string | null }

/** Mã hợp với dòng: đủ mọi chữ và mọi cỡ trên tờ. Mã sát nhất đứng trước. */
export function maDungCo<T extends Hang>(to: Hang, ds: T[]): T[] {
  const t = tachCo(to.name, to.spec)
  if (!duDauHieu(t)) return []
  const du = ds
    .map((m) => ({ m, k: tachCo(m.name, m.spec) }))
    .filter(({ k }) => t.chu.every((c) => k.chu.includes(c)) && hopCo(t, k))
    .map(({ m, k }) => ({
      m,
      khacDv: sameUnit(to.unit, m.unit) ? 0 : 1,
      du: k.chu.length - t.chu.length,
    }))
  return du.sort((a, b) => a.khacDv - b.khacDv || a.du - b.du).map((x) => x.m)
}

/** Mã duy nhất nên đề cử. Hai mã cùng hợp thì để người soạn chọn. */
export function deCu<T extends Hang>(to: Hang, dungCo: T[]): T | null {
  if (dungCo.length <= 1) return dungCo[0] ?? null
  const cungDv = dungCo.filter((m) => sameUnit(to.unit, m.unit))
  if (cungDv.length === 1) return cungDv[0]
  const t = tachCo(to.name, to.spec)
  const cungChu = cungDv.filter((m) => tachCo(m.name).chu.every((c) => t.chu.includes(c)))
  return cungChu.length === 1 ? cungChu[0] : null
}

/**
 * Các mẩu để lọc sơ ở DB trên `search_text`. Cỡ ghép bằng `%` vì danh mục viết cả
 * "6x20", "6×20" lẫn "6 x 20"; lọc sơ rộng, `maDungCo` mới là chỗ quyết.
 */
export function mauTimCo(name: string, spec?: string | null): string[] {
  const t = tachCo(name, spec)
  if (!duDauHieu(t)) return []
  const chu = t.chu.filter((c) => c.length >= 2 && !/^\d+[a-z]$/.test(c))
  const cum = t.cum
    .filter((c) => c.every((n) => !n.includes('.')))
    .map((c) => c.join('%'))
  return [...chu, ...cum].map((x) => `%${x}%`).slice(0, 8)
}

/** Quy cách trên tờ có trái với mã không (có cỡ mà mã ghi cỡ khác). */
export function traiCo(quyCachTo: string | null | undefined, ma: Hang): boolean {
  const t = tachCo(quyCachTo)
  if (t.cum.length === 0 && t.so.length === 0) return false
  return !hopCo(t, tachCo(ma.name, ma.spec))
}
