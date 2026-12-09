import { describe, expect, it } from 'vitest'
import { bacKhop, xepTheoDoKhop } from './search-text'

describe('xếp kết quả tìm theo độ khớp', () => {
  const rows = [
    { code: 'CN0552', name: 'Dây mây tròn đặc phi 4-1956' },
    { code: 'NH-0747', name: 'Nhôm phi 6Đ dài 5m' },
    { code: 'NH-1070', name: 'phi 6 đặc' },
    { code: 'ST-0014', name: 'Sắt đặc phi 6' },
  ]

  it('"phi 6 đặc" — mã trùng tên lên đầu, gõ không dấu vẫn vậy', () => {
    expect(xepTheoDoKhop(rows, 'phi 6 đặc')[0].code).toBe('NH-1070')
    expect(xepTheoDoKhop(rows, 'PHI 6 DAC')[0].code).toBe('NH-1070')
  })

  it('bậc: trùng mã < trùng tên < đầu mã < đầu tên < chứa cụm < còn lại', () => {
    expect(bacKhop('NH-1070', 'x', 'nh-1070')).toBe(0)
    expect(bacKhop('A', 'phi 6 đặc', 'phi  6 dac')).toBe(1)
    expect(bacKhop('NH-1070', 'x', 'nh-10')).toBe(2)
    expect(bacKhop('A', 'Sắt đặc phi 6', 'sat dac')).toBe(3)
    expect(bacKhop('A', 'Thép phi 6', 'phi 6')).toBe(4)
    expect(bacKhop('A', 'Sắt đặc phi 6', 'phi 6 dac')).toBe(5)
    expect(bacKhop('ST-0236', 'La 3x70', 'phi 6 dac')).toBe(6)
  })

  it('cùng bậc thì tên ngắn trước', () => {
    const r = xepTheoDoKhop(
      [
        { code: 'B', name: 'Ống hơi phi 6 dài' },
        { code: 'A', name: 'Tê phi 6' },
      ],
      'phi 6',
    )
    expect(r.map((x) => x.code)).toEqual(['A', 'B'])
  })
})
