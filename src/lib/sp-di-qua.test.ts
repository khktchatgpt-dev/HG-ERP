import { describe, expect, it } from 'vitest'
import { ghiDiQua, spDiQuaTheoCongDoan } from './sp-di-qua'

const sp = new Map([
  ['a', { code: 'TB0299HG-AL', name: 'Bàn', customer_name: 'GIGA' }],
  ['b', { code: 'CH0290HG-AL', name: 'Ghế', customer_name: 'GIGA' }],
])

describe('spDiQuaTheoCongDoan', () => {
  it('đếm cụm khai qua / tổng cụm, xếp theo mã', () => {
    const r = spDiQuaTheoCongDoan(
      [
        { product_id: 'a', stages: ['han', 'son', 'dan_giay'] },
        { product_id: 'a', stages: ['han', 'son'] },
        { product_id: 'a', stages: null },
        { product_id: 'b', stages: ['dan_giay'] },
      ],
      sp,
    )
    expect(r.dan_giay.map((x) => [x.code, x.cum_qua, x.cum_tong])).toEqual([
      ['CH0290HG-AL', 1, 1],
      ['TB0299HG-AL', 1, 3],
    ])
    expect(r.han).toEqual([
      expect.objectContaining({ code: 'TB0299HG-AL', cum_qua: 2, cum_tong: 3 }),
    ])
  })

  it('cụm chưa khai không làm SP "đi qua"; SP không còn hồ sơ thì bỏ', () => {
    const r = spDiQuaTheoCongDoan(
      [
        { product_id: 'a', stages: null },
        { product_id: 'x', stages: ['son'] },
        { product_id: 'b', stages: ['son', 'son'] },
      ],
      sp,
    )
    expect(Object.keys(r)).toEqual(['son'])
    expect(r.son).toEqual([expect.objectContaining({ code: 'CH0290HG-AL', cum_qua: 1 })])
  })
})

const order = ['phoi', 'han', 'nguoi', 'mai', 'son', 'dan_giay', 'may', 'lap_rap']
const capDem = new Map([
  ['phoi', 'part'],
  ['han', 'cluster'],
  ['nguoi', 'cluster'],
  ['mai', 'part'],
  ['son', 'cluster'],
  ['dan_giay', 'cluster'],
  ['may', 'part'],
  ['lap_rap', 'unit'],
] as const)
const rfg = (g: string) =>
  g === 'FRAME' ? ['phoi', 'han', 'nguoi', 'son'] : g === 'NEM' ? ['may'] : []
const base = { capDem, order, routeForGroup: rfg, apCho: [] as string[], ten: 'X' }

describe('ghiDiQua', () => {
  it('thêm công đoạn đếm cụm: chỉ cụm khung, cụm chưa khai thành khai theo nhóm + s', () => {
    const r = ghiDiQua({
      ...base,
      s: 'dan_giay',
      them: true,
      cums: [
        { id: 'k', stages: null, groups: ['FRAME', 'HW'] },
        { id: 'n', stages: null, groups: ['NEM'] },
        { id: 'k2', stages: ['han', 'son', 'dan_giay'], groups: ['FRAME'] },
      ],
    })
    expect(r).toEqual({
      writes: [{ id: 'k', stages: ['phoi', 'han', 'nguoi', 'son', 'dan_giay'] }],
    })
  })

  it('thêm công đoạn đếm chi tiết theo "áp cho"', () => {
    const r = ghiDiQua({
      ...base,
      apCho: ['nem'],
      s: 'may',
      them: true,
      cums: [
        { id: 'k', stages: null, groups: ['FRAME'] },
        { id: 'n', stages: ['son'], groups: ['NEM'] },
      ],
    })
    expect(r).toEqual({ writes: [{ id: 'n', stages: ['son', 'may'] }] })
  })

  it('bớt: khỏi mọi cụm có s; cụm còn rỗng thì chặn', () => {
    expect(
      ghiDiQua({
        ...base,
        s: 'dan_giay',
        them: false,
        cums: [
          { id: 'a', stages: ['han', 'dan_giay'], groups: [] },
          { id: 'b', stages: ['han'], groups: [] },
        ],
      }),
    ).toEqual({ writes: [{ id: 'a', stages: ['han'] }] })
    expect(
      ghiDiQua({
        ...base,
        s: 'dan_giay',
        them: false,
        cums: [{ id: 'a', stages: ['dan_giay'], groups: [] }],
      }),
    ).toHaveProperty('chan')
  })

  it('đếm bộ và hồ sơ chưa chia cụm thì chặn', () => {
    expect(ghiDiQua({ ...base, s: 'lap_rap', them: true, cums: [] })).toHaveProperty(
      'chan',
    )
    expect(ghiDiQua({ ...base, s: 'han', them: true, cums: [] })).toHaveProperty('chan')
  })
})
