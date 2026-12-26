import { describe, expect, it } from 'vitest'
import { boDauNghin, laDvtDem } from './o-so'

describe('ô số của lưới dòng hàng', () => {
  it('dấu chấm hàng nghìn như lưới đang bày', () => {
    expect(boDauNghin('1.509')).toBe('1509')
    expect(boDauNghin('1.234.500')).toBe('1234500')
    expect(boDauNghin('1 509')).toBe('1509')
  })
  it('số lẻ thật thì giữ nguyên', () => {
    for (const s of ['0.125', '0,125', '17.5', '17,5', '1509', '1509.25', ''])
      expect(boDauNghin(s)).toBe(s)
  })
  it('chỉ đơn vị đếm chiếc mới đọc theo hàng nghìn', () => {
    expect(['Cái', 'Bộ', 'cây', 'Tấm'].every(laDvtDem)).toBe(true)
    expect(['Kg', 'm²', 'M', 'lít', ''].some(laDvtDem)).toBe(false)
  })
})
