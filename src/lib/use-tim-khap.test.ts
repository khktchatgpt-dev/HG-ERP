// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { chonKhiTim, useTimKhap } from './use-tim-khap'

describe('chonKhiTim', () => {
  it('ô tìm trống → chỗ đang đứng', () => {
    expect(chonKhiTim('', null, 'all', 'chua_ve')).toBe('chua_ve')
    expect(chonKhiTim('   ', 'du', 'all', 'chua_ve')).toBe('chua_ve')
  })
  it('đang tìm, chưa chọn gì → Tất cả', () => {
    expect(chonKhiTim('PO-0370', null, 'all', 'chua_ve')).toBe('all')
  })
  it('đang tìm, đã thu hẹp → chỗ vừa chọn', () => {
    expect(chonKhiTim('PO-0370', 'du', 'all', 'chua_ve')).toBe('du')
  })
})

describe('useTimKhap', () => {
  function dung(q0: string, dangDung0 = 'overdue') {
    let dangDung = dangDung0
    const dat = (v: string) => {
      dangDung = v
    }
    const h = renderHook(({ q }) => useTimKhap(q, dangDung, dat, 'tat_ca'), {
      initialProps: { q: q0 },
    })
    return { h, dangDung: () => dangDung }
  }

  it('gõ tìm → Tất cả; thu hẹp trong lượt tìm không đổi chỗ đang đứng; xoá → về chỗ cũ', () => {
    const { h, dangDung } = dung('')
    expect(h.result.current[0]).toBe('overdue')
    h.rerender({ q: 'PO-2026-0115' })
    expect(h.result.current[0]).toBe('tat_ca')
    act(() => h.result.current[1]('week'))
    expect(h.result.current[0]).toBe('week')
    expect(dangDung()).toBe('overdue')
    h.rerender({ q: '' })
    expect(h.result.current[0]).toBe('overdue')
    // Lượt tìm mới lại bắt đầu ở Tất cả, không nhớ ô đã thu hẹp lần trước.
    h.rerender({ q: 'PO' })
    expect(h.result.current[0]).toBe('tat_ca')
  })

  it('không tìm thì hàm chọn là setter gốc của màn', () => {
    const { h, dangDung } = dung('')
    act(() => h.result.current[1]('today'))
    expect(dangDung()).toBe('today')
  })

  it('mở màn với từ khoá sẵn (từ "Tìm trong mọi đơn →") → Tất cả', () => {
    const { h } = dung('xốp D16')
    expect(h.result.current[0]).toBe('tat_ca')
  })
})
