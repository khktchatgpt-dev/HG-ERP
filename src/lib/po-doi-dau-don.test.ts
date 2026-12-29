import { describe, expect, it } from 'vitest'
import { cauDoiDauDon, chanDoi, chiaTheoLenhMoi, heSoTien, KHONG_VUONG } from './po-doi-dau-don' // prettier-ignore

describe('chanDoi', () => {
  it('đơn chưa vướng gì: đổi được cả ba', () => {
    for (const o of ['ncc', 'mau', 'tien'] as const)
      expect(chanDoi(o, KHONG_VUONG)).toBeNull()
  })
  it('có hàng về: khoá mẫu và loại tiền, nhà cung cấp vẫn đổi được', () => {
    const r = { ...KHONG_VUONG, dongCoHang: ['a'] }
    expect(chanDoi('mau', r)).toContain('hàng về')
    expect(chanDoi('tien', r)).toContain('hàng về')
    expect(chanDoi('ncc', r)).toBeNull()
  })
  it('có hoá đơn hoặc thanh toán: khoá nhà cung cấp', () => {
    expect(chanDoi('ncc', { ...KHONG_VUONG, coHoaDon: true })).toContain('hoá đơn')
    expect(chanDoi('ncc', { ...KHONG_VUONG, coThanhToan: true })).toContain('thanh toán')
  })
})

it('heSoTien đưa tiền cũ về loại tiền mới, thiếu tỷ giá thì null', () => {
  const vnd = { currency: 'VND', fx_rate: null }
  const usd = { currency: 'USD', fx_rate: 25000 }
  expect(heSoTien(usd, { ...usd, fx_rate: 26000 })).toBe(1)
  expect(heSoTien(usd, vnd)).toBe(25000)
  expect(heSoTien(vnd, usd)).toBeCloseTo(1 / 25000)
  expect(heSoTien(vnd, { currency: 'USD', fx_rate: null })).toBeNull()
})

describe('chiaTheoLenhMoi', () => {
  const c = [
    { production_order_id: 'A', qty: 6 },
    { production_order_id: 'B', qty: 4 },
  ]
  it('thay A bằng C: phần của A sang C', () => {
    expect(chiaTheoLenhMoi(c, ['A', 'B'], ['C', 'B'])).toEqual([
      { production_order_id: 'C', qty: 6 },
      { production_order_id: 'B', qty: 4 },
    ])
  })
  it('chỉ thêm lệnh: giữ nguyên; bớt một lệnh trong ba: về chưa chia', () => {
    expect(chiaTheoLenhMoi(c, ['A', 'B'], ['A', 'B', 'C'])).toEqual(c)
    expect(chiaTheoLenhMoi(c, ['A', 'B', 'C'], ['B', 'C'])).toEqual([])
  })
  it('còn một lệnh thì không chia nữa', () => {
    expect(chiaTheoLenhMoi(c, ['A', 'B'], ['A'])).toEqual([])
  })
})

it('cauDoiDauDon bỏ qua khoá lạ', () => {
  expect(
    cauDoiDauDon({ ty_gia: [25400, 25720], cho_viec: ['L1', 'L2'], la: [1, 2] }),
  ).toEqual(['Tỷ giá: 25.400 → 25.720', 'Cho việc: L1 → L2'])
})
