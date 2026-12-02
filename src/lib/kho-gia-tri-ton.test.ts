import { describe, expect, it } from 'vitest'
import type { DongSo } from './kho-nxt'
import { chuaCoGia, giaTheoMa, giaTriDong, nhanNguon, tongGiaTri } from './kho-gia-tri-ton'

let n = 0
const dong = (p: Partial<DongSo>): DongSo => ({
  id: `m${++n}`,
  material_id: 'A',
  direction: 'in',
  qty: 0,
  unit_cost: null,
  currency: null,
  fx_rate: null,
  reason_code: null,
  ref_type: null,
  po_line_id: null,
  production_order_id: null,
  ngay: '2026-11-29',
  doc_id: null,
  doc_code: null,
  doc_kind: 'receipt',
  la_dao: false,
  dien_giai: null,
  ...p,
})

describe('giaTheoMa', () => {
  it('đơn giá = bình quân Báo cáo tháng; nguồn = lần nhập có giá gần nhất', () => {
    const g = giaTheoMa(
      [
        dong({ qty: 100, unit_cost: 330, doc_kind: 'stocktake', doc_code: 'KK-2026-0008', reason_code: 'N4' }), // prettier-ignore
        dong({ qty: 100, unit_cost: 400, reason_code: 'N1', ngay: '2026-12-01', po_line_id: 'l1', doc_code: 'PNK-2026-0300', dien_giai: 'PO-2026-0054 · NCC' }), // prettier-ignore
      ],
      '2026-12-02',
    ).get('A')!
    expect(g.don_gia).toBe(365)
    expect(g.nguon).toMatchObject({ loai: 'don', doc_code: 'PNK-2026-0300', gia: 400, po_code: 'PO-2026-0054' }) // prettier-ignore
  })

  it('bỏ phiếu đảo khi tìm nguồn; mã chưa lần nhập nào có giá → null', () => {
    const m = giaTheoMa(
      [
        dong({ qty: 5, unit_cost: 100, doc_code: 'PNK-1', ngay: '2026-11-01' }),
        dong({ qty: -5, unit_cost: 999, doc_code: 'PNK-2', ngay: '2026-11-02', la_dao: true }), // prettier-ignore
        dong({ material_id: 'B', qty: 3 }),
      ],
      '2026-12-02',
    )
    expect(m.get('A')!.nguon?.doc_code).toBe('PNK-1')
    expect(m.get('B')).toEqual({ don_gia: null, nguon: null })
  })

  it('không tính dòng sau hôm nay', () => {
    const g = giaTheoMa(
      [dong({ qty: 10, unit_cost: 50, reason_code: 'N1' }), dong({ qty: 10, unit_cost: 5000, reason_code: 'N1', ngay: '2026-12-09' })],
      '2026-12-02',
    ).get('A')!
    expect(g.don_gia).toBe(50)
  })
})

describe('giá trị', () => {
  it('giaTriDong: chưa giá = null, tồn 0 = 0, làm tròn đồng', () => {
    expect(giaTriDong(1180, null)).toBeNull()
    expect(giaTriDong(0, null)).toBe(0)
    expect(giaTriDong(3, 33.335)).toBe(100)
  })

  it('tongGiaTri: mã chưa giá đứng riêng, không cộng là 0', () => {
    const rows = [
      { qty_ok: 5628, don_gia: 159000 },
      { qty_ok: 1180, don_gia: null },
      { qty_ok: 0, don_gia: null },
    ]
    expect(tongGiaTri(rows)).toEqual({ gia_tri: 894852000, co_gia: 1, chua_gia: 1 })
    expect(rows.filter(chuaCoGia)).toHaveLength(1)
  })

  it('nhanNguon', () => {
    expect(nhanNguon(null)).toBe('')
    expect(nhanNguon({ loai: 'kiem_ke', doc_id: null, doc_code: 'KK-2026-0008', ngay: '2026-11-29', gia: 1, po_code: null })).toBe('Tồn đầu kỳ / kiểm kê KK-2026-0008') // prettier-ignore
  })
})
