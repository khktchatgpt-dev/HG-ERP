import { describe, expect, it } from 'vitest'
import { DS_TABS, tomTatPhieu, trongTab, type PgtListDoc } from './pgt-list'

const L = (o: Partial<Parameters<typeof tomTatPhieu>[0][number]>) => ({
  qty: 10,
  received_qty: null,
  cluster: 'Cụm chân',
  name: 'Chân',
  unit: 'cái',
  product_code: 'SP1',
  ...o,
})

describe('tomTatPhieu', () => {
  it('chưa nhận: nhận = null, không có chênh', () => {
    const t = tomTatPhieu([L({}), L({ unit: 'cụm', qty: 2 })], false)
    expect(t.nhan).toBeNull()
    expect(t.giao).toEqual([
      ['cái', 10],
      ['cụm', 2],
    ])
    expect(t.chenh_dong).toBe(0)
  })

  it('đã nhận thiếu: đếm dòng chênh, chênh âm theo đơn vị', () => {
    const t = tomTatPhieu(
      [L({ received_qty: 8 }), L({ received_qty: 10 }), L({ received_qty: null })],
      true,
    )
    expect(t.nhan).toEqual([['cái', 28]])
    expect(t.chenh_dong).toBe(1)
    expect(t.chenh).toEqual([['cái', -2]])
  })

  it('nội dung: tối đa 2 SP, 3 cụm, phần dư ghi +n', () => {
    const t = tomTatPhieu(
      ['A', 'B', 'C']
        .map((p, i) => L({ product_code: p, cluster: `Cụm ${i}` }))
        .concat(L({ product_code: 'A', cluster: 'Cụm 9' })),
      false,
    )
    expect(t.noi_dung).toBe('A, B +1 SP · Cụm 0, Cụm 1, Cụm 2 +1')
  })
})

describe('trongTab', () => {
  const D = (o: Partial<PgtListDoc>): PgtListDoc => ({
    status: 'da_giao',
    reverses_doc_id: null,
    from_team_id: 'phoi',
    to_team_id: 'han',
    chenh_dong: 0,
    ...o,
  })

  it('chờ nhận theo tổ nhận; không chọn tổ = mọi phiếu chờ', () => {
    expect(trongTab(D({}), 'cho_nhan', 'han', 'ca')).toBe(true)
    expect(trongTab(D({}), 'cho_nhan', 'phoi', 'ca')).toBe(false)
    expect(trongTab(D({}), 'cho_nhan', null, 'ca')).toBe(true)
    expect(trongTab(D({}), 'da_giao', 'phoi', 'ca')).toBe(true)
  })

  it('có chênh: chỉ phiếu đã nhận, không phải phiếu đảo', () => {
    expect(
      trongTab(D({ status: 'da_nhan', chenh_dong: 2 }), 'co_chenh', null, 'ca'),
    ).toBe(true)
    expect(trongTab(D({ status: 'da_nhan' }), 'co_chenh', null, 'ca')).toBe(false)
    expect(
      trongTab(
        D({ status: 'da_nhan', chenh_dong: 1, reverses_doc_id: 'x' }),
        'co_chenh',
        null,
        'ca',
      ),
    ).toBe(false)
  })

  it('chiều: "giao" bỏ phiếu tổ chỉ nhận', () => {
    const x = D({ status: 'da_nhan' })
    expect(trongTab(x, 'tat_ca', 'han', 'nhan')).toBe(true)
    expect(trongTab(x, 'tat_ca', 'han', 'giao')).toBe(false)
    expect(trongTab(x, 'tat_ca', 'khac', 'ca')).toBe(false)
  })

  it('mọi phiếu thuộc tab "tất cả" của tổ dính tới nó', () => {
    for (const s of ['da_giao', 'da_nhan', 'da_huy'] as const)
      expect(trongTab(D({ status: s }), 'tat_ca', 'phoi', 'ca')).toBe(true)
    expect(DS_TABS).toContain('co_chenh')
  })
  it('nhận trễ: chờ nhận QUÁ 1 ngày (Q2 03/12/2026)', () => {
    const T = '2026-12-03'
    expect(trongTab(D({ entry_date: '2026-12-01' }), 'nhan_tre', null, 'ca', T)).toBe(
      true,
    )
    expect(trongTab(D({ entry_date: '2026-12-02' }), 'nhan_tre', null, 'ca', T)).toBe(
      false,
    )
    expect(
      trongTab(
        D({ entry_date: '2026-11-20', status: 'da_nhan' }),
        'nhan_tre',
        null,
        'ca',
        T,
      ),
    ).toBe(false)
    expect(trongTab(D({ entry_date: '2026-11-20' }), 'nhan_tre', 'phoi', 'ca', T)).toBe(
      false,
    )
    expect(trongTab(D({ entry_date: '2026-11-20' }), 'nhan_tre', null, 'ca')).toBe(false)
  })
})
