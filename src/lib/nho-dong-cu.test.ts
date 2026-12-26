import { describe, expect, it } from 'vitest'
import { gopDongCu, type DongCu } from './nho-dong-cu'

const dong = (ngay: string, o: Partial<DongCu>) =>
  ({ created_at: ngay, template: 'accessory', currency: 'VND', ...o }) as DongCu

describe('nhớ thông tin vật tư từ các đơn cũ', () => {
  it('ô nào đơn mới nhất để trống thì lấy của đơn trước nữa', () => {
    const r = gopDongCu(
      [dong('2026-10-01', { spec: '4x15', material_grade: 'Sắt' }), dong('2026-12-01', { material_grade: 'Inox', spec: ' ' })], // prettier-ignore
      'Con',
    )
    expect([r!.spec, r!.material_grade]).toEqual(['4x15', 'Inox'])
  })
  it('ba cạnh và giá lấy trọn cụm từ một dòng, không ghép hai đơn', () => {
    const r = gopDongCu(
      [
        dong('2026-12-01', { inner_l_mm: 500, unit_price: null }),
        dong('2026-11-01', { inner_l_mm: '100', inner_w_mm: '200', inner_h_mm: '30', unit_price: '62000', price_basis: 'unit2', template: 'metal_kg' }), // prettier-ignore
      ],
      'Tấm',
    )!
    expect([r.inner_l_mm, r.inner_w_mm, r.inner_h_mm]).toEqual([100, 200, 30])
    expect(r.gia).toMatchObject({ so: 62000, theo: 'unit2', template: 'metal_kg' })
  })
  it('dòng cũ đặt đơn vị khác thì không mượn giá, kg mỗi đơn vị, đóng gói', () => {
    const r = gopDongCu(
      [dong('2026-12-01', { line_unit: 'Kg', unit_price: 60000, weight_per_unit: 1, pack_size: 50, pack_unit: 'Bó', weight_per_m: 0.5 })], // prettier-ignore
      'Cây',
    )!
    expect([r.gia, r.weight_per_unit, r.pack_size, r.weight_per_m]).toEqual([null, null, null, 0.5]) // prettier-ignore
  })
  it('chưa từng mua → null', () => expect(gopDongCu([], 'Cái')).toBeNull())
})
