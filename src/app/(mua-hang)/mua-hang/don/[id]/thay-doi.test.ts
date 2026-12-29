import { describe, expect, it } from 'vitest'
import type { AdjPlan } from '@/lib/po-adjust'
import type { PoField } from '@/lib/po-fields'
import type { PoHeader } from '../_lib/po-draft'
import type { Line } from '../_lib/po-line'
import { canhBaoDoi, cauDoiDong, coDoiDong, doiDauDon, dongDaBo } from './thay-doi'

const d = (id: string | undefined, them: Partial<Line> = {}) =>
  ({ po_line_id: id, qty: 10, price: 5, name: id ?? 'mới', unit: 'Cái', note: '', spec: '', ...them }) as Line // prettier-ignore
const QC = { key: 'spec', label: 'Quy cách', kind: 'text', field: 'spec' } as PoField

describe('dongDaBo — dòng bỏ vẫn đứng đúng chỗ cũ', () => {
  const goc = [d('a'), d('b'), d('c'), d('e')]
  it('bỏ dòng giữa, dòng đầu, dòng cuối', () => {
    expect(dongDaBo([d('a'), d('e')], goc).map((x) => [x.l.po_line_id, x.truoc])).toEqual([['b', 1], ['c', 1]]) // prettier-ignore
    expect(dongDaBo([d('b'), d('c'), d('e')], goc)[0].truoc).toBe(0)
    // Dòng mới thêm nằm cuối: dòng bỏ cuối cùng vẫn đứng trước nó.
    expect(dongDaBo([d('a'), d('b'), d('c'), d(undefined)], goc)[0].truoc).toBe(3)
  })
  it('bỏ hết dòng cũ thì đứng đầu, trước dòng mới', () => {
    expect(dongDaBo([d(undefined)], goc).map((x) => x.truoc)).toEqual([0, 0, 0, 0])
  })
})

describe('coDoiDong — chỉ tính thứ người dùng sửa', () => {
  const goc = [d('a')]
  const plan = (kind: 'changed' | 'removed') =>
    ({ headerChanges: null, changes: [{ kind, line_id: 'a', no: 1 }] }) as unknown as AdjPlan // prettier-ignore
  it('mẫu cũ báo "đổi" ô ẩn khi vừa mở: không tính, không đòi nguyên nhân', () => {
    expect(coDoiDong(plan('changed'), [d('a')], goc)).toBe(false)
    expect(coDoiDong(plan('changed'), [d('a', { qty: 12 })], goc)).toBe(true)
    expect(coDoiDong(plan('removed'), [], goc)).toBe(true)
  })
})

it('cauDoiDong nói số cũ và số mới từng ô', () => {
  expect(
    cauDoiDong(d('a', { qty: 1500, spec: 'M8', note: 'gấp' }), d('a', { qty: 1200, spec: 'M6' }), [QC]), // prettier-ignore
  ).toEqual(['SL đặt 1.200 → 1.500', 'Quy cách M6 → M8', 'Ghi chú trống → gấp'])
})

it('doiDauDon: chỉ ô đã đổi, khác nhau dấu cách cuối thì không tính', () => {
  const h = { expectedAt: '2026-12-29', vat: 8, discount: '', discountUnit: 'pct', discountAfterVat: false, discountNote: '', contractNo: '', signerRole: '', note: '', terms: { payment: 'TM', lead_time: '', delivery_place: '', quality: '', invoice: '' } } as unknown as PoHeader // prettier-ignore
  const ten = { viec: (x: PoHeader) => x.lsxId, ncc: (id: string) => `NCC ${id}` }
  const cu = { ...h, template: 'simple', mau: null, currency: 'USD', fxRate: 25000, lsxId: 'A', supplierId: '1' } as PoHeader // prettier-ignore
  expect(
    doiDauDon(cu, { ...cu, vat: 10, terms: { ...h.terms, payment: 'TM ' } }, ten),
  ).toEqual([{ o: 'vat', ten: 'Thuế VAT', cu: '8%', moi: '10%' }])
  expect(
    doiDauDon(cu, { ...cu, lsxId: 'B', supplierId: '2', fxRate: 26000 }, ten),
  ).toEqual([
    { o: 'viec', ten: 'Cho việc', cu: 'A', moi: 'B' },
    { o: 'supplierId', ten: 'Nhà cung cấp', cu: 'NCC 1', moi: 'NCC 2' },
    { o: 'fxRate', ten: 'Tỷ giá', cu: '25.000', moi: '26.000' },
  ])
})

it('canhBaoDoi: tỷ giá, nhà cung cấp chỉ cảnh báo khi đã có hàng về', () => {
  expect(canhBaoDoi('fxRate', true)).toMatch(/tồn kho/)
  expect(canhBaoDoi('fxRate', false)).toBeNull()
  expect(canhBaoDoi('supplierId', true)).toMatch(/Công nợ/)
})
