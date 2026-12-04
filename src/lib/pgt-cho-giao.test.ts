import { describe, expect, it } from 'vitest'
import { tomChoGiao, xepChoGiao, type ChoGiaoNguon } from './pgt-cho-giao'

const R = (o: Partial<ChoGiaoNguon>): ChoGiaoNguon => ({
  component_id: 'x',
  product_code: 'SP1',
  cluster: 'Cụm chân',
  name: 'Giằng',
  kind: 'part',
  unit: 'cái',
  dot: null,
  dot_date: null,
  need: 10,
  done: 10,
  shipped: 0,
  on_hand: 10,
  next_stage: 'han',
  ...o,
})

describe('tomChoGiao', () => {
  it('đếm mục gộp đợt, tồn theo đơn vị, bỏ dòng hết tồn', () => {
    const t = tomChoGiao([
      R({ component_id: 'a', on_hand: 24 }),
      R({ component_id: 'b', on_hand: 6 }),
      R({ component_id: 'c', name: 'Bịt', on_hand: 0 }),
      R({
        component_id: 'd',
        kind: 'assembly',
        cluster: null,
        name: 'Cụm mê',
        unit: 'cụm',
        on_hand: 3,
        next_stage: 'nguoi',
      }),
    ])
    expect(t).toEqual({
      muc: 2,
      ton: [
        ['cái', 30],
        ['cụm', 3],
      ],
      next_stage: 'han',
    })
  })
  it('không còn tồn → null', () => {
    expect(tomChoGiao([R({ on_hand: 0 })])).toBeNull()
    expect(tomChoGiao([])).toBeNull()
  })
})

describe('xepChoGiao', () => {
  it('hạn xuất sớm trước, không hạn cuối, rồi ghi sổ cũ trước', () => {
    const x = xepChoGiao([
      { lsx_code: 'C', ship_date: null, ghi_cuoi: '2026-12-01' },
      { lsx_code: 'B', ship_date: '2026-12-20', ghi_cuoi: '2026-12-03' },
      { lsx_code: 'A', ship_date: '2026-12-20', ghi_cuoi: '2026-12-01' },
      { lsx_code: 'D', ship_date: '2026-12-17', ghi_cuoi: null },
    ])
    expect(x.map((r) => r.lsx_code)).toEqual(['D', 'A', 'B', 'C'])
  })
})
