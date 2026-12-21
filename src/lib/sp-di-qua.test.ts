import { describe, expect, it } from 'vitest'
import { spDiQuaTheoCongDoan } from './sp-di-qua'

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
