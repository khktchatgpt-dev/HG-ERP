import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./ncr.repo', () => ({
  ncrRepo: {
    nextCode: vi.fn(async () => 'NCR-2026-0001'),
    insert: vi.fn(async (row: object) => ({ id: 'n1', ...row })),
    findById: vi.fn(),
    findActiveByDoc: vi.fn(async () => null),
    cancel: vi.fn(async () => true),
  },
}))
vi.mock('./entry-docs.repo', () => ({ entryDocsRepo: { findById: vi.fn() } }))
vi.mock('./entries.repo', () => ({ entriesRepo: { listByDoc: vi.fn() } }))
vi.mock('./lsx-lines.repo', () => ({
  lsxLinesRepo: {
    listLines: vi.fn(async () => [
      { id: 'L1', product_code: '2722239', name_vi: 'IBIZA Bàn Chữ nhật' },
    ]),
  },
}))
vi.mock('./defect-codes.repo', () => ({
  defectCodesRepo: {
    listActive: vi.fn(async () => [
      { code: 'cat_sai', label: 'Cắt sai kích thước', stage_code: 'phoi' },
    ]),
  },
}))
vi.mock('@/modules/core/rbac/rbac.service', () => ({
  assertAction: vi.fn(async () => {}),
}))

import { ncrService } from './ncr.service'
import { ncrRepo } from './ncr.repo'
import { entryDocsRepo } from './entry-docs.repo'
import { entriesRepo } from './entries.repo'
import type { User } from '@/modules/core/users/users.repo'

const user = { id: 'u1', role: 'employee' } as User
const doc = {
  id: 'd1',
  doc_no: 'PBS-2026-0303',
  production_order_id: 'lsx1',
  stage: 'phoi',
  team_department_id: 't1',
  entry_date: '2026-11-21',
  status: 'da_xac_nhan',
}
const entry = (p: object) => ({
  id: 'e',
  qty: 600,
  defect_qty: 0,
  rework_qty: 0,
  defect_code: null,
  defect_reason: null,
  component_name: 'Khung viền bàn dọc',
  component_cluster: 'Khung mặt bàn',
  component_line_id: 'L1',
  ...p,
})

beforeEach(() => {
  vi.mocked(entryDocsRepo.findById).mockResolvedValue(doc as never)
  vi.mocked(ncrRepo.findActiveByDoc).mockResolvedValue(null)
  vi.mocked(ncrRepo.insert).mockClear()
})

describe('ncrService.create', () => {
  it('chụp đúng các dòng có lỗi / sửa lại, nhãn lý do từ danh mục', async () => {
    vi.mocked(entriesRepo.listByDoc).mockResolvedValue([
      entry({ id: 'a', defect_qty: 12, defect_code: 'cat_sai' }),
      entry({ id: 'b', rework_qty: 8, defect_reason: 'Ba via' }),
      entry({ id: 'c' }),
    ] as never)
    await ncrService.create(user, { doc_id: 'd1', detector: ' Tâm ', severity: 'minor' })
    const row = vi.mocked(ncrRepo.insert).mock.calls[0][0]
    expect(row).toMatchObject({
      code: 'NCR-2026-0001',
      doc_no: 'PBS-2026-0303',
      detector: 'Tâm',
      severity: 'minor',
      description: null,
    })
    expect(row.lines).toEqual([
      expect.objectContaining({
        entry_id: 'a',
        defect: 12,
        rework: 0,
        reason: 'Cắt sai kích thước',
        product_code: '2722239',
      }),
      expect.objectContaining({ entry_id: 'b', defect: 0, rework: 8, reason: 'Ba via' }),
    ])
  })

  it('phiếu nháp → chặn', async () => {
    vi.mocked(entryDocsRepo.findById).mockResolvedValue({
      ...doc,
      status: 'nhap',
    } as never)
    await expect(ncrService.create(user, { doc_id: 'd1' })).rejects.toMatchObject({
      message: expect.stringContaining('nháp'),
    })
  })

  it('phiếu không có lỗi → chặn', async () => {
    vi.mocked(entriesRepo.listByDoc).mockResolvedValue([entry({})] as never)
    await expect(ncrService.create(user, { doc_id: 'd1' })).rejects.toMatchObject({
      message: expect.stringContaining('không có dòng Lỗi'),
    })
  })

  it('phiếu đã có biên bản còn hiệu lực → chặn, nói mã', async () => {
    vi.mocked(entriesRepo.listByDoc).mockResolvedValue([
      entry({ defect_qty: 1 }),
    ] as never)
    vi.mocked(ncrRepo.findActiveByDoc).mockResolvedValue({
      code: 'NCR-2026-0007',
    } as never)
    await expect(ncrService.create(user, { doc_id: 'd1' })).rejects.toMatchObject({
      message: expect.stringContaining('NCR-2026-0007'),
    })
  })
})

describe('ncrService.cancel', () => {
  it('đã huỷ rồi → chặn', async () => {
    vi.mocked(ncrRepo.findById).mockResolvedValue({
      code: 'NCR-2026-0001',
      cancelled_at: '2026-11-28',
    } as never)
    await expect(ncrService.cancel(user, 'n1', { reason: 'nhầm' })).rejects.toMatchObject(
      {
        message: expect.stringContaining('đã huỷ'),
      },
    )
  })
  it('huỷ ghi lý do đã cắt khoảng trắng', async () => {
    vi.mocked(ncrRepo.findById).mockResolvedValue({
      id: 'n1',
      code: 'NCR-2026-0001',
      cancelled_at: null,
    } as never)
    await ncrService.cancel(user, 'n1', { reason: '  lập nhầm phiếu ' })
    expect(ncrRepo.cancel).toHaveBeenCalledWith('n1', 'u1', 'lập nhầm phiếu')
  })
})
