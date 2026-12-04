import { describe, expect, it } from 'vitest'
import { tenSpPhanBiet } from './ten-sp-phan-biet'

const II = 'Ghế bank II khung nhôm (20x80)'

describe('tenSpPhanBiet', () => {
  it('mã trùng tên → nối sơn + mã khách', () => {
    const m = tenSpPhanBiet([
      {
        id: 'a',
        product_code: 'BN0230',
        name: II,
        customer_item_code: 'N767K',
        paint: 'Sơn đen',
      },
      {
        id: 'b',
        product_code: 'BN0232',
        name: II,
        customer_item_code: 'N767N',
        paint: 'Dán giấy \nMã BHA-78810',
      },
    ])
    expect(m.get('a')).toBe(`${II} · Sơn đen · N767K`)
    expect(m.get('b')).toBe(`${II} · Dán giấy · Mã BHA-78810 · N767N`)
  })

  it('tên không trùng giữ nguyên; cùng mã (nhiều đợt) không nối', () => {
    const m = tenSpPhanBiet([
      { id: 'a', product_code: 'X1', name: II, paint: 'Sơn đen' },
      { id: 'b', product_code: 'X1', name: II, paint: 'Sơn đen' },
      { id: 'c', product_code: 'X2', name: 'Bàn' },
    ])
    expect(m.get('a')).toBe(II)
    expect(m.get('b')).toBe(II)
    expect(m.get('c')).toBe('Bàn')
  })

  it('chỉ nối thứ thật sự khác nhau', () => {
    const m = tenSpPhanBiet([
      {
        id: 'a',
        product_code: 'A',
        name: 'Bàn',
        customer_item_code: 'K1',
        paint: 'Sơn đen',
      },
      {
        id: 'b',
        product_code: 'B',
        name: 'Bàn',
        customer_item_code: 'K2',
        paint: 'Sơn đen',
      },
    ])
    expect(m.get('a')).toBe('Bàn · K1')
  })
})
