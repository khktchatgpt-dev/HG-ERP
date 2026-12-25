import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from '@/modules/core/users/users.repo'

type Dong = Record<string, unknown>
const bang: Record<string, Dong[]> = {}

/** DB giả: lọc `.in`, cắt 1.000 dòng mỗi lượt như PostgREST. */
vi.mock('@/server/db', () => ({
  db: () => ({
    from: (ten: string) => {
      let rows = bang[ten] ?? []
      let khoang: [number, number] = [0, 999]
      const q = {
        select: () => q,
        neq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] !== v)), q),
        in: (c: string, v: unknown[]) => (
          (rows = rows.filter((r) => v.includes(r[c]))),
          q
        ),
        order: () => q,
        limit: () => q,
        range: (a: number, b: number) => ((khoang = [a, Math.min(b, a + 999)]), q),
        then: (ok: (x: unknown) => unknown) =>
          Promise.resolve({
            data: rows.slice(khoang[0], khoang[1] + 1),
            error: null,
          }).then(ok),
      }
      return q
    },
  }),
}))
vi.mock('@/modules/core/rbac/rbac.service', () => ({ assertAction: vi.fn() }))
vi.mock('./fx-rates.repo', () => ({
  fxRatesRepo: {
    all: vi.fn(async () => [
      { id: 'r1', currency: 'USD', rate_date: '2026-10-01', rate: 25000 },
    ]),
  },
}))

import { fxRatesService } from './fx-rates.service'

const po = (id: string) => ({
  id,
  code: id,
  currency: 'USD',
  status: 'confirmed',
  fx_rate: null,
  fx_date: null,
  approved_at: '2026-10-05T00:00:00Z',
  created_at: '2026-10-05T00:00:00Z',
})
const dong = (po_id: string, x: Dong = {}) => ({
  po_id,
  qty_ordered: 10,
  unit_price: 2,
  price_basis: 'unit',
  qty2: null,
  ...x,
})

describe('gán tỷ giá — tiền gốc của chứng từ', () => {
  beforeEach(() => {
    for (const k of Object.keys(bang)) delete bang[k]
  })

  it('dòng giá theo kg / m² nhân với tổng kg, không phải SL đặt', async () => {
    bang.supply_purchase_orders = [po('P1')]
    bang.supply_purchase_order_lines = [
      dong('P1'),
      dong('P1', { price_basis: 'unit2', qty2: 150.5 }),
    ]
    const { plan } = await fxRatesService.assignMissing({ id: 'u' } as User, true)
    expect(plan[0]).toMatchObject({ code: 'P1', amount: 321, rate: 25000, base: 8025000 })
  })

  it('dòng đơn mua vượt 1.000 vẫn cộng đủ', async () => {
    bang.supply_purchase_orders = [po('P1'), po('P2')]
    bang.supply_purchase_order_lines = [
      ...Array.from({ length: 1200 }, () => dong('P1')),
      dong('P2'),
    ]
    const { plan } = await fxRatesService.assignMissing({ id: 'u' } as User, true)
    const tien = Object.fromEntries(plan.map((p) => [p.code, p.amount]))
    expect(tien).toEqual({ P1: 24000, P2: 20 })
  })

  it('đơn bán = Σ SL × đơn giá', async () => {
    bang.sales_orders = [po('S1')]
    bang.sales_order_lines = [{ order_id: 'S1', qty: 3, unit_price: 12.345 }]
    const { plan } = await fxRatesService.assignMissing({ id: 'u' } as User, true)
    expect(plan[0]).toMatchObject({ kind: 'so', amount: 37.04 })
  })
})
