import { describe, expect, it } from 'vitest'
import { soTon } from './ton-khi-mua'

const k = {
  giu: { a: 30 },
  ve: { a: { qty: 5, eta: '2026-12-30', don: 'PO-1', soDon: 1 } },
}

describe('soTon', () => {
  it('khả dụng = tồn dùng được − phần lệnh khác giữ, có thể âm', () => {
    expect(soTon({ id: 'a', on_hand: 100, qty_ok: 80 }, k).khaDung).toBe(50)
    expect(soTon({ id: 'a', on_hand: 10 }, k).khaDung).toBe(-20)
    expect(soTon({ id: 'a', on_hand: 10 }, k).ve?.qty).toBe(5)
  })
  it('chưa có sổ kho khác tồn 0', () => {
    expect(soTon({ id: 'b', on_hand: null }, k)).toEqual({ ton: null, giu: 0, khaDung: null, ve: null }) // prettier-ignore
    expect(soTon({ id: 'b', on_hand: 0 }, k).khaDung).toBe(0)
  })
  it('số lẻ không lòi đuôi dấu phẩy động', () => {
    expect(soTon({ id: 'x', on_hand: 0.3 }, { giu: { x: 0.1 }, ve: {} }).khaDung).toBe(
      0.2,
    )
  })
})
