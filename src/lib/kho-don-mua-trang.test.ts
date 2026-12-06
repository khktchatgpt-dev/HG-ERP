import { describe, expect, it } from 'vitest'
import {
  duCuaDong,
  dungCotPhieu,
  lichSuDong,
  maGon,
  soDongCuaPhieu,
  type PhieuMeta,
  type PhieuVe,
} from './kho-don-mua-trang'

const docs: PhieuMeta[] = [
  { doc_id: 'd1', code: 'PNK-2026-0240', at: '2026-12-01', so_ncc: 'BB-1', nguoi_lap: 'NV Kho' }, // prettier-ignore
  { doc_id: 'd2', code: 'DCK-2026-0012', at: '2026-12-03', so_ncc: null, nguoi_lap: 'NV Kho' }, // prettier-ignore
  { doc_id: 'd3', code: 'PNK-2026-0250', at: '2026-12-04', so_ncc: null, nguoi_lap: 'An' }, // prettier-ignore
]
const batches: PhieuVe[] = [
  { date: '2026-12-03', doc_id: 'd2', doc_code: 'DCK-2026-0012', supplier_doc_no: null, by_line: { L1: { qty: 40, rejected: 0 } } }, // prettier-ignore
  { date: '2026-12-01', doc_id: 'd1', doc_code: 'PNK-2026-0240', supplier_doc_no: 'BB-1', by_line: { L1: { qty: 380, rejected: 0 }, L2: { qty: 2150, rejected: 0 } } }, // prettier-ignore
]

describe('dungCotPhieu', () => {
  it('xếp theo ngày, DCK là cột mở khoá, khu chờ gắn vào đúng phiếu', () => {
    const cot = dungCotPhieu(batches, { d1: { L1: 120 } }, docs)
    expect(cot.map((c) => c.code)).toEqual(['PNK-2026-0240', 'DCK-2026-0012'])
    expect(cot[1].mo_khoa).toBe(true)
    expect(cot[0].dong.L1).toEqual({ qty: 380, rejected: 0, khu_cho: 120 })
  })

  it('phiếu chỉ có hàng vào khu chờ vẫn thành cột', () => {
    const cot = dungCotPhieu(batches, { d3: { L1: 5 } }, docs)
    expect(cot.map((c) => c.code)).toContain('PNK-2026-0250')
    expect(cot.find((c) => c.doc_id === 'd3')!.dong.L1).toEqual({ qty: 0, rejected: 0, khu_cho: 5 }) // prettier-ignore
  })

  it('khu chờ của phiếu không còn hiệu lực (không có trong docs) bị bỏ', () => {
    const cot = dungCotPhieu(batches, { dao: { L1: 9 } }, docs)
    expect(cot).toHaveLength(2)
  })
})

describe('duCuaDong', () => {
  it('chỉ phần vượt đặt', () => {
    expect(duCuaDong(2000, 2150)).toBe(150)
    expect(duCuaDong(500, 420)).toBe(0)
    expect(duCuaDong(1.1, 1.1000000001)).toBe(0)
  })
})

describe('lichSuDong', () => {
  it('mỗi phiếu có dòng là một mốc, kèm số NCC và người ghi', () => {
    const cot = dungCotPhieu(batches, { d1: { L1: 120 } }, docs)
    const ls = lichSuDong('L1', cot, docs)
    expect(ls.map((m) => [m.code, m.qty, m.khu_cho, m.so_ncc, m.nguoi])).toEqual([
      ['PNK-2026-0240', 380, 120, 'BB-1', 'NV Kho'],
      ['DCK-2026-0012', 40, 0, null, 'NV Kho'],
    ])
    expect(lichSuDong('L2', cot, docs)).toHaveLength(1)
    expect(lichSuDong('L9', cot, docs)).toEqual([])
  })
})

describe('maGon · soDongCuaPhieu', () => {
  it('bỏ năm ở mã', () => {
    expect(maGon('PNK-2026-0173')).toBe('PNK-0173')
    expect(maGon('DCK-2026-0012')).toBe('DCK-0012')
    expect(maGon(null)).toBe('không phiếu')
  })
  it('đếm dòng theo phiếu', () => {
    const m = soDongCuaPhieu(dungCotPhieu(batches, {}, docs))
    expect(m.get('d1')).toBe(2)
    expect(m.get('d2')).toBe(1)
  })
})
