import { describe, expect, it } from 'vitest'
import { dungNxt, type DongSo } from './kho-nxt'
import { congNhom, daHet, ghepNxtMua, gomKiemKe, tongTheoNhom } from './nxt-cung-ung'

const so = (o: Partial<DongSo>): DongSo => ({
  id: Math.random().toString(),
  material_id: 'a',
  direction: 'in',
  qty: 0,
  unit_cost: null,
  currency: null,
  fx_rate: null,
  reason_code: null,
  ref_type: null,
  po_line_id: null,
  production_order_id: null,
  ngay: '2026-12-01',
  doc_id: null,
  doc_code: null,
  doc_kind: null,
  la_dao: false,
  dien_giai: null,
  ...o, // prettier-ignore
})
const vt = new Map([
  ['a', { code: 'A1', name: 'Vít', unit: 'Con', group_name: 'Bu lông' }],
  ['b', { code: 'B1', name: 'Sơn', unit: 'Kg', group_name: 'Sơn' }],
  ['c', { code: 'C1', name: 'Mới', unit: 'Cái', group_name: null }],
])
const ve = new Map([
  ['b', { ordered: 40, eta: '2026-12-30', po_code: 'PO-1', po_id: 'p1', po_count: 2 }],
  ['c', { ordered: 5, eta: null, po_code: 'PO-2', po_id: 'p2', po_count: 1 }],
  ['z', { ordered: 0, eta: null, po_code: 'PO-3', po_id: 'p3', po_count: 1 }],
])
const rows = ghepNxtMua(
  dungNxt(
    [
      so({ qty: 100, unit_cost: 10, reason_code: 'N1', ngay: '2026-11-05' }),
      so({ qty: 50, unit_cost: 10, reason_code: 'N1' }),
      so({ qty: 30, direction: 'out', reason_code: 'X8' }),
      so({ material_id: 'b', qty: 8, reason_code: 'N4', ngay: '2026-11-30' }),
      so({ material_id: 'b', qty: 8, direction: 'out', reason_code: 'X8' }),
    ],
    '2026-12-01',
    '2026-12-31',
  ),
  vt,
  ve,
  new Map(),
)
const cua = (id: string) => rows.find((r) => r.id === id)!

describe('nhập xuất tồn cho Cung ứng', () => {
  it('tồn đầu + nhập − xuất = tồn cuối, cả số lượng lẫn tiền', () => {
    expect(cua('a')).toMatchObject({ dau: 100, nhap: 50, xuat: 30, cuoi: 120, gtDau: 1000, gtNhap: 500, gtXuat: 300, gtCuoi: 1200, ve: 0, po: null }) // prettier-ignore
  })
  it('hàng thừa sau kiểm kê nằm trong nhập nhưng được tách ra', () => {
    const dong = [
      so({ qty: 6, reason_code: 'N4', unit_cost: 20 }), // kiểm kê có ghi giá: 120
      so({ qty: 1, reason_code: 'N4' }), // không ghi giá: theo bình quân 15
      so({ qty: 6, reason_code: 'N1', unit_cost: 10 }), // mua: 60
      so({ qty: 9, reason_code: 'N4', unit_cost: 99, ngay: '2027-01-02' }), // ngoài kỳ
    ]
    const ky = ['2026-12-01', '2026-12-31'] as const
    const [r] = ghepNxtMua(dungNxt(dong, ...ky), vt, new Map(), gomKiemKe(dong, ...ky))
    expect(r).toMatchObject({ nhap: 13, kiemKe: 7, gtNhap: 195, gtKiemKe: 135 })
    expect(congNhom('', [r]).gtKiemKe).toBe(135)
  })
  it('kiểm kê của mã chưa có giá thì tiền để trống, không ghi 0', () => {
    const dong = [so({ qty: 7, reason_code: 'N4' })]
    const ky = ['2026-12-01', '2026-12-31'] as const
    const [r] = ghepNxtMua(dungNxt(dong, ...ky), vt, new Map(), gomKiemKe(dong, ...ky))
    expect(r).toMatchObject({ kiemKe: 7, gtNhap: null, gtKiemKe: null })
  })
  it('mã xuất hết được đánh dấu và vẫn kèm đơn đang về', () => {
    expect(daHet(cua('b'))).toBe(true)
    expect(cua('b')).toMatchObject({ cuoi: 0, ve: 40, po: { code: 'PO-1', soDon: 2 } })
  })
  it('mã đang về chưa từng vào sổ kho vẫn có dòng; đơn đã về đủ thì không', () => {
    expect(cua('c')).toMatchObject({ dau: 0, cuoi: 0, ve: 5 })
    expect(rows.some((r) => r.id === 'z')).toBe(false)
  })
  it('cộng nhóm chỉ cộng tiền đã biết và nói rõ số mã thiếu giá', () => {
    const t = congNhom('tất cả', rows)
    expect(t).toMatchObject({ soMa: 3, maNhap: 1, maXuat: 2, maTon: 1, maHet: 1, maVe: 2, gtCuoi: 1200, thieuGia: 1 }) // prettier-ignore
    const nhom = tongTheoNhom(rows)
    expect(nhom.reduce((s, x) => s + x.gtCuoi, 0)).toBe(t.gtCuoi)
    expect(nhom).toHaveLength(3)
  })
})
