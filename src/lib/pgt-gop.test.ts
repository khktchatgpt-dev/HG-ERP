import { describe, expect, it } from 'vitest'
import { gopDong, raiTheoGiao, type GopLine } from './pgt-gop'

const L = (o: Partial<GopLine>): GopLine => ({
  id: 'x',
  product_code: 'SP1',
  cluster: 'Cụm chân',
  name: 'Giằng chân',
  spec: '40×20',
  unit: 'cái',
  qty: 10,
  received_qty: null,
  diff_reason: null,
  note: null,
  sua_vet: null,
  ...o,
})

describe('gopDong', () => {
  it('gộp mọi đợt của một chi tiết; khác quy cách thì tách', () => {
    const g = gopDong([
      L({ id: 'a', qty: 224, note: 'Xuất 11.11' }),
      L({ id: 'b', name: 'Bịt chân', qty: 5 }),
      L({ id: 'c', qty: 672, note: 'Xuất 11.11' }),
      L({ id: 'd', spec: '40×40', qty: 1 }),
    ])
    expect(g.map((m) => [m.name, m.spec, m.qty, m.parts.map((p) => p.id)])).toEqual([
      ['Giằng chân', '40×20', 896, ['a', 'c']],
      ['Bịt chân', '40×20', 5, ['b']],
      ['Giằng chân', '40×40', 1, ['d']],
    ])
    expect(g[0].note).toBe('Xuất 11.11')
    expect(g[0].received_qty).toBeNull()
  })

  it('SL nhận cộng khi mọi dòng đã nhận', () => {
    const g = gopDong([
      L({ id: 'a', received_qty: 8, diff_reason: 'gãy 2' }),
      L({ id: 'b', received_qty: 10 }),
    ])
    expect(g[0]).toMatchObject({ qty: 20, received_qty: 18, diff_reason: 'gãy 2' })
  })
})

describe('raiTheoGiao', () => {
  const parts = [
    { id: 'a', qty: 224 },
    { id: 'b', qty: 672 },
  ]
  it('giảm → dòng cuối về trước', () => {
    expect(raiTheoGiao(parts, 500)).toEqual({ a: 224, b: 276 })
    expect(raiTheoGiao(parts, 100)).toEqual({ a: 100, b: 0 })
  })
  it('tăng → dư dồn dòng cuối; 0 → mọi dòng 0', () => {
    expect(raiTheoGiao(parts, 1000)).toEqual({ a: 224, b: 776 })
    expect(raiTheoGiao(parts, 0)).toEqual({ a: 0, b: 0 })
  })
})
