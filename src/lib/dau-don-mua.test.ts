import { describe, expect, it } from 'vitest'
import { cauDaDung, duNgay, giongDonTruoc, nccHayDat, tomTatNcc, type DonCu } from './dau-don-mua' // prettier-ignore

const DK = { quality: 'Q', delivery_place: 'Kho', payment: '30 ngày', invoice: 'HĐ', lead_time: '7 ngày' } // prettier-ignore
const don = (id: string, p: Partial<DonCu> = {}): DonCu => ({ id, code: `PO-${id}`, supplier_id: 'A', supplier_name: 'NCC A', status: 'confirmed', template: 'wood', currency: 'VND', vat_rate: 8, price_includes_vat: false, signer_role: null, terms: DK, ...p }) // prettier-ignore

describe('số liệu kèm đầu đơn mua', () => {
  it('đơn mở: chỉ đơn đã duyệt chưa về đủ, tách theo loại tiền; đơn gần nhất lấy cả nháp', () => {
    const t = tomTatNcc(
      [don('1', { status: 'draft' }), don('2'), don('3', { currency: 'USD', status: 'partial' }), don('4', { status: 'received' }), don('5', { supplier_id: 'B' })], // prettier-ignore
      'A',
      { '2': 100, '3': 5 },
    )
    expect(t.mo).toEqual({ n: 2, tien: [{ currency: 'VND', v: 100 }, { currency: 'USD', v: 5 }] }) // prettier-ignore
    expect(t.cuoi?.code).toBe('PO-1')
  })

  it('câu đã dùng: của NCC trước, câu cùng mẫu sau, bỏ mẫu khác và câu trống', () => {
    const k = (payment: string) => ({ ...DK, payment })
    const c = cauDaDung(
      [don('1', { terms: k('riêng') }), don('2', { supplier_id: 'B', terms: k('chung') }), don('3', { supplier_id: 'B', terms: k('Chung. ') }), don('4', { supplier_id: 'B', template: 'foam', terms: k('khác mẫu') }), don('5', { supplier_id: 'B', terms: k('') })], // prettier-ignore
      'A',
      'wood',
    )
    expect(c.payment).toEqual([
      { t: 'riêng', n: 1, ncc: true },
      { t: 'chung', n: 2, ncc: false },
    ])
  })

  it('giống đơn trước: so cả thuế; khác kiểu xuống dòng vẫn là giống', () => {
    const c = { vat: 8, incl: false, terms: { ...DK, quality: 'a\r\nb ' } }
    const h = { vat: 8 as const, inclVat: false, terms: { ...DK, quality: 'a\nb' } }
    expect(giongDonTruoc(h, c)).toBe(true)
    expect(giongDonTruoc({ ...h, inclVat: true }, c)).toBe(false)
    expect(giongDonTruoc({ ...h, terms: DK }, c)).toBe(false)
  })

  it('dư / trễ so với ngày xuất, hạn đã qua', () => {
    expect(duNgay('2026-12-30', '2027-01-04', '2026-12-27')?.chu).toBe('dư 5 ngày')
    expect(duNgay('2027-01-06', '2027-01-04', '2026-12-27')?.chu).toBe('trễ 2 ngày')
    expect(duNgay('2026-12-20', '2027-01-04', '2026-12-27')?.chu).toBe('đã qua')
    expect(duNgay('2026-12-30', null, '2026-12-27')).toBeNull()
  })

  it('NCC hay đặt xếp theo số đơn', () => {
    expect(nccHayDat([don('1'), don('2', { supplier_id: 'B', supplier_name: 'B' }), don('3', { supplier_id: 'B', supplier_name: 'B' })]).map((x) => [x.id, x.n])).toEqual([['B', 2], ['A', 1]]) // prettier-ignore
  })
})
