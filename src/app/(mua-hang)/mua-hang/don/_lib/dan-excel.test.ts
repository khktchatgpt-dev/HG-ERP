import { describe, expect, it } from 'vitest'
import type { PastedPoLine } from '@/lib/po-paste'
import { dongTuDan, dongTuDoTuDan, giaKhacDv, lechTien } from './dan-excel'
import { lineAmount, newFreeLine } from './po-line'

const p = (x: Partial<PastedPoLine>): PastedPoLine => ({ name: 'Nệm', code: null, qty: 6, price: 80_290, note: null, ...x }) // prettier-ignore

describe('dòng tờ Excel → dòng đơn', () => {
  it('gia công: mang đủ quy cách, chất liệu, mã SP; giá 0 giữ là 0', () => {
    const l = dongTuDoTuDan('outsourcing', p({ unit: 'Bộ', spec: '435 x 420 x 50 mm', grade: 'Spun 230gr', product: '1705777.P3', price: 0, note: 'chỉ thay lại PO' })) // prettier-ignore
    expect(l).toMatchObject({ name: 'Nệm', unit: 'Bộ', qty: 6, price: 0, spec: '435 x 420 x 50 mm', material_grade: 'Spun 230gr', product_code: '1705777.P3', note: 'chỉ thay lại PO' }) // prettier-ignore
  })
  it('mẫu sơn mượn ô vật liệu làm mã màu → chất liệu xuống ghi chú', () => {
    const l = dongTuDoTuDan('paint', p({ grade: 'Bột', note: 'gấp' }))
    expect([l.material_grade, l.note]).toEqual(['', 'gấp · Bột'])
  })
  it('gỗ giá /m³: tiền = SL × m³ × giá, khớp thành tiền trên tờ', () => {
    const d = p({ qty: 1200, price: 1500, pricePer: 'm3', m3: 0.0069286, amount: 12_471.48 }) // prettier-ignore
    const l = dongTuDoTuDan('wood', d)
    expect(lineAmount('wood', l)).toBeCloseTo(12_471.48, 0)
    expect(lechTien('wood', l, d, 'USD')).toBeNull()
  })
  it('giá /kg cho dòng tính theo Cái ở mẫu không quy đổi → để trống giá, không ghi bừa', () => {
    const d = p({ pricePer: 'kg' })
    const cai = { ...newFreeLine(), unit: 'Cái' }
    expect(giaKhacDv('accessory', 'Cái', d)).toBe(true)
    expect(dongTuDan('accessory', { ...cai, price: 9 }, d).price).toBe('')
    expect(dongTuDan('accessory', { ...cai, unit: 'Kg' }, d).price).toBe(80_290)
  })
  it('tiền lệch với tờ thì trả số app tính', () => {
    const d = p({ amount: 600_000 })
    expect(lechTien('outsourcing', dongTuDoTuDan('outsourcing', d), d, 'VND')).toBe(481_740) // prettier-ignore
  })
})
