import { describe, expect, it } from 'vitest'
import type { DongSo } from './kho-nxt'
import { giaPhieu, giaThang, nhanNguonGia, thanhTien } from './kho-gia-phieu'

let n = 0
function dong(
  p: Partial<DongSo> & Pick<DongSo, 'material_id' | 'direction' | 'qty' | 'ngay'>,
): DongSo {
  n++
  return {
    id: `m${n}`,
    unit_cost: null,
    currency: null,
    fx_rate: null,
    reason_code: p.direction === 'in' ? 'N1' : 'X6',
    ref_type: null,
    po_line_id: null,
    production_order_id: null,
    doc_id: null,
    doc_code: null,
    doc_kind: p.direction === 'in' ? 'receipt' : 'issue',
    la_dao: false,
    dien_giai: null,
    ...p,
  }
}

// Sổ mẫu: tháng 11 nhập 10 @100; tháng 12 nhập 10 @130 → BQ T12 = (10·100 + 10·130)/20 = 115.
const SO: DongSo[] = [
  dong({
    material_id: 'A',
    direction: 'in',
    qty: 10,
    unit_cost: 100,
    ngay: '2026-11-05',
    doc_id: 'pn1',
  }),
  dong({
    material_id: 'A',
    direction: 'in',
    qty: 10,
    unit_cost: 130,
    ngay: '2026-12-02',
    doc_id: 'pn2',
  }),
  dong({
    material_id: 'B',
    direction: 'in',
    qty: 4,
    unit_cost: null,
    reason_code: 'N3',
    ngay: '2026-12-02',
    doc_id: 'pn2',
  }),
  dong({ material_id: 'A', direction: 'out', qty: 3, ngay: '2026-12-04', doc_id: 'px1' }),
  dong({ material_id: 'B', direction: 'out', qty: 1, ngay: '2026-12-04', doc_id: 'px1' }),
]

const bqTu =
  (dongs: readonly DongSo[], chot?: Map<string, number | null>) => (thang: string) =>
    giaThang(dongs, thang, '2026-12-07', thang === '2026-11' && chot ? chot : null)

describe('giaPhieu — phiếu xuất: bình quân cả tháng', () => {
  it('tạm tính đến hôm nay, dòng chưa có giá không vào tổng', () => {
    const g = giaPhieu({ dong: SO, docId: 'px1', bq: bqTu(SO) })
    const [a, b] = SO.filter((d) => d.doc_id === 'px1')
    expect(g.dong.get(a.id)).toEqual({ don_gia: 115, thanh_tien: 345 })
    expect(g.dong.get(b.id)).toEqual({ don_gia: null, thanh_tien: null })
    expect(g.tong).toBe(345)
    expect(g.thieu).toBe(1)
    expect(g.nguon).toEqual({ kieu: 'tam_tinh', thang: '2026-12', den: '2026-12-07' })
    expect(nhanNguonGia(g.nguon)).toBe('Bình quân T12/2026 · tạm tính đến 07/12')
  })

  it('tháng đã chốt: lấy đơn giá bản chốt, không tính lại', () => {
    const so = [
      ...SO,
      dong({
        material_id: 'A',
        direction: 'out',
        qty: 2,
        ngay: '2026-11-20',
        doc_id: 'px0',
      }),
    ]
    const g = giaPhieu({ dong: so, docId: 'px0', bq: bqTu(so, new Map([['A', 99]])) })
    expect(g.tong).toBe(198)
    expect(g.nguon).toEqual({ kieu: 'chot', thang: '2026-11' })
    expect(nhanNguonGia(g.nguon)).toBe('Giá chốt T11/2026')
  })

  it('tháng đã qua chưa chốt: tạm tính đến CUỐI tháng', () => {
    const t = giaThang(SO, '2026-11', '2026-12-07', null)
    expect(t.den).toBe('2026-11-30')
    expect(t.gia.get('A')).toBe(100)
  })
})

describe('giaPhieu — phiếu nhập', () => {
  it('giá trên dòng, quy VND theo tỷ giá đơn', () => {
    const so = [
      dong({
        material_id: 'C',
        direction: 'in',
        qty: 2,
        unit_cost: 10,
        currency: 'USD',
        fx_rate: 25000,
        ngay: '2026-12-01',
        doc_id: 'pn9',
      }),
      dong({
        material_id: 'D',
        direction: 'in',
        qty: 3,
        unit_cost: 1.5,
        ngay: '2026-12-01',
        doc_id: 'pn9',
      }),
    ]
    const g = giaPhieu({ dong: so, docId: 'pn9', bq: bqTu(so) })
    expect([...g.dong.values()]).toEqual([
      { don_gia: 250000, thanh_tien: 500000 },
      { don_gia: 1.5, thanh_tien: 5 },
    ])
    expect(g.tong).toBe(500005)
    expect(g.nguon).toEqual({ kieu: 'phieu' })
  })
})

describe('giaPhieu — phiếu đảo mang giá phiếu gốc', () => {
  it('đảo phiếu nhập: giá chép trên dòng', () => {
    const so = [
      ...SO,
      dong({
        material_id: 'A',
        direction: 'out',
        qty: 10,
        unit_cost: 130,
        reason_code: 'N1',
        ngay: '2026-12-05',
        doc_id: 'dao1',
        la_dao: true,
      }),
    ]
    const g = giaPhieu({ dong: so, docId: 'dao1', bq: bqTu(so) })
    expect(g.tong).toBe(1300)
    expect(g.nguon).toEqual({ kieu: 'goc' })
  })

  it('đảo phiếu xuất (dòng không giá): bình quân tháng của phiếu GỐC', () => {
    const so = [
      ...SO,
      dong({
        material_id: 'A',
        direction: 'out',
        qty: 2,
        ngay: '2026-11-20',
        doc_id: 'px0',
      }),
      dong({
        material_id: 'A',
        direction: 'in',
        qty: 2,
        reason_code: 'X6',
        ngay: '2026-12-06',
        doc_id: 'dao2',
        la_dao: true,
      }),
    ]
    const g = giaPhieu({ dong: so, docId: 'dao2', bq: bqTu(so), thangGoc: '2026-11' })
    expect(g.tong).toBe(200)
  })
})

describe('thanhTien', () => {
  it('làm tròn đồng; chưa giá → null', () => {
    expect(thanhTien(3, 91457.3)).toBe(274372)
    expect(thanhTien(3, null)).toBeNull()
  })
})
