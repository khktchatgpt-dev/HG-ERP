/**
 * SỐ DƯ ĐẦU giao nhận — GĐ1·1 của đặc tả ERP-MFG-WIP-TRF-01 (Q1 duyệt 10/12/2026).
 *
 * Từ NGÀY ÁP DỤNG (`settings.pgt_ngay_ap_dung`), tồn bán thành phẩm tính từ
 * phiếu giao nhận: chưa có phiếu là hàng chưa sang tổ sau. Trước ngày đó xưởng
 * không lập phiếu (đo 10/12: 0 phiếu) mà hàng vẫn chạy — phần đó được ghi nhận
 * bằng MỘT phiếu số dư đầu tự sinh cho mỗi lệnh: cái gì tổ SAU đã ghi sổ trước
 * ngày áp dụng thì coi như đã giao + đã nhận.
 *
 * Phiếu số dư đầu KHÔNG lưu DB: nó là hàm của sổ trước ngày áp dụng, tính lại
 * mỗi lần, đi vào `transferTotals` như một phiếu đã nhận. Sửa một dòng sổ cũ
 * (trang phiếu ghi sổ) thì số dư đầu đi theo — không có hai nguồn số.
 *
 * Ba loại cạnh, đúng ba cách hàng đi trong xưởng (đo 10/12 trên 17 lệnh):
 *   1. Trong lộ trình của chính dòng (cụm Hàn → Nguội → Sơn): số giao đầu kỳ =
 *      số dòng đó đã ghi ở công đoạn KẾ.
 *   2. Chi tiết → cụm (Phôi → Hàn; cụm thật cùng tên, hoặc cụm khung mặc nhiên
 *      đã vật chất hoá): cụm đã ghi n ở công đoạn đầu của nó → chi tiết đã đi
 *      n × tổng cần chi tiết / tổng cần cụm (cùng tỉ lệ `headReceived`).
 *   3. Cụm → bộ thành phẩm (Sơn → Lắp ráp): bộ đã ghi n ở bước đầu chặng thành
 *      phẩm → cụm đã đi n × số cụm / SP.
 * Mỗi cạnh có TRẦN là số đạt ở công đoạn giao (mọi ngày): sổ sau đi trước sổ
 * trước thì không bịa ra hàng giao vượt số làm ra.
 *
 * Thuần, không chạm DB — có test.
 */
import { resolveCountingPlan, type CountingComponent } from './default-assembly'
import { finishRouteOverride, isFinishRow } from './finish-stages'
import { componentRoute } from './stage-route'
import { calcComponent } from './component-needs'
import { khoaCum } from './khoa-cum'
import type { Counting } from './stage-config'
import type { TransferDocLike, TransferLineLike } from './wip-numbers'

export type SoDuComp = CountingComponent & {
  production_order_line_id: string
  cluster: string | null
  qty_per_unit: number
  dm_kg: number | null
  pcs_per_bar: number | null
  first_stage?: string | null
}

export type SoDuVao<C extends SoDuComp> = {
  lines: { id: string; qty: number }[]
  components: C[]
  /** Lộ trình kế hoạch theo dòng SP (jobs theo seq). */
  planned: Map<string, string[]>
  counting: Counting
  /** Đạt + phế + sửa lại ghi TRƯỚC ngày áp dụng, khoá `component|stage`. */
  usedBefore: Map<string, number>
  /** Đạt chính thức mọi ngày, khoá `component|stage` — trần của cạnh. */
  doneAll: Map<string, number>
}

export type CanhSoDu = {
  component_id: string
  from_stage: string
  to_stage: string
  qty: number
}

const r2 = (n: number) => Math.round(n * 100) / 100
const k = (id: string, stage: string) => `${id}|${stage}`

