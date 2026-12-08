import { describe, expect, it } from 'vitest'
import { draftProblem, khoaVi, parseSo, scaleKg, type SdgLine } from './so-da-ghi'

const line = (p: Partial<SdgLine>): SdgLine => ({
  id: 'e1',
  doc_id: 'd1',
  lsx_id: 'l1',
  entry_date: '2026-11-13',
  team_id: 't-phoi',
  stage: 'phoi',
  component_id: 'c1',
  product_code: 'TB0299HG-AL',
  product_name: 'Bàn tròn GIGA',
  name: 'Chân',
  cluster: null,
  qty_per_unit: 4,
  dm_kg: 0.3758,
  sort: 0,
  needed: 108,
  done: 0,
  available: null,
  qty: 0,
  defect: 0,
  rework: 0,
  kg: null,
  worker: '',
  note: '',
  defect_code: null,
  defect_reason: '',
  created_by: 'u1',
  created_at: '2026-11-13T07:05:00Z',
  ...p,
})

describe('khoaVi', () => {
  const ctx = { meId: 'u1', canAll: false }
  it('lệnh đóng khoá trước mọi thứ', () => {
    expect(khoaVi(line({}), { lsx_closed: true }, ctx)).toContain('Lệnh đã đóng')
  })
  it('chỉ người ghi, trừ quản lý', () => {
    expect(khoaVi(line({ created_by: 'u2' }), null, ctx)).toContain('Chỉ người ghi')
    expect(khoaVi(line({ created_by: 'u2' }), null, { ...ctx, canAll: true })).toBeNull()
    expect(khoaVi(line({}), null, ctx)).toBeNull()
  })
})

describe('parseSo', () => {
  it('dấu chấm ngăn nghìn, dấu phẩy thập phân', () => {
    expect(parseSo('1.080')).toBe(1080)
    expect(parseSo('12.500,5')).toBe(12500.5)
    expect(parseSo('2,5')).toBe(2.5)
    expect(parseSo(' 74 ')).toBe(74)
    expect(parseSo('')).toBe(0)
    expect(parseSo('abc')).toBeNull()
  })
})

describe('draftProblem — cùng luật entryLineSchema', () => {
  const l = line({ qty: 84, defect: 0 })
  it('sửa số bình thường', () => {
    expect(draftProblem(l, { qty: '74' })).toBeNull()
  })
  it('không còn số nào thì bảo Xoá', () => {
    expect(draftProblem(l, { qty: '0' })?.msg).toContain('Xoá')
  })
  it('số âm / chữ bị chặn', () => {
    expect(draftProblem(l, { qty: '-1' })?.field).toBe('qty')
    expect(draftProblem(l, { defect: 'x' })?.field).toBe('defect')
  })
  it('thêm lỗi thì phải có lý do', () => {
    expect(draftProblem(l, { defect: '4' })).toMatchObject({ field: 'text' })
    expect(draftProblem(l, { defect: '4', text: 'cong vênh' })).toBeNull()
  })
  it('dòng có sẵn mã lý do, chỉ đổi số lỗi — vẫn lưu được', () => {
    expect(
      draftProblem(line({ qty: 70, defect: 4, defect_code: 'cong' }), { defect: '5' }),
    ).toBeNull()
  })
})

describe('scaleKg', () => {
  it('giữ tỉ lệ kg/cái', () => {
    expect(scaleKg(104.4, 84, 74, 1.2429)).toBe(91.97)
  })
  it('dòng chưa có kg thì tính từ ĐM', () => {
    expect(scaleKg(null, 0, 12, 1.4366)).toBe(17.24)
  })
  it('không có ĐM thì để trống', () => {
    expect(scaleKg(null, 10, 12, null)).toBeNull()
  })
})
