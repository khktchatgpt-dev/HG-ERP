import { describe, expect, it } from 'vitest'
import {
  congTuan,
  docTuan,
  dungBang,
  thuHai,
  tongDonVi,
  tuanMoDau,
  type SlLanGhi,
} from './gd-san-luong'

const g = (ngay: string, qty: number, x: Partial<SlLanGhi> = {}): SlLanGhi => ({
  ngay,
  qty,
  cd: 'han',
  nguon: 'to',
  noi: 'Tổ Hàn',
  don_vi: 'cụm',
  lsx: { id: 'L', code: '02' },
  ma: 'A',
  cum: 'Chân',
  loi: 0,
  ...x,
})

describe('tuần', () => {
  it('thứ hai tới chủ nhật, qua cả năm mới', () => {
    expect(thuHai('2026-12-28')).toBe('2026-12-28')
    expect(thuHai('2026-12-27')).toBe('2026-12-21')
    expect(thuHai('2027-01-01')).toBe('2026-12-28')
  })
  it('địa chỉ sai hoặc tuần chưa tới thì bỏ qua', () => {
    expect(docTuan('2026-12-23', '2026-12-28')).toBe('2026-12-21')
    expect(docTuan('2026-02-31', '2026-12-28')).toBeNull()
    expect(docTuan('abc', '2026-12-28')).toBeNull()
    expect(docTuan('2027-01-05', '2026-12-28')).toBeNull()
  })
  it('đầu tuần chưa có sổ thì mở tuần gần nhất có sổ', () => {
    expect(tuanMoDau('2026-12-22', '2026-12-28')).toBe('2026-12-21')
    expect(tuanMoDau('2026-12-28', '2026-12-28')).toBe('2026-12-28')
    expect(tuanMoDau('2027-02-01', '2026-12-28')).toBe('2026-12-28')
    expect(tuanMoDau(null, '2026-12-28')).toBe('2026-12-28')
  })
})

describe('bảng một công đoạn', () => {
  const ds = [
    g('2026-12-21', 80),
    g('2026-12-21', 20, { cum: 'Giằng' }),
    g('2026-12-27', 5, { ma: 'B' }),
    g('2026-12-20', 40),
    g('2026-12-13', 999),
    g('2026-12-28', 999),
    g('2026-12-22', 7, { cd: 'phoi' }),
    g('2026-12-22', 3, { don_vi: 'chi tiết' }),
    g('2026-12-15', 9, { nguon: 'gc', noi: 'Đội A' }),
  ]
  const b = dungBang(ds, '2026-12-21', 'han')
  it('cộng đúng ô, đúng tuần; mã và cụm lớn trước', () => {
    expect(b[0]).toMatchObject({ noi: 'Tổ Hàn', don_vi: 'cụm', tong: 105, truoc: 40 })
    expect(b[0].ngay).toEqual([100, null, null, null, null, null, 5])
    expect(b[0].truoc_ngay).toEqual([null, null, null, null, null, null, 40])
    expect(b[0].ma.map((m) => [m.ma, m.tong])).toEqual([
      ['A', 100],
      ['B', 5],
    ])
    expect(b[0].ma[0].cum.map((c) => c.ten)).toEqual(['Chân', 'Giằng'])
  })
  it('khác đơn vị thì khác dòng, nơi chỉ có số tuần trước vẫn hiện', () => {
    expect(b.map((x) => [x.noi, x.don_vi, x.tong, x.truoc])).toEqual([
      ['Tổ Hàn', 'cụm', 105, 40],
      ['Tổ Hàn', 'chi tiết', 3, 0],
      ['Đội A', 'cụm', 0, 9],
    ])
    expect(tongDonVi(b)).toEqual([
      { don_vi: 'cụm', tong: 105, truoc: 49 },
      { don_vi: 'chi tiết', tong: 3, truoc: 0 },
    ])
  })
  it('ngày không ai ghi là trống, không phải 0', () => {
    expect(congTuan(b)).toEqual([100, 3, null, null, null, null, 5])
  })
})
