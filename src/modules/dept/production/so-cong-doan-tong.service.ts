import { productionRepo } from './production.repo'
import { componentsRepo } from './components.repo'
import { lsxLinesRepo } from './lsx-lines.repo'
import { jobsRepo } from './jobs.repo'
import { entriesRepo } from './entries.repo'
import { countingOf } from '@/lib/stage-config'
import { khoiLuongOf, sortByUnit } from '@/lib/khoi-luong'
import { vnTodayIso } from '@/lib/local-date'
import type { TqLenh } from '@/lib/so-cong-doan-tong'

/**
 * SỔ CÔNG ĐOẠN · TẦNG TỔNG QUAN (bản vẽ 01/12/2026 GDwpPjrf…, artboard A).
 *
 * Mọi lệnh đang chạy / đã duyệt × mọi công đoạn: đã làm LŨY KẾ / cần theo đúng
 * đơn vị — `khoiLuongOf` (cùng hàm khối "Khối lượng theo công đoạn" của Hồ sơ
 * lệnh), nạp HÀNG LOẠT một lượt cho mọi lệnh (5 truy vấn, không N lần).
 */
export type SoCongDoanTongPayload = {
  today: string
  lenh: TqLenh[]
  /** Mã công đoạn theo thứ tự danh mục. */
  thu_tu: string[]
  nhan: Record<string, string>
  /** Ngày sổ chính thức gần nhất của mọi lệnh bày (null = chưa có). */
  ghi_gan_nhat: string | null
}

export const soCongDoanTongService = {
  async load(): Promise<SoCongDoanTongPayload> {
    const orders = await productionRepo.listActive()
    const ids = orders.map((o) => o.id)
    const [stagesCat, lines, comps, jobs, entries] = await Promise.all([
      productionRepo.listStages(),
      lsxLinesRepo.listLinesBulk(ids),
      componentsRepo.listByLsxBulk(ids),
      jobsRepo.listByLsxBulk(ids),
      entriesRepo.listByLsxBulk(ids),
    ])
    const counting = countingOf(stagesCat)
    const done = new Map<string, number>()
    let ghiGanNhat: string | null = null
    const ghiCuoi = new Map<string, string>()
    for (const e of entries) {
      const k = `${e.component_id}|${e.stage}`
      done.set(k, (done.get(k) ?? 0) + Number(e.qty))
      if (!(Number(e.qty) > 0)) continue
      if (!ghiGanNhat || e.entry_date > ghiGanNhat) ghiGanNhat = e.entry_date
      const c = ghiCuoi.get(e.production_order_id)
      if (!c || e.entry_date > c) ghiCuoi.set(e.production_order_id, e.entry_date)
    }
    const planned = new Map<string, string[]>()
    for (const j of [...jobs].sort((a, b) => a.seq - b.seq)) {
      const arr = planned.get(j.production_order_line_id) ?? []
      arr.push(j.stage)
      planned.set(j.production_order_line_id, arr)
    }

    const lenh: TqLenh[] = orders.map((o) => {
      const ls = lines.filter((l) => l.production_order_id === o.id)
      const kl = khoiLuongOf(
        ls.map((l) => ({
          id: l.id,
          product_id: l.product_id,
          product_code: l.product_code,
          product_name: l.name_vi ?? l.product_code,
          qty: l.qty,
          unit: l.unit,
          comps: comps.filter((c) => c.production_order_line_id === l.id),
        })),
        planned,
        stagesCat,
        done,
        [],
        counting,
      )
      return {
        id: o.id,
        code: o.code,
        customer: o.customer_name ?? null,
        status: o.status,
        n_ma: new Set(ls.map((l) => l.product_code)).size,
        unshaped: kl.unshaped,
        ghi_cuoi: ghiCuoi.get(o.id) ?? null,
        o: Object.fromEntries(
          kl.stages
            .filter((s) => s.by_unit.some((u) => u.needed > 0 || u.done > 0))
            .map((s) => [s.code, sortByUnit(s.by_unit)]),
        ),
      }
    })

    return {
      today: vnTodayIso(),
      lenh,
      thu_tu: stagesCat.map((s) => s.code),
      nhan: Object.fromEntries(stagesCat.map((s) => [s.code, s.label])),
      ghi_gan_nhat: ghiGanNhat,
    }
  },
}
