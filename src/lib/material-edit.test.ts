import { describe, expect, it } from 'vitest'
import { barLengthFromName, doiDonViKho, saveBlockReason } from './material-edit'

describe('barLengthFromName', () => {
  it('ca thật SAT1231: “…15.9x0.6x6m” → 6', () => {
    expect(barLengthFromName('Thép ống kẽm phi 15.9x0.6x6m')).toBe(6)
  })
  it('“cây 5.8 m”, “(cây 6m)” đều đọc được', () => {
    expect(barLengthFromName('Nhôm hộp 25x50 cây 5.8 m')).toBe(5.8)
    expect(barLengthFromName('Sắt vuông 20x20x1 (cây 6m)')).toBe(6)
  })
  it('không nhận mm, m2, số ngoài khoảng cây thật', () => {
    expect(barLengthFromName('Kính 5mm')).toBeNull()
    expect(barLengthFromName('Tôn 2m2')).toBeNull()
    expect(barLengthFromName('Dây 100m')).toBeNull()
    expect(barLengthFromName('Thẻ treo 8x12cm')).toBeNull()
  })
})

describe('saveBlockReason', () => {
  const ok = { name: 'Thép', unit: 'Cây', unitUnconfirmed: false, baremUnconfirmed: false, kgOffPct: null, clearedUnconfirmed: [] } // prettier-ignore
  it('đủ điều kiện → null', () => {
    expect(saveBlockReason(ok)).toBeNull()
  })
  it('thiếu tên nói trước mọi thứ khác', () => {
    expect(saveBlockReason({ ...ok, name: ' ', baremUnconfirmed: true })).toBe(
      'thiếu tên vật tư',
    )
  })
  it('barem lệch nói rõ % (2,39 so với 0,2298 → 940%)', () => {
    expect(
      saveBlockReason({ ...ok, baremUnconfirmed: true, kgOffPct: 2.39 / 0.2298 - 1 }),
    ).toContain('940%')
  })
  it('đổi nhóm liệt kê ô sẽ xoá', () => {
    expect(saveBlockReason({ ...ok, clearedUnconfirmed: ['kg/m', 'Dài cây (m)'] })).toBe(
      'đổi nhóm sẽ xoá kg/m, Dài cây (m) — xác nhận xoá',
    )
  })
})

describe('doiDonViKho', () => {
  it('có sổ kho → phải xác nhận, nói số cũ giữ nguyên', () => {
    const r = doiDonViKho('Con', 'Kg', { stock: 6, po: 2 }, { quyDoi: false })
    expect(r?.canXacNhan).toBe(true)
    expect(r?.cau).toContain('6 dòng sổ kho và 2 dòng đơn mua')
    expect(r?.cau).toContain('5 Con thành 5 Kg')
  })
  it('chỉ có đơn mua → nhắc, không chặn', () => {
    expect(doiDonViKho('Con', 'Kg', { stock: 0, po: 1 }, { quyDoi: false })?.canXacNhan).toBe(false) // prettier-ignore
  })
  it('chưa đếm được → coi như có sổ, phải xác nhận', () => {
    expect(doiDonViKho('Con', 'Kg', null, { quyDoi: false })?.canXacNhan).toBe(true)
  })
  it('chưa dùng ở đâu → im; có số quy đổi thì nhắc khai lại', () => {
    expect(doiDonViKho('Con', 'Kg', { stock: 0, po: 0 }, { quyDoi: false })).toBeNull()
    expect(doiDonViKho('Con', 'Kg', { stock: 0, po: 0 }, { quyDoi: true })?.cau).toContain('khai lại') // prettier-ignore
  })
  it('chưa xác nhận thì chưa lưu được', () => {
    expect(
      saveBlockReason({ name: 'LĐN', unit: 'Kg', unitUnconfirmed: false, unitChangeUnconfirmed: true, baremUnconfirmed: false, kgOffPct: null, clearedUnconfirmed: [] }), // prettier-ignore
    ).toContain('đã có sổ kho')
  })
})
