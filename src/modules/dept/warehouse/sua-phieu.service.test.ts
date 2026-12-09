import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/modules/core/rbac/rbac.service', () => ({ assertAction: vi.fn() }))
vi.mock('@/modules/dept/supply/supply.repo', () => ({
  supplyRepo: {
    poIdsByLineIds: vi.fn(async () => ['po1']),
    refreshStatusFromReceipts: vi.fn(),
  },
}))
vi.mock('@/modules/dept/supply/po-shipments.sync', () => ({
  syncShipmentsFromReceipts: vi.fn(),
}))
vi.mock('./stock.repo', () => ({
  docsRepo: { findById: vi.fn(), findReversalOf: vi.fn(async () => null) },
  onHandMany: vi.fn(),
  stockByBin: vi.fn(async () => []),
}))
vi.mock('./sua-phieu.repo', () => ({
  suaPhieuRepo: {
    dongPhieu: vi.fn(),
    ngayKhoa: vi.fn(async () => null),
    doiSo: vi.fn(),
    xoaDong: vi.fn(),
    ghiLichSu: vi.fn(),
    lichSu: vi.fn(),
  },
}))
vi.mock('./de-nghi.repo', () => ({ deNghiRepo: { requestIdsOfLines: vi.fn() } }))
vi.mock('./de-nghi.so-kho', () => ({ capNhatTheoSoKho: vi.fn() }))

import { suaPhieuService } from './sua-phieu.service'
import { docsRepo, onHandMany } from './stock.repo'
import { suaPhieuRepo } from './sua-phieu.repo'
import { supplyRepo } from '@/modules/dept/supply/supply.repo'

const user = { id: 'u-nu', role: 'employee' } as never
const dong = (p: Partial<Record<string, unknown>> = {}) => ({
  id: 'mv1',
  material_id: 'm1',
  direction: 'in',
  qty: 2,
  qty_rejected: 0,
  stock_status: 'ok',
  bin_id: null,
  qty_entered: null,
  factor_entered: null,
  qty2_actual: null,
  po_line_id: 'pl1',
  purchase_request_line_id: null,
  code: 'NK-0236',
  name: 'Ống',
  unit: 'Kg',
  ...p,
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(suaPhieuRepo.ngayKhoa).mockResolvedValue(null)
  vi.mocked(docsRepo.findReversalOf).mockResolvedValue(null)
  vi.mocked(docsRepo.findById).mockResolvedValue({
    id: 'd1',
    code: 'PNK-2026-0299',
    kind: 'receipt',
    status: 'posted',
    reversal_of_doc_id: null,
    doc_date: '2026-12-05',
  } as never)
  vi.mocked(suaPhieuRepo.dongPhieu).mockResolvedValue([
    dong(),
    dong({
      id: 'mv2',
      material_id: 'm2',
      qty: 4,
      code: 'NK-0042',
      unit: 'Cây',
      factor_entered: 2,
      qty2_actual: 8,
    }),
  ] as never)
  vi.mocked(onHandMany).mockResolvedValue(
    new Map([
      ['m1', 10],
      ['m2', 10],
    ]),
  )
})

describe('suaSoLuong — sửa phiếu nhập tại chỗ', () => {
  it('về 0 thì xoá dòng sổ, đổi số thì cập nhật kèm số gõ + kg theo tỉ lệ; ghi lịch sử; đơn mua tính lại', async () => {
    const r = await suaPhieuService.suaSoLuong(user, 'd1', {
      lines: [
        { id: 'mv1', qty: 0 },
        { id: 'mv2', qty: 3 },
      ],
      reason: 'NCC mang về',
    })
    expect(suaPhieuRepo.xoaDong).toHaveBeenCalledWith('mv1')
    expect(suaPhieuRepo.doiSo).toHaveBeenCalledWith('mv2', {
      qty: 3,
      qty_entered: 1.5,
      qty2_actual: 6,
    })
    expect(vi.mocked(suaPhieuRepo.ghiLichSu).mock.calls[0][0]).toMatchObject({
      doc_id: 'd1',
      edited_by: 'u-nu',
      reason: 'NCC mang về',
      summary: 'NK-0236: 2 → 0 Kg · NK-0042: 4 → 3 Cây',
    })
    expect(r.tom_tat).toMatch(/NK-0236/)
    expect(supplyRepo.refreshStatusFromReceipts).toHaveBeenCalledWith('po1')
  })

  it('bớt nhiều hơn tồn còn → 409, không ghi gì', async () => {
    vi.mocked(onHandMany).mockResolvedValue(new Map([['m1', 1]]))
    await expect(
      suaPhieuService.suaSoLuong(user, 'd1', { lines: [{ id: 'mv1', qty: 0 }] }),
    ).rejects.toThrow(/đã xuất dùng/)
    expect(suaPhieuRepo.xoaDong).not.toHaveBeenCalled()
    expect(suaPhieuRepo.ghiLichSu).not.toHaveBeenCalled()
  })

  it('phiếu thuộc kỳ đã chốt → chặn', async () => {
    vi.mocked(suaPhieuRepo.ngayKhoa).mockResolvedValue('2026-12-31')
    await expect(
      suaPhieuService.suaSoLuong(user, 'd1', { lines: [{ id: 'mv1', qty: 1 }] }),
    ).rejects.toThrow(/kỳ kho đã chốt/)
  })

  it('phiếu đã đảo / dòng lạ → chặn', async () => {
    await expect(
      suaPhieuService.suaSoLuong(user, 'd1', { lines: [{ id: 'xx', qty: 1 }] }),
    ).rejects.toThrow(/không thuộc phiếu/)
    vi.mocked(docsRepo.findReversalOf).mockResolvedValue({
      id: 'r',
      code: 'PXK-2026-0001',
    })
    await expect(
      suaPhieuService.suaSoLuong(user, 'd1', { lines: [{ id: 'mv1', qty: 1 }] }),
    ).rejects.toThrow(/đã được đảo/)
  })
})
