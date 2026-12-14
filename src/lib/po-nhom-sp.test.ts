import { describe, expect, it } from 'vitest'

import { dongTheoThuTuIn, nhomTheoSp } from './po-nhom-sp'

const d = (id: string, sp: string | null, dh: number | null = null) => ({
  id,
  for_product: sp,
  qty_demand: dh,
})

describe('nhomTheoSp', () => {
  it('đơn chưa ghi SP hoặc chỉ một SP: không gom', () => {
    expect(nhomTheoSp([d('a', null), d('b', null)])).toBeNull()
    expect(nhomTheoSp([d('a', 'Arm Chair'), d('b', ' arm  chair ')])).toBeNull()
  })

  it('≥ 2 SP: nhóm theo lần xuất hiện đầu, dòng không ghi về "Khác" cuối', () => {
    const g = nhomTheoSp([
      d('1', 'Arm Chair', 85),
      d('2', 'Syrid Middle', 36),
      d('3', null),
      d('4', 'arm chair', 85),
    ])!
    expect(g.map((x) => [x.ten, x.dong.map((l) => l.id)])).toEqual([
      ['Arm Chair', ['1', '4']],
      ['Syrid Middle', ['2']],
      [null, ['3']],
    ])
    expect(g[0].slDonHang).toBe(85)
  })

  it('SL đơn hàng lệch giữa các dòng thì không bày', () => {
    const g = nhomTheoSp([d('1', 'A', 10), d('2', 'A', 20), d('3', 'B', null)])!
    expect(g[0].slDonHang).toBeNull()
    expect(g[1].slDonHang).toBeNull()
  })

  it('thứ tự in = nối các nhóm; không gom thì giữ nguyên', () => {
    expect(
      dongTheoThuTuIn([d('1', 'A'), d('2', 'B'), d('3', 'A')]).map((l) => l.id),
    ).toEqual(['1', '3', '2'])
    expect(dongTheoThuTuIn([d('1', null), d('2', 'A')]).map((l) => l.id)).toEqual([
      '1',
      '2',
    ])
  })
})
