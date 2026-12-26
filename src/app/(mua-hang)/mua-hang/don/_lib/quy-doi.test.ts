import { describe, expect, it } from 'vitest'
import type { PoMaterial } from '@/lib/po-material.types'
import type { PoTemplate } from '@/lib/po-template'
import { lineAmount, newLine, type Line } from './po-line'
import {
  docQuyCach,
  doiCoSo,
  goiYQuyDoi,
  lechDanhMuc,
  motDvt,
  type VatTuDm,
} from './quy-doi'

const vt = (o: Partial<PoMaterial>) =>
  ({ id: 'm1', code: 'VT1', name: 'Vật tư', unit: 'Cây', spec: null, kg_per_m: null, kg_per_unit: null, default_bar_length_m: null, price_unit: null, unit2_factor: null, last_purchase_price: null, pack_size: null, pack_unit: null, material_grade: null, on_hand: null, last_line: null, ...o }) as PoMaterial // prettier-ignore
const dong = (t: PoTemplate, m: Partial<PoMaterial>, l: Partial<Line> = {}): Line => ({ ...newLine(t, vt(m)), ...l }) // prettier-ignore
const dm = (o: Partial<VatTuDm>) => ({ name: 'Vật tư', unit: 'Cây', spec: null, kg_per_m: null, kg_per_unit: null, default_bar_length_m: null, price_unit: null, unit2_factor: null, pack_size: null, pack_unit: null, material_grade: null, ...o }) as VatTuDm // prettier-ignore

describe('quy đổi một ĐVT theo cách tính của mẫu', () => {
  it('nhôm: kg/m × dài cây; đổi cách hiểu giá thì giữ số, đổi cách nhân', () => {
    const l = dong('aluminium', {}, { weight_per_m: 0.5, bar_length_m: 6, qty: 10, price: 100 }) // prettier-ignore
    expect(motDvt('aluminium', l)).toBe(3)
    expect(lineAmount('aluminium', l)).toBe(3000)
    expect(lineAmount('aluminium', { ...l, ...doiCoSo('aluminium', 'unit') })).toBe(1000)
  })
  it('nhôm đặt thẳng theo kg → không có gì để quy đổi', () =>
    expect(motDvt('aluminium', dong('aluminium', { unit: 'Kg' }, { weight_per_m: 0.5, bar_length_m: 6 }))).toBeNull()) // prettier-ignore
  it('đọc "25kg/can" chỉ khi đúng ĐVT của dòng', () => {
    expect(docQuyCach('25kg/can', 'Can')?.per).toBe(25)
    expect(docQuyCach('17,5 lít / thùng', 'Thùng')?.per).toBe(17.5)
    expect(docQuyCach('25kg/can', 'Kg')).toBeNull()
  })
  it('mời số Kho đã khai theo chiều của dòng đơn', () => {
    const l = dong('chemical', { unit: 'Kg' })
    const [g] = goiYQuyDoi('chemical', l, dm({ unit: 'Kg' }), [{ unit: 'Can', factor: 25 }]) // prettier-ignore
    expect(g.patch).toEqual({ unit2_per_unit: 0.04, unit2_label: 'Can' })
  })
})

describe('số trên dòng khác danh mục', () => {
  it('chỉ liệt kê số khác; ô trống không thành lệnh xoá', () => {
    const l = dong('aluminium', {}, { weight_per_m: 0.54, bar_length_m: '' })
    const r = lechDanhMuc('aluminium', l, dm({ kg_per_m: 0.5, default_bar_length_m: 6 }))
    expect(r.map((x) => [x.cu, x.moi, x.body])).toEqual([['0,5 kg/m', '0,54 kg/m', { kg_per_m: 0.54 }]]) // prettier-ignore
  })
  it('ĐVT dòng khác danh mục → không ghi số theo ĐVT', () => {
    const l = dong('metal_kg', { unit: 'Tấm' }, { weight_per_unit: 20, pack_size: 5, pack_unit: 'Bó' }) // prettier-ignore
    expect(lechDanhMuc('metal_kg', l, dm({ unit: 'Kg' }))).toEqual([])
  })
})

describe('dòng mới nhớ thông tin của đơn cũ', () => {
  const gia = (o: object) => ({ last_line: { gia: { so: 200, currency: 'VND', template: 'metal_kg', theo: 'unit', ngay: '2026-12-01', ...o }, weight_per_unit: 4 } as never }) // prettier-ignore
  it('giá theo tấm lần trước vẫn tính theo tấm dù mẫu mặc định theo kg', () => {
    const l = { ...newLine('metal_kg', vt({ unit: 'Tấm', ...gia({}) })), qty: 10 }
    expect([l.price, l.weight_per_unit, lineAmount('metal_kg', l)]).toEqual([200, 4, 2000]) // prettier-ignore
  })
  it('giá theo kg không mang sang mẫu khác; khác tiền tệ thì để trống', () => {
    expect(newLine('accessory', vt(gia({ theo: 'unit2' }))).price).toBe('')
    expect(newLine('metal_kg', vt({ last_purchase_price: 5e4, ...gia({}) }), 'USD').price).toBe('') // prettier-ignore
  })
  it('xốp: giá theo tấm thì ô "Tính theo" về ĐVT', () => {
    const m = vt({ unit: 'Tấm', spec: '1000x500x50', last_line: { gia: { so: 20000, currency: 'VND', template: 'foam', theo: 'unit', ngay: '' } } as never }) // prettier-ignore
    expect(newLine('foam', m).carton_basis).toBe('ctn')
  })
})
