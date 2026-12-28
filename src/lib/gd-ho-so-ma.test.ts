import { describe, expect, it } from 'vitest'
import { dotGiao, kichThuoc, vatLieu } from './gd-ho-so-ma'

describe('thông tin sản phẩm của một mã', () => {
  it('kích thước thiếu một chiều là chưa khai', () => {
    expect(kichThuoc({ length_mm: 1000, width_mm: 2200, height_mm: 770 })).toBe(
      '1.000 × 2.200 × 770 mm',
    )
    expect(kichThuoc({ length_mm: 1000, width_mm: 0, height_mm: 770 })).toBeNull()
    expect(kichThuoc({ length_mm: 1000, width_mm: 5, height_mm: null })).toBeNull()
  })
  it('vật liệu: khung, chất liệu, rồi yêu cầu trên tờ lệnh; XX là chưa biết', () => {
    const p = { material: null, frame_material: 'XX', base_material: null }
    expect(vatLieu(p, [{}, null])).toEqual([])
    expect(vatLieu(null, [{ nem: '' }])).toEqual([])
    expect(
      vatLieu({ ...p, frame_material: 'AL' }, [
        { go: 'Acacia  FSC\nMàu 39', son: 'Đen cát' },
        { go: 'acacia FSC Màu 39', son: 'Trắng' },
      ]),
    ).toEqual([
      { ten: 'Khung', mo_ta: 'Nhôm' },
      { ten: 'Sơn', mo_ta: 'Đen cát; Trắng' },
      { ten: 'Gỗ', mo_ta: 'Acacia FSC Màu 39' },
    ])
    expect(vatLieu({ ...p, base_material: 'IR' }, [])[0].mo_ta).toBe('Sắt')
  })
  it('đợt giao gộp theo ngày, phần chưa có ngày đứng cuối', () => {
    expect(
      dotGiao([
        { ship_date: null, qty: 300 },
        { ship_date: '2026-11-25', qty: 280 },
        { ship_date: '2026-11-11', qty: '56' },
        { ship_date: '2026-11-25', qty: 20 },
        { ship_date: null, qty: 1380 },
      ]),
    ).toEqual([
      { ngay: '2026-11-11', sl: 56 },
      { ngay: '2026-11-25', sl: 300 },
      { ngay: null, sl: 1680 },
    ])
  })
})
