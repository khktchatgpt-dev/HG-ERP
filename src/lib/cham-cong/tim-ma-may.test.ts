import { describe, expect, it } from 'vitest'
import { chuanSo, timMaMay, type MaMayVao } from './tim-ma-may'

const r = (p: Partial<MaMayVao> & { id: string; ma: string }): MaMayVao => ({
  may: '.203',
  ten: null,
  chu: null,
  ...p,
})

const PHUONG = { nvId: 'nv-p', hoTen: 'Hồ Hiệp Ý Phương' }

describe('chuanSo', () => {
  it('bỏ khoảng trắng và số 0 đầu, chữ thì bỏ', () => {
    expect(chuanSo(' 07049 ')).toBe('7049')
    expect(chuanSo('70a')).toBe('')
    expect(chuanSo('')).toBe('')
    expect(chuanSo(null)).toBe('')
  })
})

describe('timMaMay', () => {
  const rows = [
    r({ id: 'a', ma: '7049', ten: 'HO HIEP Y PHUONG' }),
    r({ id: 'b', may: '.201', ma: '07049', ten: 'NGUYEN VAN A', chu: { id: 'nv-x', code: '7049', hoTen: 'Nguyễn Văn A' } }),
    r({ id: 'c', ma: '7050', ten: 'Y PHUONG' }),
    r({ id: 'd', ma: '7051', ten: 'Y PHUONG', chu: { id: 'nv-y', code: '7051', hoTen: 'Trần Ý Phương' } }),
    r({ id: 'e', ma: '7052', ten: 'VAN HUNG' }),
  ]

  it('vụ 15/12: gõ 7049 ra mã ở mọi máy, kể cả mã đang của người khác', () => {
    const t = timMaMay(rows, { ...PHUONG, so: '7049' })
    expect(t.filter((x) => x.vi === 'so').map((x) => x.id)).toEqual(['b', 'a'])
  })

  it('không gõ số vẫn gợi ý mã CHƯA GHÉP có tên máy khớp đuôi họ tên', () => {
    const t = timMaMay(rows, PHUONG)
    expect(t.map((x) => [x.id, x.vi])).toEqual([
      ['a', 'ten'],
      ['c', 'ten'],
    ])
  })

  it('mã vừa khớp số vừa khớp tên chỉ bày một lần, theo số', () => {
    const t = timMaMay(rows, { ...PHUONG, so: '7049' })
    expect(t.filter((x) => x.id === 'a')).toEqual([expect.objectContaining({ vi: 'so' })])
  })

  it('bỏ mã đã là của chính người đang xem', () => {
    const cuaMinh = [r({ id: 'm', ma: '7049', chu: { id: 'nv-p', code: 'KCC-021', hoTen: 'x' } })]
    expect(timMaMay(cuaMinh, { ...PHUONG, so: '7049' })).toEqual([])
  })
})
