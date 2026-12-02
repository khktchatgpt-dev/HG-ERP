import { describe, expect, it } from 'vitest'
import { docDanGia, dongMacDinh, lechGia, viSaoKhongSua, type DongNhapGia } from './kho-sua-gia'

const d = (p: Partial<DongNhapGia>): DongNhapGia => ({
  id: 'x',
  qty: 10,
  unit_cost: null,
  po_line_id: null,
  ngay: '2026-11-29',
  doc_id: null,
  doc_code: 'KK-2026-0008',
  doc_kind: 'stocktake',
  la_dao: false,
  ...p,
})

describe('viSaoKhongSua', () => {
  it('đơn mua / phiếu đảo / tháng đã chốt bị chặn kèm cách gỡ; dòng Kho ghi thì được', () => {
    expect(viSaoKhongSua(d({ po_line_id: 'l' }), null)).toMatch(/Cung ứng/)
    expect(viSaoKhongSua(d({ la_dao: true }), null)).toMatch(/phiếu gốc/)
    expect(viSaoKhongSua(d({}), '2026-11-30')).toMatch(/Tháng 11\/2026 đã chốt/)
    expect(viSaoKhongSua(d({}), '2026-10-31')).toBeNull()
  })
})

describe('dongMacDinh', () => {
  it('ưu tiên dòng thiếu giá, rồi dòng mới nhất; bỏ dòng không sửa được', () => {
    const ds = [
      d({ id: 'a', unit_cost: 100, ngay: '2026-12-01' }),
      d({ id: 'b', unit_cost: null, ngay: '2026-11-29' }),
      d({ id: 'c', po_line_id: 'l', unit_cost: null, ngay: '2026-12-02' }),
    ]
    expect(dongMacDinh(ds, null)?.id).toBe('b')
    expect(dongMacDinh([ds[0], ds[2]], null)?.id).toBe('a')
    expect(dongMacDinh([ds[2]], null)).toBeNull()
  })
})

describe('lechGia', () => {
  it('≥ 3 lần hoặc ≤ 1/3 thì cảnh báo, không tham chiếu thì thôi', () => {
    expect(lechGia(1590000, 159000)).toBe('gấp 10 lần giá tham chiếu')
    expect(lechGia(500, 159)).toBe('gấp 3,1 lần giá tham chiếu')
    expect(lechGia(30, 330)).toBe('chỉ bằng 1/11 giá tham chiếu')
    expect(lechGia(300, 330)).toBeNull()
    expect(lechGia(300, null)).toBeNull()
  })
})

describe('docDanGia', () => {
  it('mã + giá kiểu VN, cột bất kỳ; dòng không khớp trả riêng', () => {
    const r = docDanGia(
      'BB-0123\tBăng keo\t85.000\nden0040;12,5\nXYZ-1\t100\nGOI0003\t\n',
      ['BB-0123', 'DEN0040', 'GOI0003'],
    )
    expect([...r.gia]).toEqual([
      ['BB-0123', 85000],
      ['DEN0040', 12.5],
    ])
    expect(r.khongKhop).toEqual(['XYZ-1\t100', 'GOI0003'])
  })
})
