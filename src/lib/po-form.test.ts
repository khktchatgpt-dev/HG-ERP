import { describe, expect, it } from 'vitest'
import {
  cotDungDuoc,
  cotGoc,
  cotTuTaoDaCo,
  ganMau,
  gonBoCot,
  laCotGoc,
  loiBoCot,
  nhanIn,
  oNhapTheoMau,
  type FormCol,
  type PoForm,
} from './po-form'
import { gonOTuTao, PO_FIELDS, poField, poPrintFieldText, poPrintKeys } from './po-fields'
import { PO_TEMPLATES } from './po-template'

const K = (...k: string[]): FormCol[] => k.map((key) => ({ key }))

describe('bộ cột mẫu đơn mua', () => {
  it.each(PO_TEMPLATES)('%s: bộ cột gốc hợp lệ; thêm mọi cột vẫn hợp lệ', (t) => {
    expect(loiBoCot(t, cotGoc(t))).toBeNull()
    const all = cotDungDuoc(t)
    expect(new Set(all).size).toBe(all.length)
    expect(cotGoc(t).every((c) => all.includes(c.key))).toBe(true)
    expect(loiBoCot(t, K(...all))).toBeNull()
  })

  it('chặn thiếu cột bắt buộc, lặp, cột lạ, sai thứ tự', () => {
    const g = cotGoc('simple')
    expect(loiBoCot('simple', g.filter((c) => c.key !== '@amount'))).toContain('Thành tiền') // prettier-ignore
    expect(loiBoCot('simple', [...g, { key: '@note' }])).toContain('lặp')
    expect(loiBoCot('simple', [...g, { key: 'xyz' }])).toContain('xyz')
    expect(loiBoCot('simple', K('@name', '@stt', '@unit', '@qty', '@price', '@amount'))).toContain('STT') // prettier-ignore
    expect(loiBoCot('simple', K('@name', '@unit', '@amount', '@price', '@qty'))).toContain('trước') // prettier-ignore
    expect(loiBoCot('aluminium', K('@name', '@unit', '@qty', '@price', '@amount'))).toContain('Tổng kg') // prettier-ignore
  })

  it('tên trùng tên gốc hoặc để trống thì không lưu tên', () => {
    const c = gonBoCot('simple', [{ key: '@unit', label: ' ĐVT ' }, { key: '@note', label: '' }, { key: '@name', label: 'Tên nệm' }]) // prettier-ignore
    expect(c).toEqual([{ key: '@unit' }, { key: '@note' }, { key: '@name', label: 'Tên nệm' }]) // prettier-ignore
    expect(laCotGoc('simple', cotGoc('simple').map((x) => ({ ...x, label: '' })))).toBe(true) // prettier-ignore
  })

  it('đổi tên cột tiền vẫn giữ đơn vị tiền', () => {
    const c = [{ key: '@price', label: 'Giá NCC' }]
    expect(nhanIn(c, '@price', 'Đơn giá (VND/kg)')).toBe('Giá NCC (VND/kg)')
    expect(nhanIn(c, '@qty', 'Số lượng đặt')).toBe('Số lượng đặt')
  })

  it.each(PO_TEMPLATES)('%s: bỏ cột khỏi phiếu không làm mất ô nhập', (t) => {
    const goc = PO_FIELDS[t].filter((f) => !f.editHidden).map((f) => f.key)
    const it = cotGoc(t).filter((c) => c.key.startsWith('@') || c.key === 'kgtotal')
    const { hien, an } = oNhapTheoMau(t, [...it, { key: 'x_masp' }])
    expect([...hien, ...an].map((f) => f.key).sort()).toEqual([...goc, 'x_masp'].sort())
  })

  it('chọn mẫu: bản đã sửa của mẫu có sẵn, mẫu tự đặt, mẫu đã bỏ', () => {
    const f = (o: Partial<PoForm>): PoForm => ({ id: 'a', base_template: 'outsourcing', name: 'Nệm USD', is_base: false, columns: K('@name'), ...o }) // prettier-ignore
    const ds = [f({}), f({ id: 'b', is_base: true, columns: K('@unit') })]
    expect(ganMau('outsourcing', 'Gia công', ds, 'a')).toEqual({ id: 'a', name: 'Nệm USD', cols: K('@name') }) // prettier-ignore
    expect(ganMau('outsourcing', 'Gia công', ds, null)).toEqual({ id: null, name: 'Gia công', cols: K('@unit') }) // prettier-ignore
    expect(ganMau('outsourcing', 'Gia công', ds, 'mat')).toEqual({ id: null, name: 'Gia công', cols: null }) // prettier-ignore
  })

  it('cột thêm mà cả đơn trống thì không in', () => {
    const cot = [...cotGoc('simple'), { key: 'x_masp' }]
    const l = { material_unit: 'Cái', qty_ordered: 1, product_code: null } as never
    expect(poPrintKeys('simple', [l], cot)).not.toContain('x_masp')
    expect(poPrintKeys('simple', [{ ...(l as object), product_code: 'P3' } as never], cot)).toContain('x_masp') // prettier-ignore
  })
})

