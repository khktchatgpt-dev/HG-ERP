import { describe, expect, it } from 'vitest'
import { gopDong, nhomCum, raiTheoGiao, type GopLine } from './pgt-gop'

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
  it('mục nhiều đợt: vết sửa bỏ số từng dòng, gộp trùng', () => {
    const g = gopDong([
      L({ id: 'a', sua_vet: '03/12 sửa giao 16 → 6: thử' }),
      L({ id: 'b', sua_vet: '03/12 sửa giao 24 → 20: thử' }),
    ])
    expect(g[0].sua_vet).toBe('03/12 sửa số giao: thử')
    expect(gopDong([L({ sua_vet: '03/12 sửa giao 10 → 8: x' })])[0].sua_vet).toBe(
      '03/12 sửa giao 10 → 8: x',
    )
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

describe('nhomCum — nhận theo cụm (04/12/2026)', () => {
  const M = (product_code: string, cluster: string | null, name: string) => ({
    product_code,
    cluster,
    name,
  })
  it('gom chi tiết cùng SP + cụm; cụm 1 chi tiết, dòng cả cụm, chi tiết rời đứng riêng', () => {
    const g = nhomCum([
      M('SP1', 'Cụm chân', 'Chân'),
      M('SP1', 'Cụm mê', 'Mê'),
      M('SP1', 'Cụm chân', 'Giằng'),
      M('SP1', 'Cụm tay', 'Cụm tay'),
      M('SP2', 'Cụm chân', 'Chân'),
      M('SP1', null, 'Bịt'),
    ])
    expect(
      g.map((x) => (x.kind === 'cum' ? `${x.key}:${x.muc.length}` : x.muc.name)),
    ).toEqual(['SP1|Cụm chân:2', 'Mê', 'Cụm tay', 'Chân', 'Bịt'])
  })
})
