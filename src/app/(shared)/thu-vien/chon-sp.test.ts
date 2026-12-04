import { describe, expect, it } from 'vitest'
import { CHON_TOI_DA, boChonHoacThem, dangAn, themNhom } from './chon-sp'

describe('chọn SP để xuất', () => {
  it('bấm lần hai thì bỏ chọn', () => {
    const a = boChonHoacThem(new Set(), 'p1')
    expect([...a]).toEqual(['p1'])
    expect(boChonHoacThem(a, 'p1').size).toBe(0)
  })

  it('không vượt trần 500 khi chọn từng cái', () => {
    let s = new Set<string>()
    for (let i = 0; i < CHON_TOI_DA + 5; i++) s = boChonHoacThem(s, `p${i}`)
    expect(s.size).toBe(CHON_TOI_DA)
  })

  it('thêm cả nhóm: cộng dồn, không trùng, báo số bị bỏ qua vì trần', () => {
    const base = new Set(['a', 'b'])
    const r = themNhom(base, ['b', 'c'])
    expect([...r.chon].sort()).toEqual(['a', 'b', 'c'])
    expect(r.boQua).toBe(0)

    const day = new Set(Array.from({ length: CHON_TOI_DA }, (_, i) => `x${i}`))
    const r2 = themNhom(day, ['y1', 'y2'])
    expect(r2.chon.size).toBe(CHON_TOI_DA)
    expect(r2.boQua).toBe(2)
  })

  it('đếm SP đã chọn nhưng đang ẩn khỏi trang / bộ lọc', () => {
    expect(dangAn(new Set(['a', 'b', 'z']), ['a', 'b'])).toBe(1)
    expect(dangAn(new Set(), ['a'])).toBe(0)
  })
})
