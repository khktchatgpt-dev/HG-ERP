import { describe, expect, it } from 'vitest'
import { cumChuaKhai, cumDeTrong, khoaSpCum } from './cum-khai'

describe('cumDeTrong — ô SL cụm / SP ở Bảng chi tiết (07/12/2026)', () => {
  it('hồ sơ chưa khai + lệnh còn số 1 máy tạm tính → để trống "chưa có"', () => {
    expect(cumDeTrong(1, true)).toBe(true)
    expect(cumDeTrong('1.0000', true)).toBe(true)
    expect(cumDeTrong(null, true)).toBe(true)
  })

  it('hồ sơ chưa khai nhưng lệnh đã mang số khác 1 → bày và giữ số trên lệnh', () => {
    // 01 LAURA · CH0216HG-AL "Cụm chân phụ": 2 cụm / SP trên lệnh, hồ sơ trống.
    expect(cumDeTrong(2, true)).toBe(false)
    expect(cumDeTrong('2.0000', true)).toBe(false)
    expect(cumDeTrong(0.5, true)).toBe(false)
  })

  it('hồ sơ đã khai (hoặc cụm chỉ có trên lệnh) → không bao giờ để trống', () => {
    expect(cumDeTrong(1, false)).toBe(false)
    expect(cumDeTrong(4, false)).toBe(false)
  })
})

describe('cumChuaKhai (16/11/2026)', () => {
  const hoSo = [
    { product_id: 'gx', name: 'Cụm chân', qty_per_product: null },
    { product_id: 'gx', name: 'Cụm mê ngồi', qty_per_product: '1' },
    { product_id: 'sofa', name: 'Sofa', qty_per_product: null },
  ]
  const chua = cumChuaKhai(hoSo)

  it('hồ sơ có cụm mà để trống SL → chưa khai', () => {
    expect(chua.has(khoaSpCum('gx', 'Cụm chân'))).toBe(true)
    expect(chua.has(khoaSpCum('sofa', 'Sofa'))).toBe(true)
  })

  it('hồ sơ đã ghi SL → đã khai', () => {
    expect(chua.has(khoaSpCum('gx', 'Cụm mê ngồi'))).toBe(false)
  })

  it('cụm chỉ có trên lệnh (hồ sơ không có cụm cùng tên) → lấy số trên lệnh, không coi chưa khai', () => {
    expect(chua.has(khoaSpCum('sofa', 'Chân giữa'))).toBe(false)
    expect(chua.has(khoaSpCum('sofa', 'Đố trước'))).toBe(false)
  })

  it('so tên cụm không phân biệt hoa thường', () => {
    expect(chua.has(khoaSpCum('gx', 'cụm chân'))).toBe(true)
  })
})
