/**
 * LẬP PHIẾU GIAO v2 (bản vẽ CS3hYfLiUC4cRT3DyRWD7c, duyệt Q1–Q5 03/12/2026):
 * gom dòng nguồn thành SP → cụm → đợt, và RẢI số gõ ở dòng cụm xuống các đợt,
 * đợt sớm trước. Thuần — client dùng, có test.
 */

export type NhomRow = {
  component_id: string
  product_code: string
  product_name?: string | null
  cluster: string | null
  name: string
  kind: 'part' | 'assembly'
  unit: string | null
  dot: string | null
  dot_date: string | null
  spec?: string | null
  /** Chi tiết / 1 cụm (hoặc / 1 bộ với chi tiết rời) — gõ số cụm ở dòng cụm (`raiTheoCum`). */
  per_cum?: number | null
  need: number
  done: number
  shipped: number
  on_hand: number
}

/**
 * MỘT chi tiết trong cụm, cộng dồn mọi đợt (03/12/2026, chủ dự án: "đợt xuất
 * thì đâu có liên quan gì đến bảng chi tiết"). Dòng nguồn vẫn tách theo dòng
 * lệnh (mỗi đợt một component); người dùng chỉ thấy và gõ ở đây, số rải xuống.
 */
export type CtNhom<R extends NhomRow> = {
  key: string
  name: string
  spec: string | null
  rows: R[]
  unit: string | null
  need: number
  done: number
  shipped: number
  on_hand: number
}

export type CumNhom<R extends NhomRow> = {
  key: string
  sp: string
  cum: string
  rows: R[]
  /** Chi tiết trong cụm (đã gộp đợt), thứ tự xuất hiện. */
  cts: CtNhom<R>[]
  /** Mọi dòng là CÙNG một thứ (chính cụm, một đơn vị) → gõ tổng ở dòng cụm được. */
  motThu: boolean
  /**
   * Gõ SỐ CỤM ở dòng cụm được (mọi chi tiết có `per_cum`): 'cum' = cụm thật, 'bo' = nhóm
   * "Chi tiết rời" (đếm theo bộ SP); null = không (cụm là chính thứ giao, hoặc thiếu định mức).
   */
  theoCum: 'cum' | 'bo' | null
  /** Đơn vị chung; null = lẫn đơn vị (không cộng dọc). */
  unit: string | null
  need: number
  done: number
  shipped: number
  on_hand: number
}

export type SpNhom<R extends NhomRow> = {
  key: string
  sp: string
  cums: CumNhom<R>[]
  rows: R[]
  unit: string | null
  need: number
  done: number
  shipped: number
  on_hand: number
}

export const dvOf = (r: Pick<NhomRow, 'unit' | 'kind'>) =>
  r.unit ?? (r.kind === 'assembly' ? 'cụm' : 'cái')

/** Tên nhóm cụm của dòng: cụm của chi tiết, hoặc chính tên cụm; chi tiết rời không cụm. */
export const cumOf = (r: Pick<NhomRow, 'cluster' | 'kind' | 'name'>) =>
  r.cluster ?? (r.kind === 'assembly' ? r.name : 'Chi tiết rời')

/** Khoá chi tiết của dòng: SP · cụm · tên · quy cách · đơn vị — gộp mọi đợt. */
export const ctKeyOf = (r: NhomRow) =>
  `${r.product_code}|${cumOf(r)}|${r.name}|${r.spec ?? ''}|${dvOf(r)}`

/** Đợt sớm trước; đợt không ngày ("Còn lại", "Chưa rõ đợt") xếp cuối, giữ thứ tự gốc. */
function theoDot<R extends NhomRow>(rows: R[]): R[] {
  return rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => {
      const x = a.r.dot_date
      const y = b.r.dot_date
      if (x && y && x !== y) return x < y ? -1 : 1
      if (!x !== !y) return x ? -1 : 1
      return a.i - b.i
    })
    .map((x) => x.r)
}

const r3 = (x: number) => Math.round(x * 1000) / 1000

function tong<R extends NhomRow>(rows: R[]) {
  const dvs = new Set(rows.map(dvOf))
  const unit = dvs.size === 1 ? [...dvs][0] : null
  const s = (f: (r: R) => number) => (unit ? r3(rows.reduce((a, r) => a + f(r), 0)) : 0)
  return {
    unit,
    need: s((r) => r.need),
    done: s((r) => r.done),
    shipped: s((r) => r.shipped),
    on_hand: s((r) => r.on_hand),
  }
}

function theoCumOf(rows: NhomRow[]): 'cum' | 'bo' | null {
  if (!rows.length || !rows.every((r) => r.kind === 'part' && (r.per_cum ?? 0) > 0))
    return null
  return rows.every((r) => r.cluster)
    ? 'cum'
    : rows.every((r) => !r.cluster)
      ? 'bo'
      : null
}

/** Số chi tiết cần giao cho `n` cụm: n × per_cum, làm tròn LÊN khi đếm cái (không giao nửa chi tiết). */
const tongTheoCum = (r: NhomRow, n: number) => {
  const q = n * (r.per_cum ?? 0)
  return dvOf(r) === 'cái' ? Math.ceil(q - 1e-9) : r3(q)
}

/**
 * Gõ `n` cụm (bộ) ở dòng cụm → số giao của MỖI chi tiết = n × per_cum, rải xuống đợt
 * sớm trước bằng `raiSo` như gõ tay ở dòng chi tiết. n ≤ 0 → {}.
 */
