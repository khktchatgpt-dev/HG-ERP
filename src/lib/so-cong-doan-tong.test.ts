import { describe, expect, it } from 'vitest'
import {
  cotCongDoan,
  demChip,
  locChip,
  phanTram,
  sapDonVi,
  vuongOf,
  type TqLenh,
} from './so-cong-doan-tong'

const THU_TU = ['phoi', 'han', 'nguoi', 'mai', 'son']
const NHAN: Record<string, string> = {
  phoi: 'Phôi',
  han: 'Hàn',
  nguoi: 'Nguội',
  son: 'Sơn',
}
const nhan = (c: string) => NHAN[c] ?? c
const ct = (needed: number, done: number) => [
  { level: 'part' as const, unit: 'chi tiết', needed, done },
]
const cum = (needed: number, done: number) => [
  { level: 'cluster' as const, unit: 'cụm', needed, done },
]
const lenh = (o: TqLenh['o'], extra: Partial<TqLenh> = {}): TqLenh => ({
  id: 'x',
  code: '08/26-27 - MX',
  customer: 'MERXX',
  status: 'in_progress',
  n_ma: 5,
  unshaped: 0,
  ghi_cuoi: null,
  o,
  ...extra,
})

describe('vuongOf', () => {
  it('vượt cần → đỏ, nói công đoạn', () => {
    const v = vuongOf(
      lenh({ phoi: ct(14210, 13520), han: cum(2000, 2400), nguoi: cum(2000, 2400) }),
      THU_TU,
      nhan,
    )
    expect(v[0]).toEqual({ tone: 'stop', text: 'Vượt cần ở Hàn, Nguội' })
  })

  it('công đoạn sau vượt công đoạn trước CÙNG đơn vị → cam; khác đơn vị không so', () => {
    const v = vuongOf(
      lenh({
        phoi: ct(52316, 25000),
        han: cum(2567, 1679),
        nguoi: cum(2567, 1149),
        son: cum(2567, 1679),
      }),
      THU_TU,
      nhan,
    )
    expect(v).toEqual([{ tone: 'warn', text: 'Sơn > Nguội' }])
    // Hàn (cụm) không so với Phôi (chi tiết) dù số hàn nhỏ / lớn thế nào.
    expect(vuongOf(lenh({ phoi: ct(100, 1), han: cum(50, 40) }), THU_TU, nhan)).toEqual(
      [],
    )
  })

  it('bỏ qua công đoạn lệnh không đi qua khi so liền kề', () => {
    const v = vuongOf(lenh({ han: cum(100, 10), son: cum(100, 20) }), THU_TU, nhan)
    expect(v).toEqual([{ tone: 'warn', text: 'Sơn > Hàn' }])
  })

  it('dòng SP chưa định hình → xám; không vướng gì → rỗng', () => {
    expect(vuongOf(lenh({}, { unshaped: 3 }), THU_TU, nhan)).toEqual([
      { tone: 'mut', text: '3 dòng SP chưa định hình' },
    ])
    expect(vuongOf(lenh({ phoi: ct(10, 5) }), THU_TU, nhan)).toEqual([])
  })
})

describe('chip lọc', () => {
  const ds = [
    lenh({ phoi: ct(10, 5) }),
    lenh({ phoi: ct(10, 0) }),
    lenh({ han: cum(2000, 2400) }),
  ]
  it('đếm chip bằng đúng vị từ lọc', () => {
    const d = demChip(ds)
    expect(d).toEqual({ 'co-so': 2, chua: 1, vuot: 1, 'tat-ca': 3 })
    expect(ds.filter((l) => locChip(l, 'co-so'))).toHaveLength(d['co-so'])
  })
})

describe('cột + đơn vị', () => {
  it('cột theo thứ tự danh mục, chỉ công đoạn có lệnh đi qua', () => {
    expect(cotCongDoan([lenh({ son: cum(1, 0), phoi: ct(1, 0) })], THU_TU)).toEqual([
      'phoi',
      'son',
    ])
  })
  it('đơn vị chính trước: bộ → cụm → chi tiết; % null khi cần 0', () => {
    const s = sapDonVi([
      ...ct(1, 0),
      ...cum(1, 0),
      { level: 'unit', unit: 'bộ', needed: 1, done: 0 },
    ])
    expect(s.map((u) => u.unit)).toEqual(['bộ', 'cụm', 'chi tiết'])
    expect(phanTram({ level: 'part', unit: 'chi tiết', needed: 0, done: 3 })).toBeNull()
    expect(phanTram({ level: 'cluster', unit: 'cụm', needed: 2000, done: 2400 })).toBe(
      120,
    )
  })
})
