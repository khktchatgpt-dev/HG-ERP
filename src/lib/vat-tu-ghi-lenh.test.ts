import { describe, expect, it } from 'vitest'
import { duocXoaGhiLenh, loiNoiDungGhi } from './vat-tu-ghi-lenh'

describe('loiNoiDungGhi', () => {
  it('trống, quá ngắn, quá dài đều bị chặn bằng câu nói cách gỡ', () => {
    expect(loiNoiDungGhi('   ', 'ghi chú')).toBe('Chưa gõ ghi chú.')
    expect(loiNoiDungGhi('ab', 'lý do')).toBe('Gõ lý do ít nhất 3 ký tự.')
    expect(loiNoiDungGhi('x'.repeat(1001), 'ghi chú')).toMatch(
      /Dài quá 1000 ký tự \(đang 1001\)/,
    )
  })
  it('đủ dài thì ghi được; khoảng trắng hai đầu không tính', () => {
    expect(loiNoiDungGhi('  NCC hẹn lại 05/01  ', 'ghi chú')).toBeNull()
    expect(loiNoiDungGhi('x'.repeat(1000), 'ghi chú')).toBeNull()
  })
})

describe('duocXoaGhiLenh', () => {
  const toi = { id: 'u1', admin: false }
  it('không có quyền ghi thì không xoá được gì', () => {
    expect(duocXoaGhiLenh({ loai: 'note', aiId: 'u1' }, toi, false)).toBe(false)
    expect(duocXoaGhiLenh({ loai: 'skip', aiId: 'u1' }, toi, false)).toBe(false)
  })
  it('ghi chú: chỉ người ghi hoặc quản trị', () => {
    expect(duocXoaGhiLenh({ loai: 'note', aiId: 'u1' }, toi, true)).toBe(true)
    expect(duocXoaGhiLenh({ loai: 'note', aiId: 'u2' }, toi, true)).toBe(false)
    expect(duocXoaGhiLenh({ loai: 'note', aiId: null }, toi, true)).toBe(false)
    expect(
      duocXoaGhiLenh({ loai: 'note', aiId: 'u2' }, { id: 'u1', admin: true }, true),
    ).toBe(true)
  })
  it('dấu không phải đặt: ai có quyền ghi cũng bỏ được', () => {
    expect(duocXoaGhiLenh({ loai: 'skip', aiId: 'u2' }, toi, true)).toBe(true)
  })
})
