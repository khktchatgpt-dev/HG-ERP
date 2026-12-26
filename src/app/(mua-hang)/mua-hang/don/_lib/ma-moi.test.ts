import { describe, expect, it } from 'vitest'
import type { PastedPoLine } from '@/lib/po-paste'
import type { PoMaterial } from '@/lib/po-material.types'
import { doanNhom, dvtLa, maMoiTuDong, thanMaMoi, thieuGi } from './ma-moi'

const NEM = 'Mút - xốp - nệm - gòn'
const g = (name: string, po_template: null | 'aluminium' | 'accessory' = null) => ({ name, po_template, subs: [], grades: [], finishes: [] }) // prettier-ignore
const tax = { units: ['Cái', 'Bộ', 'Cây', 'Tấm'], packUnits: [], groups: [g(NEM), g('Nhôm', 'aluminium'), g('Ngũ kim', 'accessory')] } // prettier-ignore
const p = (x: Partial<PastedPoLine>): PastedPoLine => ({ name: 'Nệm Halli tím', code: null, qty: 1, price: 1, note: null, ...x }) // prettier-ignore
const vt = (group_name: string) => ({ group_name }) as PoMaterial

describe('mã mới từ dòng tờ Excel', () => {
  it('điền sẵn tên, quy cách, ĐVT đúng nhãn danh mục, nhóm đoán theo tên', () => {
    const m = maMoiTuDong('outsourcing', p({ unit: 'cái', spec: '435 x 420' }), [], tax)
    expect(m).toEqual({ name: 'Nệm Halli tím', spec: '435 x 420', unit: 'Cái', group: NEM }) // prettier-ignore
    expect(thieuGi(m)).toEqual([])
  })
  it('nhóm: theo mã gần giống → theo mẫu đơn → không chắc thì để trống', () => {
    expect(doanNhom('simple', 'Tay nắm', [vt('Ngũ kim'), vt('Ngũ kim')], tax)).toBe('Ngũ kim') // prettier-ignore
    expect(doanNhom('accessory', 'Tay nắm', [], tax)).toBe('Ngũ kim')
    expect(doanNhom('simple', 'Tay nắm', [vt('Ngũ kim'), vt('Nhôm')], tax)).toBe('')
  })
  it('nói rõ ô còn thiếu và ĐVT lạ', () => {
    const m = maMoiTuDong('simple', p({ name: 'Tay nắm', unit: 'Cáii' }), [], tax)
    expect(thieuGi({ ...m, unit: '' })).toEqual(['nhóm', 'ĐVT'])
    expect(dvtLa(m, tax)).toContain('gần giống "Cái"')
    expect(dvtLa({ ...m, unit: 'Cái' }, tax)).toBeNull()
  })
  it('barem: hàng cây đọc từ tên; tờ lệch quá 5% thì để trống; hàng thường không có', () => {
    const m = { name: 'Sắt vuông 30x30x0.8', spec: '', unit: 'Cây', group: 'Sắt' }
    const kg = (x: Partial<PastedPoLine>, unit = 'Cây') => thanMaMoi('metal_kg', { ...m, unit }, p(x), tax).kg_per_m // prettier-ignore
    const doc = kg({})
    expect(doc).toBeGreaterThan(0.5)
    expect(kg({ kgm: doc! * 1.02 })).toBeCloseTo(doc! * 1.02)
    expect(kg({ kgm: doc! * 10 })).toBeNull()
    expect(kg({}, 'Tấm')).toBeNull()
    expect(thanMaMoi('outsourcing', maMoiTuDong('outsourcing', p({}), [], tax), p({}), tax).kg_per_m).toBeNull() // prettier-ignore
  })
})
