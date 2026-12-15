/**
 * CÂY CỤM + "SỔ SẼ BÀY" cho màn Bảng chi tiết của lệnh (bản vẽ 15/12/2026
 * https://claude.ai/artifact/WScZrpDSyD99QucxpyXKWb, duyệt Q1–Q6). Thuần, có test.
 *
 * Lệnh 01 GIGA (15/12): thống kê đã vỏ cụm mà sang Ghi sản lượng · Hàn vẫn thấy chi
 * tiết lẻ — màn định hình không nói trước sổ sẽ bày gì. Hai việc ở đây:
 *
 *  1. `dungCay` — xếp các dòng của MỘT mã thành cây: cụm → chi tiết trong cụm, khung
 *     rời, ngoài khung (hàng mua), thành phẩm. SL / cụm là số SUY (SL/SP ÷ số cụm/SP),
 *     cùng phép chia lúc Lưu ghi `qty_per_assembly` (useDinhHinh.soMoiCum).
 *  2. `soSeBay` — từng công đoạn sổ Ghi sản lượng sẽ bày mấy chi tiết / cụm / bộ. ĐẾM
 *     BẰNG ĐÚNG LUẬT của worklist.service.loadEntrySheet (lộ trình hiệu lực =
 *     finishRouteOverride ?? own_route của cụm mặc nhiên ?? componentRoute; + cụm mặc
 *     nhiên; + dòng thành phẩm chưa vật chất hoá; đếm theo khoá gom kind·cụm·tên). Đổi
 *     luật bên đó mà không đổi ở đây là hai nguồn số — lỗi.
 */

import {
  DEFAULT_ASSEMBLY_NAME,
  resolveCountingPlan,
  type CountingComponent,
} from './default-assembly'
import { FINISH_ROW_NAME, finishRouteOverride, isFinishRow } from './finish-stages'
import { khoaCum } from './khoa-cum'
import { DEFAULT_COUNTING, type Counting } from './stage-config'
import { componentRoute, isPurchasedGroup } from './stage-route'

/** Một dòng bảng chi tiết — đủ trường để dựng cây và đếm sổ. */
export type DongCay = {
  key: string
  kind: 'part' | 'assembly'
  cluster: string | null
  name: string
  group_code: string | null
  /** Chi tiết: số chi tiết / SP. Dòng CỤM: số cụm / SP. */
  qty_per_unit: number | null
  first_stage?: string | null
  final_stage?: string | null
  stages?: readonly string[] | null
}

export type NutCum<T extends DongCay> = {
  /** Dòng CỤM. */
  cum: T
  /** Tên hiển thị (cụm hoặc tên dòng). */
  ten: string
  khoa: string
  chiTiet: { dong: T; /** SL / cụm — suy; null khi thiếu số. */ slCum: number | null }[]
}

export type CayMa<T extends DongCay> = {
  cum: NutCum<T>[]
  /** Chi tiết khung không thuộc cụm nào — đi riêng hết lộ trình nhóm. */
  roi: T[]
  /** Chi tiết gõ tên cụm mà mã chưa có dòng CỤM đó (giữ để màn chỉ ra, không mất). */
  moCoi: T[]
  /** Hàng mua (ngũ kim, bao bì, tấm…) chưa khai lộ trình riêng — không ghi sổ. */
  ngoai: T[]
  /** Dòng thành phẩm đã vật chất hoá (bắt đầu ở lắp ráp). */
  thanhPham: T[]
  /** Dòng CỤM trùng tên với một dòng CỤM đứng trước — Lưu nhập vào dòng đầu; vẫn bày. */
  cumTrung: T[]
}

/** Hàng mua không qua công đoạn — cùng vị từ "ngoài khung" của lưới hiện tại. */
export const laNgoaiKhung = (r: Pick<DongCay, 'kind' | 'group_code' | 'stages'>) =>
  r.kind === 'part' &&
  isPurchasedGroup(r.group_code) &&
  !(r.stages && r.stages.length > 0)

const tenCum = (r: DongCay) => (r.cluster || r.name).replace(/\s+/g, ' ').trim()

/** SL / cụm = SL/SP ÷ số cụm/SP, làm tròn 4 lẻ (như lúc Lưu). */
export function slTrenCum(slSp: number | null, soCumSp: number | null): number | null {
  if (slSp == null || !soCumSp || soCumSp <= 0) return null
  return Math.round((slSp / soCumSp) * 10000) / 10000
}

/**
 * Xếp các dòng của MỘT mã (một dòng lệnh, hoặc đại diện khi gom đợt) thành cây. Thứ tự
 * cụm và chi tiết giữ theo thứ tự dòng đưa vào.
 */
export function dungCay<T extends DongCay>(
  rows: readonly T[],
  counting: Counting = DEFAULT_COUNTING,
): CayMa<T> {
  const cum: NutCum<T>[] = []
  const theoKhoa = new Map<string, NutCum<T>>()
  const thanhPham: T[] = []
  const cumTrung: T[] = []
  for (const r of rows) {
    if (r.kind !== 'assembly') continue
    if (isFinishRow(r, counting.finish)) {
      thanhPham.push(r)
      continue
    }
    const k = khoaCum(tenCum(r))
    if (theoKhoa.has(k)) {
      cumTrung.push(r) // trùng tên: dòng sau nhập vào dòng đầu khi Lưu
      continue
    }
    const n: NutCum<T> = { cum: r, ten: tenCum(r), khoa: k, chiTiet: [] }
    cum.push(n)
    theoKhoa.set(k, n)
  }
  const roi: T[] = []
  const moCoi: T[] = []
  const ngoai: T[] = []
  for (const r of rows) {
    if (r.kind !== 'part') continue
    if (laNgoaiKhung(r)) {
      ngoai.push(r)
      continue
    }
    const k = khoaCum(r.cluster)
    if (!k) {
      roi.push(r)
      continue
    }
    const n = theoKhoa.get(k)
    if (!n) {
      moCoi.push(r)
      continue
    }
    n.chiTiet.push({ dong: r, slCum: slTrenCum(r.qty_per_unit, n.cum.qty_per_unit) })
  }
  return { cum, roi, moCoi, ngoai, thanhPham, cumTrung }
}

