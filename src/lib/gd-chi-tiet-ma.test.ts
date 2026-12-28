import { describe, expect, it } from 'vitest'
import type { HangDem } from './dem-gop-dot'
import {
  boDu,
  chiaCum,
  dungHang,
  locLanGhi,
  tongLanGhi,
  type CtmLanGhi,
} from './gd-chi-tiet-ma'

const COT = [
  { code: 'phoi', label: 'Phôi' },
  { code: 'han', label: 'Hàn' },
  { code: 'nguoi', label: 'Nguội' },
]
const h = (
  ten: string,
  level: HangDem['level'],
  cd: HangDem['cd'],
  them: Partial<HangDem> = {},
): HangDem => ({
  ma: 'A',
  level,
  unit: level === 'part' ? 'chi tiết' : 'cụm',
  cum: null,
  ten,
  khoa: ten,
  ids: [ten],
  bo: 100,
  cd,
  ...them,
})
const o = (needed: number, done: number) => ({ needed, done })

describe('đủ bao nhiêu bộ', () => {
  it('lấy theo thứ ít nhất, quy về bộ', () => {
    const ds = [
      h('chân', 'part', { phoi: o(400, 400) }),
      h('bịt', 'part', { phoi: o(400, 301) }),
    ]
    // Thiếu 99 bịt, mỗi bộ 4 cái = hụt 25 bộ.
    expect(boDu(ds, 'phoi', 100)).toEqual({ bo: 75, it_nhat: 'bịt' })
  })
  it('một thứ dư không bù được thứ thiếu', () => {
    const ds = [
      h('chân', 'cluster', { han: o(100, 500) }),
      h('giằng', 'cluster', { han: o(100, 0) }),
    ]
    expect(boDu(ds, 'han', 100)).toEqual({ bo: 0, it_nhat: 'giằng' })
  })
  it('chi tiết chỉ có ở một đợt chỉ kìm số bộ của đợt đó', () => {
    const ds = [
      h('chung', 'part', { phoi: o(100, 100) }),
      h('riêng', 'part', { phoi: o(40, 0) }, { bo: 20 }),
    ]
    expect(boDu(ds, 'phoi', 100)).toEqual({ bo: 80, it_nhat: 'riêng' })
  })
  it('đủ cả lệnh; không đi qua công đoạn', () => {
    const ds = [h('chân', 'part', { phoi: o(100, 100) })]
    expect(boDu(ds, 'phoi', 100)).toEqual({ bo: 100, it_nhat: null })
    expect(boDu(ds, 'han', 100)).toBeNull()
  })
})

describe('từng hàng', () => {
  it('nói công đoạn đầu tiên còn thiếu, chỗ dư và chỗ sau hơn trước', () => {
    const x = dungHang(
      h('chân', 'cluster', { han: o(200, 210), nguoi: o(200, 150) }),
      COT,
    )
    expect(x).toMatchObject({ moi_bo: 2, can: 200, thieu: 'Nguội thiếu 50' })
    expect(x.soat).toEqual(['Hàn dư 10'])
    const y = dungHang(h('g', 'cluster', { han: o(200, 100), nguoi: o(200, 130) }), COT)
    expect(y.soat).toEqual(['Nguội hơn Hàn 30'])
  })
  it('chi tiết đứng dưới cụm của nó; không có dòng cụm thì thành nhóm riêng', () => {
    const n = chiaCum(
      [
        h('thanh', 'part', { phoi: o(100, 1) }, { cum: 'Chân' }),
        h('pát', 'part', { phoi: o(100, 1) }, { cum: 'Lưng' }),
        h('Chân', 'cluster', { han: o(100, 1) }),
        h('Bao bì', 'unit', { dong_goi: o(100, 1) }),
      ],
      COT,
    )
    expect(n.map((x) => [x.ten, !!x.cum, x.ct.map((c) => c.ten)])).toEqual([
      ['Chân', true, ['thanh']],
      ['Lưng', false, ['pát']],
    ])
  })
})

it('lọc lần ghi theo ô và cộng riêng từng đơn vị', () => {
  const g = (khoa: string, oKhoa: string, cd: string, qty: number, don_vi: string) =>
    ({ khoa, o: oKhoa, cd, qty, don_vi }) as CtmLanGhi
  const ds = [
    g('a', 'a', 'phoi', 5, 'chi tiết'),
    g('a', 'KHUNG', 'han', 3, 'chi tiết'),
    g('c', 'c', 'han', 2, 'cụm'),
  ]
  expect(locLanGhi(ds, 'KHUNG', 'han')).toHaveLength(1)
  expect(locLanGhi(ds, 'a', '')).toHaveLength(2)
  expect(tongLanGhi(ds)).toEqual([
    { don_vi: 'chi tiết', qty: 8 },
    { don_vi: 'cụm', qty: 2 },
  ])
})
