import { describe, expect, it } from 'vitest'
import {
  dangSuaCuaPhieu,
  sinhChenh,
  tachNhan,
  vuongCach,
  vuongNhan,
  type DongNhan,
} from './pgt-nhan'
import { totalKey, transferTotals } from './wip-numbers'

const d = (o: Partial<DongNhan>): DongNhan => ({
  id: 'a',
  name: 'Thanh dọc mê',
  qty: 1000,
  dat: 1000,
  loi: 0,
  ly_do_loi: null,
  ghi_chu: null,
  ...o,
})

describe('tachNhan — Thiếu / Thừa tự tính', () => {
  it('đủ', () =>
    expect(tachNhan({ qty: 500, dat: 500, loi: 0 })).toEqual({ thieu: 0, thua: 0 }))
  it('lỗi + thiếu', () =>
    expect(tachNhan({ qty: 1000, dat: 970, loi: 12 })).toEqual({ thieu: 18, thua: 0 }))
  it('thừa', () =>
    expect(tachNhan({ qty: 100, dat: 103, loi: 2 })).toEqual({ thieu: 0, thua: 5 }))
})

describe('vuongNhan — chặn xác nhận (Q7)', () => {
  it('phiếu đủ không vướng', () => expect(vuongNhan([d({})])).toEqual([]))
  it('lỗi chưa lý do → chỉ ô lý do', () => {
    const v = vuongNhan([d({ dat: 988, loi: 12 })])
    expect(v[0]).toMatchObject({ id: 'a', o: 'ly_do' })
  })
  it('lỗi "khác" bắt ghi chú', () =>
    expect(vuongNhan([d({ dat: 988, loi: 12, ly_do_loi: 'khac' })])[0].o).toBe('ghi_chu'))
  it('thừa bắt ghi chú, thiếu thì không', () => {
    expect(vuongNhan([d({ dat: 1005 })])[0].o).toBe('ghi_chu')
    expect(vuongNhan([d({ dat: 980 })])).toEqual([])
  })
})

describe('sinhChenh', () => {
  it('một dòng sinh Lỗi + Thiếu', () =>
    expect(sinhChenh([d({ dat: 970, loi: 12 })])).toEqual([
      { transfer_id: 'a', kind: 'loi', qty: 12 },
      { transfer_id: 'a', kind: 'thieu', qty: 18 },
    ]))
  it('đủ thì không sinh', () => expect(sinhChenh([d({})])).toEqual([]))
})

describe('vuongCach', () => {
  it('giao bù chỉ cho Thiếu', () => {
    expect(vuongCach('loi', 'giao_bu')).toBeTruthy()
    expect(vuongCach('thieu', 'giao_bu')).toBeNull()
    expect(vuongCach('thieu', 'tra_sua')).toBeTruthy()
    expect(vuongCach('thua', 'chap_nhan')).toBeNull()
    expect(vuongCach('loi', 'phe')).toBeNull()
  })
  it('đang sửa không âm', () => expect(dangSuaCuaPhieu(12, 15)).toBe(0))
})

describe('transferTotals — nhận tách, phiếu trả lỗi, phiếu bù (B2–B4)', () => {
  const goc = {
    id: 'G',
    from_stage: 'phoi',
    to_stage: 'han',
    status: 'da_nhan',
    reverses_doc_id: null,
  } as const
  it('khả dụng tổ sau = Đạt; đã giao = Giao', () => {
    const t = transferTotals(
      [goc],
      [{ doc_id: 'G', component_id: 'c', qty: 1000, received_qty: 988, defect_qty: 12 }],
    )
    expect(t.get(totalKey('c', 'phoi'))!.shipped).toBe(1000)
    expect(t.get(totalKey('c', 'han'))!.received).toBe(988)
  })
  it('thừa: đã giao = đạt + lỗi', () => {
    const t = transferTotals(
      [goc],
      [{ doc_id: 'G', component_id: 'c', qty: 100, received_qty: 105, defect_qty: 0 }],
    )
    expect(t.get(totalKey('c', 'phoi'))!.shipped).toBe(105)
  })
  it('trả lỗi rồi giao lại: đã giao về như cũ, đã nhận cộng phần sửa', () => {
    const ptl = {
      id: 'P',
      from_stage: 'han',
      to_stage: 'phoi',
      status: 'da_nhan',
      reverses_doc_id: null,
      kind: 'tra_loi',
    } as const
    const lai = {
      id: 'L',
      from_stage: 'phoi',
      to_stage: 'han',
      status: 'da_nhan',
      reverses_doc_id: null,
      repair_doc_id: 'P',
    } as const
    const t = transferTotals(
      [goc, ptl, lai],
      [
        { doc_id: 'G', component_id: 'c', qty: 1000, received_qty: 988, defect_qty: 12 },
        { doc_id: 'P', component_id: 'c', qty: 12, received_qty: 12 },
        { doc_id: 'L', component_id: 'c', qty: 12, received_qty: 12 },
      ],
    )
    expect(t.get(totalKey('c', 'phoi'))!.shipped).toBe(1000)
    expect(t.get(totalKey('c', 'phoi'))!.dang_sua).toBe(0)
    expect(t.get(totalKey('c', 'han'))!.received).toBe(1000)
  })
  it('trả lỗi chưa giao lại: đang sửa 12 ở tổ giao, đã giao trừ 12', () => {
    const ptl = {
      id: 'P',
      from_stage: 'han',
      to_stage: 'phoi',
      status: 'da_nhan',
      reverses_doc_id: null,
      kind: 'tra_loi',
    } as const
    const t = transferTotals(
      [goc, ptl],
      [
        { doc_id: 'G', component_id: 'c', qty: 1000, received_qty: 988, defect_qty: 12 },
        { doc_id: 'P', component_id: 'c', qty: 12, received_qty: 12 },
      ],
    )
    expect(t.get(totalKey('c', 'phoi'))).toMatchObject({
      shipped: 988,
      dang_sua: 12,
      delivered: 988,
    })
  })
  it('phiếu bù cho Thiếu chỉ cộng đã nhận', () => {
    const bu = {
      id: 'B',
      from_stage: 'phoi',
      to_stage: 'han',
      status: 'da_nhan',
      reverses_doc_id: null,
      diff_id: 'x',
    } as const
    const t = transferTotals(
      [goc, bu],
      [
        { doc_id: 'G', component_id: 'c', qty: 1000, received_qty: 980 },
        { doc_id: 'B', component_id: 'c', qty: 20, received_qty: 20 },
      ],
    )
    expect(t.get(totalKey('c', 'phoi'))!.shipped).toBe(1000)
    expect(t.get(totalKey('c', 'han'))!.received).toBe(1000)
  })
})