export type DemCongDoan = {
  stage: string
  /** Dòng chi tiết sổ bày ở công đoạn này. */
  chiTiet: number
  /** Dòng cụm (cụm thật + cụm mặc nhiên). */
  cum: number
  /** Dòng thành phẩm (đếm bộ). */
  bo: number
  /** Tên cụm bày ở công đoạn (cụm mặc nhiên mang tên của nó). */
  tenCum: string[]
  /**
   * Chi tiết hiện LẺ cạnh dòng cụm: công đoạn từ mốc ghép trở đi có cả cụm lẫn chi tiết
   * — đúng cảnh lệnh 01 GIGA. Cảnh báo, không chặn (Q5).
   */
  le: number
}

/** Một đoạn liền các công đoạn bày giống hệt nhau ("Hàn · Nguội · Sơn 2 cụm"). */
export type DoanSo = Omit<DemCongDoan, 'stage'> & { stages: string[] }

/**
 * Sổ Ghi sản lượng sẽ bày gì ở từng công đoạn, cho MỘT mã. `thuTu` = mã công đoạn theo
 * thứ tự danh mục (công đoạn không có trong `thuTu` xếp sau, theo lần gặp đầu).
 * `plannedRoute` = kế hoạch tổ của dòng lệnh — chỉ ảnh hưởng dòng chưa có nhóm vật tư
 * (resolveComponentRoute), như bên Ghi sản lượng.
 */
export function soSeBay(
  rows: readonly DongCay[],
  opts: {
    counting?: Counting
    thuTu?: readonly string[]
    plannedRoute?: string[] | null
  } = {},
): DemCongDoan[] {
  const counting = opts.counting ?? DEFAULT_COUNTING
  if (rows.length === 0) return []
  const comps: (CountingComponent & { name: string })[] = rows.map((r) => ({
    id: r.key,
    kind: r.kind,
    group_code: r.group_code,
    final_stage: r.final_stage ?? null,
    first_stage: r.first_stage ?? null,
    stages: r.stages ?? null,
    name: r.name,
  }))
  const plan = resolveCountingPlan(comps, opts.plannedRoute, counting)
  type Dem = { chiTiet: Set<string>; cum: Map<string, string>; bo: Set<string> }
  const theoCd = new Map<string, Dem>()
  const lanGap: string[] = []
  const lay = (s: string) => {
    let d = theoCd.get(s)
    if (!d) {
      theoCd.set(s, (d = { chiTiet: new Set(), cum: new Map(), bo: new Set() }))
      lanGap.push(s)
    }
    return d
  }
  for (const r of rows) {
    const c = comps.find((x) => x.id === r.key)!
    const route =
      finishRouteOverride(c, counting.finish) ??
      plan.own_route.get(c.id) ??
      componentRoute(opts.plannedRoute, c)
    // Khoá gom như khoaGom (bỏ lệnh + mã — gọi cho một mã): kind · cụm · tên.
    const khoa = [r.kind, r.cluster ?? '', r.name].join('|')
    for (const s of route) {
      const d = lay(s)
      if (isFinishRow(c, counting.finish)) d.bo.add(khoa)
      else if (r.kind === 'assembly') d.cum.set(khoa, tenCum(r))
      else d.chiTiet.add(khoa)
    }
  }
  for (const s of plan.virtual_stages)
    lay(s).cum.set(`assembly||${DEFAULT_ASSEMBLY_NAME}`, DEFAULT_ASSEMBLY_NAME)
  if (!rows.some((r) => isFinishRow(r, counting.finish)))
    for (const s of counting.finish) lay(s).bo.add(`assembly||${FINISH_ROW_NAME}`)

  const thuTu = [...(opts.thuTu ?? []), ...lanGap.filter((s) => !opts.thuTu?.includes(s))]
  const mocGhep = counting.join ? thuTu.indexOf(counting.join) : -1
  return thuTu
    .filter((s) => theoCd.has(s))
    .map((s) => {
      const d = theoCd.get(s)!
      const sauGhep = mocGhep >= 0 && thuTu.indexOf(s) >= mocGhep
      return {
        stage: s,
        chiTiet: d.chiTiet.size,
        cum: d.cum.size,
        bo: d.bo.size,
        tenCum: [...d.cum.values()],
        le: sauGhep && d.cum.size > 0 ? d.chiTiet.size : 0,
      }
    })
}

/** Gộp các công đoạn liền nhau bày giống hệt nhau thành một đoạn (cho dải trên màn). */
export function gopDoan(ds: readonly DemCongDoan[]): DoanSo[] {
  const out: DoanSo[] = []
  for (const d of ds) {
    const truoc = out.at(-1)
    if (
      truoc &&
      truoc.chiTiet === d.chiTiet &&
      truoc.cum === d.cum &&
      truoc.bo === d.bo &&
      truoc.le === d.le &&
      truoc.tenCum.join('\n') === d.tenCum.join('\n')
    ) {
      truoc.stages.push(d.stage)
      continue
    }
    const { stage, ...rest } = d
    out.push({ ...rest, tenCum: [...rest.tenCum], stages: [stage] })
  }
  return out
}