/** Cạnh số dư đầu của MỘT lệnh. */
export function canhSoDuDau<C extends SoDuComp>(v: SoDuVao<C>): CanhSoDu[] {
  const { counting } = v
  const used = (id: string, stage: string | undefined) =>
    stage ? (v.usedBefore.get(k(id, stage)) ?? 0) : 0
  const out: CanhSoDu[] = []
  const push = (c: C, from: string, to: string, qty: number) => {
    const cap = v.doneAll.get(k(c.id, from)) ?? 0
    const q = r2(Math.min(qty, cap))
    if (q > 0) out.push({ component_id: c.id, from_stage: from, to_stage: to, qty: q })
  }
  for (const line of v.lines) {
    const comps = v.components.filter((c) => c.production_order_line_id === line.id)
    if (!comps.length) continue
    const plan = resolveCountingPlan(comps, v.planned.get(line.id), counting)
    const routeOf = (c: C) =>
      finishRouteOverride(c, counting.finish) ??
      plan.own_route.get(c.id) ??
      componentRoute(v.planned.get(line.id), c)
    const total = (c: C) =>
      calcComponent(
        { qty_per_unit: c.qty_per_unit, dm_kg: c.dm_kg, pcs_per_bar: c.pcs_per_bar },
        line.qty,
      ).total_needed
    const finish = comps.find((c) => isFinishRow(c, counting.finish))
    const cums = comps.filter(
      (c) => c.kind === 'assembly' && !isFinishRow(c, counting.finish),
    )

    for (const c of comps) {
      const route = routeOf(c)
      if (!route.length) continue
      // 1 · Trong lộ trình của chính dòng.
      for (let i = 0; i < route.length - 1; i++)
        push(c, route[i], route[i + 1], used(c.id, route[i + 1]))
      const last = route[route.length - 1]
      if (c.kind === 'part') {
        // 2 · Chi tiết → cụm: cụm thật cùng tên; chi tiết không tên cụm thì cụm
        // khung mặc nhiên đã vật chất hoá (cluster null). Cụm ảo chưa có sổ → 0.
        const head = cums.find((h) => khoaCum(h.cluster) === khoaCum(c.cluster))
        if (!head) continue
        const hStage = routeOf(head)[0] ?? counting.join
        const hTotal = total(head)
        if (!hStage || hStage === last || hTotal <= 0) continue
        push(c, last, hStage, (used(head.id, hStage) * total(c)) / hTotal)
      } else if (!isFinishRow(c, counting.finish) && finish) {
        // 3 · Cụm → bộ thành phẩm.
        const fStage = routeOf(finish)[0]
        if (!fStage || fStage === last) continue
        push(c, last, fStage, used(finish.id, fStage) * (Number(c.qty_per_unit) || 1))
      }
    }
  }
  return out
}

/** Cạnh → "phiếu đã nhận" ảo cho `transferTotals` (một phiếu mỗi cặp công đoạn). */
export function phieuSoDuDau(
  lsxId: string,
  canh: CanhSoDu[],
): { docs: TransferDocLike[]; lines: TransferLineLike[] } {
  const docs = new Map<string, TransferDocLike>()
  const lines: TransferLineLike[] = []
  for (const x of canh) {
    const id = `so-du:${lsxId}:${x.from_stage}>${x.to_stage}`
    if (!docs.has(id))
      docs.set(id, {
        id,
        from_stage: x.from_stage,
        to_stage: x.to_stage,
        status: 'da_nhan',
        reverses_doc_id: null,
      })
    lines.push({
      doc_id: id,
      component_id: x.component_id,
      qty: x.qty,
      received_qty: x.qty,
    })
  }
  return { docs: [...docs.values()], lines }
}

/** Sổ → hai bảng cộng dồn mà `canhSoDuDau` cần. `cutoff` = ngày áp dụng (ISO). */
export function soTruocNgay(
  entries: {
    component_id: string
    stage: string
    qty: number
    defect_qty?: number | null
    rework_qty?: number | null
    entry_date: string
  }[],
  cutoff: string,
): { usedBefore: Map<string, number>; doneAll: Map<string, number> } {
  const usedBefore = new Map<string, number>()
  const doneAll = new Map<string, number>()
  for (const e of entries) {
    const key = k(e.component_id, e.stage)
    doneAll.set(key, (doneAll.get(key) ?? 0) + Number(e.qty))
    if (e.entry_date < cutoff)
      usedBefore.set(
        key,
        (usedBefore.get(key) ?? 0) +
          Number(e.qty) +
          Number(e.defect_qty ?? 0) +
          Number(e.rework_qty ?? 0),
      )
  }
  return { usedBefore, doneAll }
}

/** Ngày áp dụng hợp lệ (YYYY-MM-DD) hay null = chưa bật, tồn còn suy từ sổ như cũ. */
export function ngayApDungHopLe(v: unknown): string | null {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null
}
