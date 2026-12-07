import { describe, expect, it } from 'vitest'
import {
  NHAN_DU_KHONG_TIEN,
  cauDu,
  duCuaPhieu,
  ghiChuDuKhongTien,
  laDongDuKhongTien,
  tachPhanDu,
} from './kho-nhan-du'

describe('tachPhanDu', () => {
  it('bóc phần dư thành dòng riêng ngay sau dòng gốc, kg ở lại dòng gốc', () => {
    const out = tachPhanDu(
      [{ po_line_id: 'a', qty: 207.5, qty2_actual: 210, note: 'cuộn 3' }],
      new Map([['a', 7.5]]),
    )
    expect(out).toEqual([
      { po_line_id: 'a', qty: 200, qty2_actual: 210, note: 'cuộn 3' },
      {
        po_line_id: 'a',
        qty: 7.5,
        qty_rejected: 0,
        qty2_actual: null,
        note: 'cuộn 3',
        du_khong_tien: true,
      },
    ])
  })

  it('bóc từ dòng ĐẠT trước dòng khu chờ, từ cuối lên; không đụng dòng đơn khác', () => {
    const out = tachPhanDu(
      [
        { po_line_id: 'a', qty: 3, stock_status: 'ok' },
        { po_line_id: 'a', qty: 4, stock_status: 'blocked' },
        { po_line_id: 'a', qty: 2, stock_status: 'ok' },
        { po_line_id: 'b', qty: 9 },
      ],
      new Map([['a', 4]]),
    )
    // Dòng đạt cuối (2) bóc trọn, rồi dòng đạt đầu bóc 2; dòng khoá giữ nguyên.
    expect(out.map((l) => [l.po_line_id, l.qty, !!l.du_khong_tien])).toEqual([
      ['a', 1, false],
      ['a', 2, true],
      ['a', 4, false],
      ['a', 2, true],
      ['b', 9, false],
    ])
  })

  it('dư lớn hơn phần đạt thì bóc hết phần đạt, không bóc SL QC loại', () => {
    const out = tachPhanDu(
      [{ po_line_id: 'a', qty: 2, qty_rejected: 5 }],
      new Map([['a', 6]]),
    )
    expect(out).toEqual([
      {
        po_line_id: 'a',
        qty: 2,
        qty_rejected: 5,
        qty2_actual: null,
        du_khong_tien: true,
      },
    ])
  })

  it('không có dư thì trả bản sao y nguyên', () => {
    const lines = [{ po_line_id: 'a', qty: 5 }]
    expect(tachPhanDu(lines, new Map())).toEqual(lines)
  })
})

describe('duCuaPhieu', () => {
  const dong = (id: string, qty: number, extra: Record<string, unknown> = {}) => ({
    id,
    po_line_id: 'a',
    qty,
    qty_ordered: 100,
    ...extra,
  })

  it('đơn nhiều đợt: còn phải nhận = đặt − đã nhận trước phiếu, dư so với số đó', () => {
    // Đặt 100, đợt 1 nhận 60, đợt 2 nhận 45 → còn 40, dư 5 (trước đây in "100 / 45").
    const r = duCuaPhieu([dong('x', 45)], new Map([['a', 60]]))
    expect(r.get('x')).toEqual({
      con: 40,
      du: 5,
      duKhongTien: false,
      laDuKhongTien: false,
    })
  })

  it('gộp mọi dòng cùng dòng đơn (gồm QC loại); chỉ dòng đầu mang số', () => {
    const r = duCuaPhieu(
      [
        dong('x', 90),
        dong('y', 5, { qty_rejected: 10 }),
        dong('z', 3, { note: ghiChuDuKhongTien(null) }),
      ],
      new Map(),
    )
    expect(r.get('x')).toEqual({
      con: 100,
      du: 8,
      duKhongTien: true,
      laDuKhongTien: false,
    })
    expect(r.get('y')).toEqual({
      con: null,
      du: 0,
      duKhongTien: true,
      laDuKhongTien: false,
    })
    expect(r.get('z')).toEqual({
      con: null,
      du: 0,
      duKhongTien: true,
      laDuKhongTien: true,
    })
  })

  it('đã nhận đủ từ trước: còn 0, cả phiếu là dư; không gắn đơn thì không có mục', () => {
    const r = duCuaPhieu(
      [dong('x', 7), { id: 'n', po_line_id: null, qty: 1, qty_ordered: null }],
      new Map([['a', 120]]),
    )
    expect(r.get('x')?.con).toBe(0)
    expect(r.get('x')?.du).toBe(7)
    expect(r.has('n')).toBe(false)
  })
})

describe('câu chữ', () => {
  it('cauDu nói rõ tính tiền hay không; không dư thì null', () => {
    const base = { con: 200, laDuKhongTien: false }
    expect(cauDu({ ...base, du: 7.5, duKhongTien: false }, 'kg')).toBe(
      'Dư 7,5 kg · tính tiền theo giá đơn',
    )
    expect(cauDu({ ...base, du: 5, duKhongTien: true }, 'Cái')).toBe(
      'Dư 5 Cái · NCC không tính tiền',
    )
    expect(cauDu({ ...base, du: 0, duKhongTien: false }, 'kg')).toBeNull()
  })

  it('dấu ghi chú giữ ghi chú cũ và nhận ra được', () => {
    expect(ghiChuDuKhongTien('cuộn 3')).toBe(`cuộn 3 · ${NHAN_DU_KHONG_TIEN}`)
    expect(laDongDuKhongTien(ghiChuDuKhongTien(null))).toBe(true)
    expect(laDongDuKhongTien('cuộn 3')).toBe(false)
  })
})
