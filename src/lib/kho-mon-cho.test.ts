import { describe, expect, it } from 'vitest'
import { soDonCuaMon, timMon, type MonCho } from './kho-mon-cho'

const mon = (p: Partial<MonCho> & Pick<MonCho, 'id'>): MonCho => ({
  po_id: 'po-' + p.id,
  po_code: 'PO-2026-0' + p.id,
  ncc: 'Công ty TNHH An Bình',
  lsx_code: null,
  material_id: 'vt1',
  ma: 'XOP0001',
  ten: 'Xốp D8 - 8kg',
  dvt: 'Tấm',
  quy_cach: '1000*800*50mm',
  ghi_chu: null,
  con: 10,
  hen: null,
  cho_xac_nhan: false,
  ...p,
})
const ids = (ms: MonCho[]) => ms.map((m) => m.id)

describe('timMon', () => {
  const ds = [
    mon({ id: '1' }),
    mon({ id: '2', quy_cach: '1200*600*50mm' }),
    mon({ id: '3', ncc: 'Mút Xốp Miền Trung' }),
  ]
  it('NCC + tên + quy cách, gõ không dấu', () => {
    expect(ids(timMon(ds, 'an binh xop 1000'))).toEqual(['1'])
  })
  it('kích thước viết kiểu nào cũng ra', () => {
    for (const q of ['1000*800', '1000x800', '1000 × 800', '1000 X 800'])
      expect(ids(timMon(ds, q)).sort()).toEqual(['1', '3'])
  })
  it('số không khớp giữa con số khác', () => {
    expect(timMon(ds, '00x800')).toEqual([])
  })
  it('lọc đúng nhà cung cấp', () => {
    expect(ids(timMon(ds, '', 'Mút Xốp Miền Trung'))).toEqual(['3'])
  })
  it('món chỉ khớp nhờ ghi chú đứng sau', () => {
    const a = mon({ id: '1', ncc: 'A', ten: 'Bao', quy_cach: null, ghi_chu: '625 bàn' })
    const b = mon({ id: '2', ncc: 'B', ten: 'Bao 625', quy_cach: null })
    expect(ids(timMon([a, b], 'bao 625'))).toEqual(['2', '1'])
  })
  it('cùng món ở nhiều đơn: hẹn sớm trước, chưa hẹn sau cùng', () => {
    const c = [
      mon({ id: '1' }),
      mon({ id: '2', hen: '2027-01-09' }),
      mon({ id: '3', hen: '2027-01-02' }),
    ]
    expect(ids(timMon(c, 'xop'))).toEqual(['3', '2', '1'])
  })
})

it('soDonCuaMon đếm ĐƠN, không đếm dòng, và không gộp khác NCC', () => {
  const a = mon({ id: '1', po_id: 'p1' })
  const b = mon({ id: '2', po_id: 'p1' })
  const c = mon({ id: '3', po_id: 'p2' })
  const d = mon({ id: '4', po_id: 'p3', ncc: 'Khác' })
  expect(soDonCuaMon([a, b])(a)).toBe(1)
  const dem = soDonCuaMon([a, b, c, d])
  expect(dem(a)).toBe(2)
  expect(dem(d)).toBe(1)
})
