import { describe, expect, it } from 'vitest'
import { quyCachChiTiet } from './quy-cach-chi-tiet'

const c = (o: Partial<Parameters<typeof quyCachChiTiet>[0]>) => ({
  material_type: null,
  spec_width_mm: null,
  spec_thickness_mm: null,
  wall_thickness_mm: null,
  spec_length_mm: null,
  ...o,
})

describe('quyCachChiTiet', () => {
  it('đủ: vật liệu · rộng×dày×thành · dài', () => {
    expect(
      quyCachChiTiet(
        c({
          material_type: 'Sắt',
          spec_width_mm: 20,
          spec_thickness_mm: 20,
          wall_thickness_mm: 1,
          spec_length_mm: 520,
        }),
      ),
    ).toBe('Sắt · 20×20×1 · 520')
  })
  it('thiếu phần nào bỏ phần đó; số lẻ giữ 2 chữ số', () => {
    expect(quyCachChiTiet(c({ spec_width_mm: 40, spec_length_mm: 640.125 }))).toBe(
      '40 · 640.13',
    )
    expect(quyCachChiTiet(c({ material_type: '  ' }))).toBeNull()
  })
})
