import { describe, it, expect } from 'vitest'
import {
  canhSoDuDau,
  phieuSoDuDau,
  soTruocNgay,
  ngayApDungHopLe,
  type SoDuComp,
} from './so-du-dau'
import { countingOf } from './stage-config'
import { transferTotals, totalKey, wipNumbers, receivedOrFallback } from './wip-numbers'

const counting = countingOf([])
const LINE = { id: 'L', qty: 10 }

const comp = (x: Partial<SoDuComp> & { id: string }): SoDuComp => ({
  production_order_line_id: 'L',
  kind: 'part',
  cluster: null,
  qty_per_unit: 1,
  dm_kg: null,
  pcs_per_bar: null,
  group_code: null,
  final_stage: null,
  first_stage: null,
  stages: null,
  ...x,
})

// Cụm thật "Cụm mê" (1/SP) đi Hàn → Nguội → Sơn; chi tiết "Nan" 4/SP chỉ qua Phôi.
const CUM = comp({
  id: 'C',
  kind: 'assembly',
  cluster: 'Cụm mê',
  stages: ['han', 'nguoi', 'son'],
})
const NAN = comp({ id: 'P', cluster: 'cụm mê', qty_per_unit: 4, stages: ['phoi'] })
const TP = comp({
  id: 'F',
  kind: 'assembly',
  first_stage: counting.finish[0],
  stages: [...counting.finish],
})

const e = (component_id: string, stage: string, qty: number, entry_date: string) => ({
  component_id,
  stage,
  qty,
  defect_qty: 0,
  rework_qty: 0,
  entry_date,
})

const run = (entries: ReturnType<typeof e>[], cutoff = '2026-12-11') => {
  const { usedBefore, doneAll } = soTruocNgay(entries, cutoff)
  return canhSoDuDau({
    lines: [LINE],
    components: [CUM, NAN, TP],
    planned: new Map(),
    counting,
    usedBefore,
    doneAll,
  })
}

describe('số dư đầu giao nhận (GĐ1·1, 10/12/2026)', () => {
  it('trong lộ trình cụm: giao đầu kỳ = số công đoạn kế đã ghi TRƯỚC ngày áp dụng', () => {
    const c = run([
      e('C', 'han', 8, '2026-12-01'),
      e('C', 'nguoi', 5, '2026-12-05'),
      e('C', 'nguoi', 2, '2026-12-12'), // sau ngày áp dụng → không vào số dư
    ])
    expect(c).toContainEqual({
      component_id: 'C',
      from_stage: 'han',
      to_stage: 'nguoi',
      qty: 5,
    })
  })

  it('chi tiết → cụm cùng tên (không phân biệt hoa thường): quy theo tổng cần', () => {
    // Hàn đã ghi 6 cụm → 6 × 40 / 10 = 24 nan đã sang (trần = phôi xong 30).
    const c = run([e('P', 'phoi', 30, '2026-12-01'), e('C', 'han', 6, '2026-12-02')])
    expect(c).toContainEqual({
      component_id: 'P',
      from_stage: 'phoi',
      to_stage: 'han',
      qty: 24,
    })
  })

  it('trần = số đạt ở công đoạn giao: sổ sau đi trước không bịa hàng', () => {
    const c = run([e('P', 'phoi', 10, '2026-12-01'), e('C', 'han', 6, '2026-12-02')])
    expect(c.find((x) => x.component_id === 'P')?.qty).toBe(10)
  })

  it('cụm → bộ thành phẩm: bộ đã ghi ở bước đầu chặng thành phẩm × cụm/SP', () => {
    const c = run([
      e('C', 'son', 9, '2026-12-01'),
      e('F', counting.finish[0], 3, '2026-12-03'),
    ])
    expect(c).toContainEqual({
      component_id: 'C',
      from_stage: 'son',
      to_stage: counting.finish[0],
      qty: 3,
    })
  })

  it('đưa vào transferTotals: tồn = xong − giao; sau ngày áp dụng chưa phiếu là chưa sang', () => {
    const entries = [
      e('C', 'han', 8, '2026-12-01'),
      e('C', 'nguoi', 5, '2026-12-05'),
      e('C', 'nguoi', 2, '2026-12-12'),
    ]
    const p = phieuSoDuDau('LSX', run(entries))
    const t = transferTotals(p.docs, p.lines)
    const han = wipNumbers({
      done: 8,
      shipped: t.get(totalKey('C', 'han'))?.shipped ?? 0,
      received: null,
      used: 8,
    })
    expect(han.on_hand).toBe(3) // 8 − 5 (2 cái ghi sau ngày áp dụng không trừ)
    // Nguội đã nhận 5 (số dư), đã ghi 7 → khả dụng −2: ghi vượt phiếu thì lộ ra.
    const nguoiRecv = receivedOrFallback(t.get(totalKey('C', 'nguoi')), 8, true)
    expect(nguoiRecv).toBe(5)
    expect(
      wipNumbers({ done: 7, shipped: 0, received: nguoiRecv, used: 7 }).available,
    ).toBe(-2)
  })

  it('theo phiếu: không phiếu, không số dư → đã nhận 0 (không suy); đầu lộ trình vẫn null', () => {
    expect(receivedOrFallback(undefined, 50, true)).toBe(0)
    expect(receivedOrFallback(undefined, null, true)).toBeNull()
    expect(receivedOrFallback(undefined, 50)).toBe(50)
  })

  it('ngày áp dụng chỉ nhận YYYY-MM-DD', () => {
    expect(ngayApDungHopLe('2026-12-11')).toBe('2026-12-11')
    expect(ngayApDungHopLe('11/12/2026')).toBeNull()
    expect(ngayApDungHopLe(null)).toBeNull()
  })
})
