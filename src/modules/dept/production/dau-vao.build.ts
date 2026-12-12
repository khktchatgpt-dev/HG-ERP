import { calcComponent } from '@/lib/component-needs'
import { resolveCountingPlan } from '@/lib/default-assembly'
import type { DauVaoConVao, DauVaoNhomVao } from '@/lib/dau-vao-ghep'
import { finishRouteOverride, isFinishRow, lineUnit } from '@/lib/finish-stages'
import { khoaCum } from '@/lib/khoa-cum'
import { quyCachChiTiet } from '@/lib/quy-cach-chi-tiet'
import type { Counting } from '@/lib/stage-config'
import { componentRoute, isPurchasedGroup } from '@/lib/stage-route'
import { receivedOrFallback, totalKey, type TransferTotal } from '@/lib/wip-numbers'
import type { ComponentRow } from './components.repo'
import type { LsxLine } from './lsx-lines.repo'

/**
 * Đầu vào của `gopDauVao` (lib/dau-vao-ghep) cho MỘT lệnh — bản vẽ
 * FWUQk21p4iJwJeBP8oSP4v, duyệt Q1–Q6 11/12/2026. Cùng nguồn số với Ghi sản
 * lượng (`cumHead` / `finishAvail` của worklist.service) và Hồ sơ lệnh:
 *   - Cụm THẬT ở công đoạn đầu của nó (thường là Hàn): con = chi tiết cùng cụm,
 *     trừ nhóm mua sẵn (`isPurchasedGroup`) — đúng tập con `headReceived` dùng.
 *   - Bộ ở đầu chặng thành phẩm (Q5): con = cụm + chi tiết rời không thuộc cụm
 *     nào, như `finishAvail`. Chi tiết bị gộp vào cụm mặc nhiên (BOM phẳng)
 *     chưa bày — chúng không có số nhận riêng ở chặng này.
 * "Đã nhận" = `receivedOrFallback` (phiếu + số dư đầu từ ngày áp dụng).
 * "Đã ghi" của cha = đạt + PHẾ chính thức (Q1, Dynamics: phế cũng trừ).
 */
export function dungDauVao(v: {
  lsx_id: string
  components: ComponentRow[]
  lines: LsxLine[]
  planned: Map<string, string[]>
  counting: Counting
  totals: Map<string, TransferTotal>
  /** Dòng sổ CHÍNH THỨC (đã lọc trạng thái). */
  entries: {
    component_id: string
    stage: string
    qty: number
    defect_qty?: number | null
  }[]
  theoPhieu: boolean
}): DauVaoNhomVao[] {
  const done = new Map<string, number>()
  const ghi = new Map<string, number>()
  for (const e of v.entries) {
    const k = `${e.stage}|${e.component_id}`
    done.set(k, (done.get(k) ?? 0) + Number(e.qty))
    ghi.set(k, (ghi.get(k) ?? 0) + Number(e.qty) + Number(e.defect_qty ?? 0))
  }
  const doneAt = (stage: string, id: string) => done.get(`${stage}|${id}`) ?? 0
  const ghiAt = (stage: string, id: string) => ghi.get(`${stage}|${id}`) ?? 0
  const finish0 = v.counting.finish[0] ?? null
  const out: DauVaoNhomVao[] = []

  for (const line of v.lines) {
    const lineComps = v.components.filter((c) => c.production_order_line_id === line.id)
    if (!lineComps.length) continue
    const plan = resolveCountingPlan(lineComps, v.planned.get(line.id), v.counting)
    const routeOf = (c: ComponentRow) =>
      finishRouteOverride(c, v.counting.finish) ??
      plan.own_route.get(c.id) ??
      componentRoute(v.planned.get(line.id), c)
    const tong = (c: ComponentRow) =>
      calcComponent(
        { qty_per_unit: c.qty_per_unit, dm_kg: c.dm_kg, pcs_per_bar: c.pcs_per_bar },
        line.qty,
      ).total_needed
    const conVao = (x: ComponentRow, stage: string): DauVaoConVao => {
      const last = routeOf(x).at(-1)
      return {
        key: `${x.kind}|${khoaCum(x.name)}|${quyCachChiTiet(x) ?? ''}`,
        name: x.name,
        spec: quyCachChiTiet(x),
        unit: x.unit ?? (x.kind === 'assembly' ? 'cụm' : 'cái'),
        received: receivedOrFallback(
          v.totals.get(totalKey(x.id, stage)),
          last ? doneAt(last, x.id) : null,
          v.theoPhieu,
        ),
        total: tong(x),
      }
    }
    const base = { lsx_id: v.lsx_id, product_code: line.product_code }

    // ── Cụm thật ở công đoạn ghép ──
    for (const a of lineComps) {
      if (a.kind !== 'assembly' || !a.cluster || isFinishRow(a, v.counting.finish))
        continue
      const stage = routeOf(a)[0]
      if (!stage) continue
      const cons = lineComps
        .filter(
          (x) =>
            x.kind === 'part' &&
            khoaCum(x.cluster) === khoaCum(a.cluster) &&
            !isPurchasedGroup(x.group_code),
        )
        .map((x) => conVao(x, stage))
      if (!cons.length) continue
      out.push({
        ...base,
        stage,
        key: `cum|${khoaCum(a.cluster)}`,
        ten: a.cluster,
        unit: a.unit ?? 'cụm',
        can: tong(a),
        ghi: ghiAt(stage, a.id),
        cons,
      })
    }

    // ── Bộ ở đầu chặng thành phẩm (Q5) ──
    if (finish0) {
      const bo = lineComps.find((c) => isFinishRow(c, v.counting.finish))
      const cumThat = new Set(
        lineComps
          .filter((c) => c.kind === 'assembly' && c.cluster)
          .map((c) => khoaCum(c.cluster)),
      )
      const cons = lineComps
        .filter(
          (c) =>
            c !== bo &&
            !isFinishRow(c, v.counting.finish) &&
            !plan.own_route.has(c.id) &&
            (c.kind === 'assembly' || !(c.cluster && cumThat.has(khoaCum(c.cluster)))),
        )
        .map((c) => conVao(c, finish0))
      if (cons.length)
        out.push({
          ...base,
          stage: finish0,
          key: 'bo',
          ten: 'Thành phẩm',
          unit: lineUnit(line.unit),
          can: Number(line.qty) || 0,
          ghi: bo ? ghiAt(finish0, bo.id) : 0,
          cons,
        })
    }
  }
  return out
}