export function raiTheoCum<R extends NhomRow>(
  c: CumNhom<R>,
  n: number,
): Record<string, number> {
  const out: Record<string, number> = {}
  if (!(n > 0) || !c.theoCum) return out
  for (const t of c.cts) Object.assign(out, raiSo(t.rows, tongTheoCum(t.rows[0], n)))
  return out
}

/** Số cụm đang giao suy ngược từ số đã gõ — chỉ khi MỌI chi tiết đúng bằng số `raiTheoCum` cho ra. */
export function soCumDangGiao<R extends NhomRow>(
  c: CumNhom<R>,
  giao: Record<string, string | number>,
): number | null {
  if (!c.theoCum || !c.cts.length) return null
  const tongCt = (t: CtNhom<R>) =>
    r3(t.rows.reduce((a, r) => a + (Number(giao[r.component_id]) || 0), 0))
  const t0 = c.cts[0]
  const n = Math.floor(tongCt(t0) / (t0.rows[0].per_cum ?? 1) + 1e-6)
  if (!(n > 0)) return null
  return c.cts.every((t) => Math.abs(tongCt(t) - tongTheoCum(t.rows[0], n)) < 1e-6)
    ? n
    : null
}

/** Gom theo SP (thứ tự xuất hiện) → cụm (thứ tự xuất hiện) → đợt (sớm trước). */
export function gomNhom<R extends NhomRow>(rows: R[]): SpNhom<R>[] {
  const sps = new Map<string, Map<string, R[]>>()
  for (const r of rows) {
    const m = sps.get(r.product_code) ?? new Map<string, R[]>()
    const c = cumOf(r)
    m.set(c, [...(m.get(c) ?? []), r])
    sps.set(r.product_code, m)
  }
  return [...sps].map(([sp, m]) => {
    const cums = [...m].map(([cum, rs]) => {
      const sorted = theoDot(rs)
      const t = tong(sorted)
      const ctm = new Map<string, R[]>()
      for (const r of sorted) ctm.set(ctKeyOf(r), [...(ctm.get(ctKeyOf(r)) ?? []), r])
      const cts = [...ctm].map(([key, cr]) => ({
        key,
        name: cr[0].name,
        spec: cr[0].spec ?? null,
        rows: cr,
        ...tong(cr),
      }))
      return {
        key: `${sp}|${cum}`,
        sp,
        cum,
        rows: sorted,
        cts,
        // Chi tiết TRÙNG TÊN cụm của nó (02 ROSCO "Giằng chân", 01 LAURA "PAT CHÂN" —
        // 16 dòng đo 12/12/2026) không phải chính cụm: trước đây lọt vào đây nên cụm
        // mất nút mở. Chính cụm = dòng 'assembly' (hoặc dòng không thuộc cụm nào).
        motThu:
          !!t.unit &&
          sorted.every((r) => r.name === cum && (r.kind === 'assembly' || !r.cluster)),
        theoCum: theoCumOf(sorted),
        ...t,
      }
    })
    const all = cums.flatMap((c) => c.rows)
    return { key: sp, sp, cums, rows: all, ...tong(all) }
  })
}

/**
 * Rải `total` xuống các dòng theo thứ tự (đợt sớm trước): mỗi dòng nhận tối đa
 * tồn của nó; dư thì dồn vào dòng CUỐI (vượt tồn — chỉ cảnh báo, hàng đi trước
 * sổ). Dòng nhận 0 không có mặt (= không tick). total ≤ 0 → {}.
 */
export function raiSo(
  rows: (Pick<NhomRow, 'component_id' | 'on_hand'> &
    Partial<Pick<NhomRow, 'need' | 'shipped'>>)[],
  total: number,
): Record<string, number> {
  const out: Record<string, number> = {}
  if (!(total > 0) || rows.length === 0) return out
  let con = total
  const lay = (r: (typeof rows)[number], tran: number) => {
    const q = r3(Math.min(Math.max(tran - (out[r.component_id] ?? 0), 0), con))
    if (q > 0) {
      out[r.component_id] = r3((out[r.component_id] ?? 0) + q)
      con = r3(con - q)
    }
  }
  // Lượt 1: tối đa TỒN. Lượt 2 (giao trước khi ghi sổ — 03/12/2026, thử trên
  // lệnh TEST tồn 0 thì cả số dồn đợt cuối): tối đa số CÒN CẦN giao của đợt.
  for (const r of rows) if (con > 0) lay(r, r.on_hand)
  for (const r of rows) if (con > 0 && r.need != null) lay(r, r.need - (r.shipped ?? 0))
  if (con > 0) {
    const last = rows[rows.length - 1].component_id
    out[last] = r3((out[last] ?? 0) + con)
  }
  return out
}

/**
 * Tick một NHÓM (cụm / SP): điền tồn cho dòng còn tồn; nhóm không dòng nào còn
 * tồn (giao trước khi ghi sổ) thì chọn mọi dòng với ô trống để gõ.
 */
export function chonNhom(
  rows: Pick<NhomRow, 'component_id' | 'on_hand'>[],
  giao: Record<string, string>,
): Record<string, string> {
  const x = { ...giao }
  const conTon = rows.filter((r) => r.on_hand > 0)
  for (const r of conTon.length ? conTon : rows) {
    if (!(r.component_id in x)) x[r.component_id] = r.on_hand > 0 ? String(r.on_hand) : ''
  }
  return x
}

export type TickNhom = 'het' | 'mot_phan' | 'khong'

export function tickNhom(
  rows: Pick<NhomRow, 'component_id'>[],
  giao: Record<string, string>,
): TickNhom {
  const n = rows.filter((r) => r.component_id in giao).length
  return n === 0 ? 'khong' : n === rows.length ? 'het' : 'mot_phan'
}
