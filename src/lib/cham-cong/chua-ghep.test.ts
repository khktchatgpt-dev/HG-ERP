import { describe, expect, it } from 'vitest'
import { NHOM_CHUA_GHEP, dongChuaGhep, nhanSuChuaGhep } from './chua-ghep'

const d = (ngay: string, ma: string, ten: string, gio: string[], daGhep = false) => ({ ngay, ma, ten, daGhep, luot: gio.map((g) => ({ gio: g })), soLuotTho: gio.length }) // prettier-ignore
const D = [
  d('2026-12-28', '5', 'Đỗ Văn Cũ', ['07:00'], true),
  // ID 5 trên máy mới là người khác với nhân viên mã 5: phải vào file, không trộn giờ.
  d('2026-12-28', '5', 'Le Thi Xuan Binh', ['16:03']),
  d('2026-12-28', '5', 'Le Thi Xuan Binh', ['06:58']),
  d('2026-12-29', '5', 'Le Thi Xuan Binh', ['07:01']),
  d('2026-12-29', '53', 'Pham Thi Hai', ['07:02']),
  d('2026-12-16', '53', 'THI BA', ['08:37']),
  d('2026-12-16', '89', '', ['08:00']),
]

describe('mã máy chưa có hồ sơ', () => {
  const r = dongChuaGhep(D)
  it('bỏ dòng đã ghép; mã tạm "ID n" không đụng mã nhân viên cùng số', () => {
    expect(r.every((x) => x.daGhep && x.ma.startsWith('ID '))).toBe(true)
  })
  it('vào ở máy này, ra ở máy kia cùng ngày → một dòng, lượt theo giờ', () => {
    const x = r.filter((y) => y.ma === 'ID 5' && y.ngay === '2026-12-28')
    expect(x).toHaveLength(1)
    expect(x[0].luot.map((l) => l.gio)).toEqual(['06:58', '16:03'])
    expect(x[0].soLuotTho).toBe(2)
  })
  it('một số mang hai tên là hai người', () => {
    expect(nhanSuChuaGhep(r)).toEqual([
      { ma: 'ID 5', ten: 'Le Thi Xuan Binh', boPhan: NHOM_CHUA_GHEP },
      { ma: 'ID 53 PHAM THI HAI', ten: 'Pham Thi Hai', boPhan: NHOM_CHUA_GHEP }, // prettier-ignore
      { ma: 'ID 53 THI BA', ten: 'THI BA', boPhan: NHOM_CHUA_GHEP },
      { ma: 'ID 89', ten: '(máy không ghi tên)', boPhan: NHOM_CHUA_GHEP },
    ])
  })
  it('không có mã nào chưa ghép → rỗng', () => {
    expect(nhanSuChuaGhep(dongChuaGhep(D.slice(0, 1)))).toEqual([])
  })
})
