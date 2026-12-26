import { describe, expect, it } from 'vitest'
import { newHeader } from './chung-tu'
import type { PoForm } from '@/lib/po-form'
import { chanViecNcc, daTuChinh, mauDuyNhat, theoNcc, tienCua } from './theo-ncc'

const TRANG = { vat: false, currency: false }
const h0 = newHeader({})
const usd = theoNcc(h0, { id: 'a', currency: 'USD' }, { rate: 0, incl: false }, TRANG)

describe('tiền tệ + thuế theo nhà cung cấp', () => {
  it('NCC khai thì theo NCC; đổi sang NCC chưa khai thì về mặc định, tỷ giá cũ bỏ', () => {
    expect(usd).toMatchObject({ currency: 'USD', vat: 0 })
    const sau = theoNcc({ ...usd, fxRate: 25400 }, { id: 'b', currency: tienCua({ currency: null }) }, null, TRANG) // prettier-ignore
    expect(sau).toMatchObject({ supplierId: 'b', currency: 'VND', fxRate: '', inclVat: h0.inclVat }) // prettier-ignore
    expect(Number(sau.vat || 0)).toBe(Number(h0.vat || 0))
  })

  it('ô đã tự chỉnh thì giữ', () => {
    const sau = theoNcc(usd, { id: 'b', currency: 'VND' }, { rate: 10, incl: true }, { vat: true, currency: true }) // prettier-ignore
    expect(sau).toMatchObject({ currency: 'USD', vat: 0, inclVat: false })
  })

  it('đơn đã lưu: khác số mặc định của NCC mới là đã tự chỉnh', () => {
    expect(daTuChinh(usd, 'USD', { rate: 0, incl: false })).toEqual(TRANG)
    expect(daTuChinh(usd, 'VND', { rate: 8, incl: false })).toEqual({ vat: true, currency: true }) // prettier-ignore
  })
})

describe('mauDuyNhat', () => {
  const f = { id: 'f1', is_base: false } as unknown as PoForm
  it('một mẫu → chọn sẵn; nhiều mẫu, chưa có đơn, mẫu tự đặt đã bỏ → để người soạn chọn', () => {
    expect(mauDuyNhat([{ t: 'wood', form_id: null }])).toEqual({ t: 'wood', id: null })
    expect(mauDuyNhat([{ t: 'wood', form_id: 'f1' }], [f])).toEqual({ t: 'wood', id: 'f1' }) // prettier-ignore
    expect(mauDuyNhat([{ t: 'wood', form_id: null }, { t: 'label', form_id: null }])).toBeNull() // prettier-ignore
    expect(mauDuyNhat([{ t: 'wood', form_id: 'da-bo' }], [f])).toBeNull()
    expect(mauDuyNhat(undefined)).toBeNull()
  })
})

describe('chanViecNcc', () => {
  const p = {
    po: null as { supplier_id: string; project_id: string | null } | null,
    suppliers: [{ id: 'khoa', can_order: false }, { id: 'mo', can_order: true }], // prettier-ignore
    hangMuc: [{ id: 'dong', status: 'closed' }, { id: 'mo', status: 'open' }], // prettier-ignore
  }
  const h = (supplierId: string, projectId: string) => ({ poType: 'standalone' as const, supplierId, projectId }) // prettier-ignore
  it('NCC khoá, hạng mục đóng: vừa chọn thì chặn lưu; đơn cũ giữ nguyên thì vẫn lưu được', () => {
    expect(chanViecNcc(p, h('khoa', 'dong'))).toMatchObject({ nccKhoa: 'luu', hangMucDong: true }) // prettier-ignore
    expect(chanViecNcc(p, h('mo', 'mo'))).toMatchObject({ nccKhoa: null, hangMucDong: false }) // prettier-ignore
    const cu = { ...p, po: { supplier_id: 'khoa', project_id: 'dong' } }
    expect(chanViecNcc(cu, h('khoa', 'dong'))).toMatchObject({ nccKhoa: 'gui', hangMucDong: false }) // prettier-ignore
  })
})
