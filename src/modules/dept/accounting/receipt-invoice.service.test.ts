import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./receipt-invoice.repo', () => ({
  receiptInvoiceRepo: {
    docs: vi.fn(),
    docsWithInvoice: vi.fn(async () => []),
    set: vi.fn(),
  },
}))
vi.mock('@/modules/core/rbac/rbac.service', () => ({ assertAction: vi.fn() }))
vi.mock('@/events/register', () => ({}))
vi.mock('@/events/bus', () => ({ emit: vi.fn() }))

import { receiptInvoiceService } from './receipt-invoice.service'
import { receiptInvoiceRepo, type InvoiceDoc } from './receipt-invoice.repo'
import { emit } from '@/events/bus'
import type { User } from '@/modules/core/users/users.repo'

const kt = { id: 'u-kt', name: 'Kế toán', email: 'kt@x' } as unknown as User
const MT = { id: 'mt', name: 'MINH THẮNG' }
const HP = { id: 'hp', name: 'HỒNG PHÁT' }
const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`

const doc = (n: number, o: Partial<InvoiceDoc> = {}): InvoiceDoc => ({
  id: ID(n),
  code: `PNK-${n}`,
  kind: 'receipt',
  status: 'posted',
  reversal_of_doc_id: null,
  invoice: null,
  suppliers: [MT],
  po_ids: [`po${n}`],
  ...o,
})
const repo = vi.mocked(receiptInvoiceRepo)
const base = { symbol: '1c26tmt', no: '1207', date: '2026-10-31' }

beforeEach(() => {
  vi.clearAllMocks()
  repo.docsWithInvoice.mockResolvedValue([])
})

describe('receiptInvoiceService.ghi', () => {
  it('ghi một hoá đơn cho nhiều phiếu cùng NCC — chuẩn hoá số, ghi vết từng phiếu', async () => {
    repo.docs.mockResolvedValue([doc(1), doc(2)])
    const r = await receiptInvoiceService.ghi(kt, { ...base, doc_ids: [ID(1), ID(2)] })
    expect(r).toEqual({ count: 2, label: '1C26TMT 00001207' })
    expect(repo.set).toHaveBeenCalledWith(
      [ID(1), ID(2)],
      { symbol: '1C26TMT', no: '00001207', date: '2026-10-31' },
      'u-kt',
    )
    expect(emit).toHaveBeenCalledTimes(2)
  })

  it('lẫn hai NCC → 400', async () => {
    repo.docs.mockResolvedValue([doc(1), doc(2, { suppliers: [HP] })])
    await expect(
      receiptInvoiceService.ghi(kt, { ...base, doc_ids: [ID(1), ID(2)] }),
    ).rejects.toThrow(/2 NCC/)
    expect(repo.set).not.toHaveBeenCalled()
  })

  it('phiếu đảo / xuất → 400', async () => {
    repo.docs.mockResolvedValue([doc(1, { reversal_of_doc_id: 'x' })])
    await expect(
      receiptInvoiceService.ghi(kt, { ...base, doc_ids: [ID(1)] }),
    ).rejects.toThrow(/không phải phiếu nhập/)
  })

  it('có số mà thiếu ngày → 400', async () => {
    repo.docs.mockResolvedValue([doc(1)])
    await expect(
      receiptInvoiceService.ghi(kt, { ...base, date: null, doc_ids: [ID(1)] }),
    ).rejects.toThrow(/ngày/)
  })

  it('cùng hoá đơn đã thuộc NCC khác → 409 (Q5)', async () => {
    repo.docs.mockResolvedValue([doc(1)])
    repo.docsWithInvoice.mockResolvedValue([doc(9, { suppliers: [HP] })])
    await expect(
      receiptInvoiceService.ghi(kt, { ...base, doc_ids: [ID(1)] }),
    ).rejects.toThrow(/HỒNG PHÁT/)
  })

  it('cùng hoá đơn, cùng NCC → được (gắn thêm)', async () => {
    repo.docs.mockResolvedValue([doc(1)])
    repo.docsWithInvoice.mockResolvedValue([doc(9)])
    await expect(
      receiptInvoiceService.ghi(kt, { ...base, doc_ids: [ID(1)] }),
    ).resolves.toMatchObject({ count: 1 })
  })

  it('phiếu đang mang hoá đơn khác: chưa xác nhận → 409, xác nhận → ghi', async () => {
    const cu = { symbol: '1C26TMT', no: '00000988', date: '2026-09-30' }
    repo.docs.mockResolvedValue([doc(1, { invoice: cu }), doc(2)])
    await expect(
      receiptInvoiceService.ghi(kt, { ...base, doc_ids: [ID(1), ID(2)] }),
    ).rejects.toThrow(/PNK-1 đang mang hoá đơn khác/)
    await expect(
      receiptInvoiceService.ghi(kt, { ...base, ghi_de: true, doc_ids: [ID(1), ID(2)] }),
    ).resolves.toMatchObject({ count: 2 })
  })

  it('đã đúng hoá đơn đó rồi thì chỉ ghi phiếu còn lại', async () => {
    const dung = { symbol: '1C26TMT', no: '00001207', date: '2026-10-31' }
    repo.docs.mockResolvedValue([doc(1, { invoice: dung }), doc(2)])
    const r = await receiptInvoiceService.ghi(kt, { ...base, doc_ids: [ID(1), ID(2)] })
    expect(r.count).toBe(1)
    expect(repo.set).toHaveBeenCalledWith([ID(2)], expect.anything(), 'u-kt')
  })

  it('no = null gỡ hoá đơn', async () => {
    const cu = { symbol: '1C26TMT', no: '00000988', date: '2026-09-30' }
    repo.docs.mockResolvedValue([doc(1, { invoice: cu })])
    const r = await receiptInvoiceService.ghi(kt, {
      symbol: null,
      no: null,
      date: null,
      doc_ids: [ID(1)],
    })
    expect(r).toEqual({ count: 1, label: null })
  })
})
