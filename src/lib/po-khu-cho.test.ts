import { describe, expect, it } from 'vitest'
import { chiaMoKhoa, khuChoTheoDong, truKhuCho } from './po-khu-cho'

describe('khuChoTheoDong — nhập blocked − xuất blocked theo dòng đơn', () => {
  it('nhận hỏng 3, trả NCC 1, mở khoá 1 → còn 1; dòng hết thì biến khỏi bản đồ', () => {
    const m = khuChoTheoDong([
      { po_line_id: 'l1', direction: 'in', qty: 3 },
      { po_line_id: 'l1', direction: 'out', qty: 1 },
      { po_line_id: 'l1', direction: 'out', qty: '1' },
      { po_line_id: 'l2', direction: 'in', qty: 2 },
      { po_line_id: 'l2', direction: 'out', qty: 2 },
      { po_line_id: null, direction: 'in', qty: 9 },
    ])
    expect([...m]).toEqual([['l1', 1]])
  })
})

describe('truKhuCho — hàng hỏng không tính là đã về', () => {
  const dong = {
    qty_ordered: 10,
    qty_received: 10,
    qty_missing: 0,
    qty_open: 0,
    closed_short_at: null,
  }
  it('nhận 10 trong đó 3 hỏng → đã về 7, còn chờ NCC giao bù 3', () => {
    expect(truKhuCho(dong, 3)).toMatchObject({
      qty_received: 7,
      qty_missing: 3,
      qty_open: 3,
      qty_khu_cho: 3,
    })
  })
  it('dòng đã chốt thiếu thì không còn chờ', () => {
    expect(truKhuCho({ ...dong, closed_short_at: '2026-12-06' }, 3).qty_open).toBe(0)
  })
  it('nhận dư rồi khoá phần dư → không ra số chờ âm', () => {
    expect(truKhuCho({ ...dong, qty_received: 12, qty_missing: -2 }, 2)).toMatchObject({
      qty_received: 10,
      qty_open: 0,
    })
  })
  it('không có khu chờ thì giữ nguyên', () => {
    expect(truKhuCho(dong, 0)).toEqual({ ...dong, qty_khu_cho: 0 })
  })
})

describe('chiaMoKhoa — mở khoá rút khỏi dòng đơn cũ trước', () => {
  it('chia qua hai dòng, phần dư không gắn dòng', () => {
    expect(
      chiaMoKhoa(
        [
          ['l1', 2],
          ['l2', 3],
        ],
        6,
      ),
    ).toEqual([
      { po_line_id: 'l1', qty: 2 },
      { po_line_id: 'l2', qty: 3 },
      { po_line_id: null, qty: 1 },
    ])
    expect(chiaMoKhoa([], 4)).toEqual([{ po_line_id: null, qty: 4 }])
  })
})