describe('cột phòng tự tạo (0334)', () => {
  const po = { key: 'u_1a2b3c4d', label: 'Số PO', kind: 'text' as const }
  const so = { key: 'u_9f8e7d6c', label: 'Độ dày', kind: 'number' as const }

  it.each(PO_TEMPLATES)('%s: thêm cột tự tạo không đổi ô nhập và cột in có sẵn', (t) => {
    const cot = [...cotGoc(t).slice(0, -1), po, so, ...cotGoc(t).slice(-1)]
    expect(loiBoCot(t, cot)).toBeNull()
    // Ô nhập của mẫu: còn nguyên từng khai báo (kiểu ô, trường DB), chỉ dư đúng hai ô mới.
    const { hien, an } = oNhapTheoMau(t, cot)
    const cu = [...hien, ...an].filter((f) => !f.key.startsWith('u_'))
    const goc = PO_FIELDS[t].filter((f) => !f.editHidden)
    const bo = (f: { key: string; kind: string; field?: string }) => `${f.key}|${f.kind}|${f.field}` // prettier-ignore
    expect(cu.map(bo).sort()).toEqual(goc.map(bo).sort())
    expect([...hien, ...an]).toHaveLength(goc.length + 2)
    // Cột in: bỏ hai cột mới ra là đúng bộ cột cũ, đúng thứ tự.
    const l = { material_unit: 'Cái', qty_ordered: 1, extra: { [po.key]: 'P3', [so.key]: 1.5 } } as never // prettier-ignore
    const in_ = poPrintKeys(t, [l], cot)
    expect(in_).toEqual(expect.arrayContaining([po.key, so.key]))
    expect(in_.filter((k) => !k.startsWith('u_'))).toEqual(poPrintKeys(t, [l]))
  })

  it('chữ và số ra đúng chữ in; trống thì không in; mẫu không có cột thì không đọc', () => {
    const f = poField('simple', so.key, [so])!
    const l = (v: unknown) => ({ material_unit: '', extra: { [so.key]: v } }) as never
    expect(poPrintFieldText(f, l(12.5))).toBe('12,5')
    expect(poPrintFieldText(f, l(''))).toBe('')
    expect(poPrintKeys('simple', [l('')], [...cotGoc('simple'), so])).not.toContain(so.key) // prettier-ignore
    expect(poField('simple', so.key)).toBeUndefined()
  })

  it('chặn chưa đặt tên, trùng tên, quá nhiều; khoá lạ vẫn bị chặn', () => {
    const g = cotGoc('simple')
    expect(loiBoCot('simple', [...g, { ...po, label: ' ' }])).toContain('chưa đặt tên')
    expect(loiBoCot('simple', [...g, { ...po, label: 'ghi  CHÚ' }])).toContain('cùng tên')
    const nhieu = Array.from({ length: 9 }, (_, i) => ({ ...po, key: `u_aaaa${i}`, label: `C${i}` })) // prettier-ignore
    expect(loiBoCot('simple', [...g, ...nhieu])).toContain('tối đa 8')
    expect(loiBoCot('simple', [...g, { key: 'u_A!' }])).toContain('u_A!')
  })

  it('lưu giữ kiểu cột; gợi ý dùng lại không lặp khoá, không lặp tên', () => {
    expect(gonBoCot('simple', [{ ...so, label: ' Độ dày ' }])).toEqual([so])
    expect(cotTuTaoDaCo([[po, so], [po], [{ ...so, key: 'u_khac1' }]])).toEqual([po, so])
  })

  it('chỉ lưu ô còn trong mẫu và có dữ liệu', () => {
    const e = { [po.key]: ' P3 ', [so.key]: '', u_dabo: 'x' }
    expect(gonOTuTao(e, [po, so])).toEqual({ [po.key]: 'P3' })
    expect(gonOTuTao(e, null)).toBeNull()
  })
})
