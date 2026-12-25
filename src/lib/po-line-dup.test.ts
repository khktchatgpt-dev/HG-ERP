import { describe, expect, it } from 'vitest'
import { duplicateLinePairs, duplicateLinesMessage, poLineDupKey } from './po-line-dup'

const A = '11111111-1111-1111-1111-111111111111'
const B = '22222222-2222-2222-2222-222222222222'

describe('duplicateLinePairs — trùng dòng đơn mua', () => {
  it('cùng cây nhôm, KHÁC chiều dài cắt → không trùng (PO-2026-0114, hộp 25x50 mềm 6 dòng)', () => {
    const lines = [5.1, 5.3, 5.5, 5.8, 5.9, 6].map((len) => ({
      material_id: A,
      spec: 'Hộp 25x50 mềm T1.2',
      bar_length_m: len,
    }))
    expect(duplicateLinePairs(lines)).toEqual([])
  })

  it('cùng mã, cùng quy cách, cùng chiều dài → trùng thật', () => {
    const lines = [
      { material_id: A, spec: 'Hộp 20x40', bar_length_m: 6 },
      { material_id: B, spec: 'x', bar_length_m: 6 },
      { material_id: A, spec: ' hộp  20X40 ', bar_length_m: '6' },
    ]
    expect(duplicateLinePairs(lines)).toEqual([[0, 2]])
  })

  it('cùng mã, cùng chiều dài nhưng KHÁC quy cách → không trùng', () => {
    expect(
      duplicateLinePairs([
        { material_id: A, spec: 'mềm', bar_length_m: 6 },
        { material_id: A, spec: 'cứng', bar_length_m: 6 },
      ]),
    ).toEqual([])
  })

  it('không khai chiều dài (vít, bao bì) cùng mã → vẫn trùng như trước', () => {
    expect(
      duplicateLinePairs([{ material_id: A }, { material_id: A, bar_length_m: '' }]),
    ).toEqual([[0, 1]])
  })

  it('khác cột phòng tự tạo (Số PO) → không trùng; ô trống coi như không có', () => {
    const l = (extra?: Record<string, string | number>) => ({ material_id: A, extra })
    expect(duplicateLinePairs([l({ u_aaaa: 'P1' }), l({ u_aaaa: 'P2' }), l()])).toEqual(
      [],
    )
    expect(duplicateLinePairs([l({ u_aaaa: '', u_bbbb: 2 }), l({ u_bbbb: 2 })])).toEqual([[0, 1]]) // prettier-ignore
  })

  it('dòng tự do (không vật tư) không xét', () => {
    expect(duplicateLinePairs([{ material_id: null }, { material_id: null }])).toEqual([])
    expect(poLineDupKey({ material_id: null })).toBeNull()
  })

  it('dòng thứ ba trùng thì trỏ về dòng đầu tiên, câu báo đánh số từ 1', () => {
    const pairs = duplicateLinePairs([
      { material_id: A },
      { material_id: A },
      { material_id: A },
    ])
    expect(pairs).toEqual([
      [0, 1],
      [0, 2],
    ])
    expect(duplicateLinesMessage(pairs)).toBe(
      'Dòng 2 trùng dòng 1, Dòng 3 trùng dòng 1: giống hệt nhau (cùng mã, quy cách, chiều dài, ghi chú, mã SP, thuộc SP)',
    )
    expect(duplicateLinesMessage([])).toBeNull()
  })
})

describe('duplicateLinePairs — chỉ GIỐNG HỆT mới là trùng (07/10/2026)', () => {
  const A = 'mat-a'
  it('cùng mã khác ghi chú / mã SP / lọt lòng / khuôn → không trùng', () => {
    expect(duplicateLinePairs([{ material_id: A, note: 'bàn tròn' }, { material_id: A, note: 'bàn chữ nhật' }])).toEqual([]) // prettier-ignore
    expect(duplicateLinePairs([{ material_id: A, product_code: '21610-217' }, { material_id: A, product_code: '21610-218' }])).toEqual([]) // prettier-ignore
    expect(duplicateLinePairs([{ material_id: A, inner_l_mm: 600 }, { material_id: A, inner_l_mm: 620 }])).toEqual([]) // prettier-ignore
    expect(duplicateLinePairs([{ material_id: A, die_code: 'K1' }, { material_id: A, die_code: 'K2' }])).toEqual([]) // prettier-ignore
  })
  it('giống hệt (kể cả ghi chú viết hoa/thường, khoảng trắng) → trùng', () => {
    expect(duplicateLinePairs([{ material_id: A, note: 'Bàn tròn', spec: 'M8' }, { material_id: A, note: ' bàn  tròn ', spec: 'm8' }])).toEqual([[0, 1]]) // prettier-ignore
  })
})

describe('trùng dòng — thuộc SP (14/12/2026)', () => {
  it('cùng vật tư, khác Thuộc SP → không trùng; cùng SP → trùng', () => {
    const a = { material_id: 'm1', spec: 'x', for_product: 'Imani - T1' }
    expect(duplicateLinePairs([a, { ...a, for_product: 'Imani - T2' }])).toEqual([])
    expect(duplicateLinePairs([a, { ...a, for_product: ' imani -  t1 ' }])).toEqual([
      [0, 1],
    ])
  })
})
