import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./entries.repo', () => ({
  entriesRepo: {
    listByIdsWithDm: vi.fn(),
    listByDoc: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}))
vi.mock('./entry-edit-log.repo', () => ({ entryEditLogRepo: { insert: vi.fn() } }))
vi.mock('./entry-docs.repo', () => ({ entryDocsRepo: { delete: vi.fn() } }))
vi.mock('./day-locks.repo', () => ({ dayLocksRepo: { find: vi.fn(async () => null) } }))
vi.mock('./production.repo', () => ({
  productionRepo: { findById: vi.fn(async () => ({ status: 'in_progress' })) },
}))
vi.mock('./defect-codes.repo', () => ({
  defectCodesRepo: { listActive: vi.fn(async () => []) },
}))
vi.mock('./ncr.repo', () => ({ ncrRepo: { findActiveByDoc: vi.fn(async () => null) } }))
vi.mock('./lsx-dossier.service', () => ({ lsxDossierService: { get: vi.fn() } }))
vi.mock('@/modules/core/departments/departments.repo', () => ({
  departmentsRepo: { list: vi.fn() },
}))

import { soDaGhiService } from './so-da-ghi.service'
import { entriesRepo } from './entries.repo'
import { entryDocsRepo } from './entry-docs.repo'
import { entryEditLogRepo } from './entry-edit-log.repo'
import { ncrRepo } from './ncr.repo'
import type { User } from '@/modules/core/users/users.repo'

const user = { id: 'u1', role: 'employee' } as User
const dong = (id: string) => ({
  id,
  doc_id: 'd1',
  created_by: 'u1',
  team_department_id: 't1',
  entry_date: '2026-11-28',
  production_order_id: 'lsx1',
  stage: 'han',
  qty: 10,
  defect_qty: 0,
  kg: null,
  dm_kg: null,
})

beforeEach(() => {
  vi.mocked(entriesRepo.listByIdsWithDm).mockReset()
  vi.mocked(entriesRepo.delete).mockReset()
  vi.mocked(entryDocsRepo.delete).mockReset()
  vi.mocked(entryEditLogRepo.insert).mockReset()
  vi.mocked(ncrRepo.findActiveByDoc).mockResolvedValue(null)
})

describe('Sổ theo ngày — Lưu thay đổi gặp biên bản lỗi (0307)', () => {
  it('xoá HẾT dòng của phiếu đang có biên bản → chặn, không ghi gì', async () => {
    vi.mocked(entriesRepo.listByIdsWithDm).mockResolvedValue([
      dong('a'),
      dong('b'),
    ] as never)
    vi.mocked(entriesRepo.listByDoc).mockResolvedValue([dong('a'), dong('b')] as never)
    vi.mocked(ncrRepo.findActiveByDoc).mockResolvedValue({
      code: 'NCR-2026-0001',
      doc_no: 'PBS-2026-0303',
    } as never)
    await expect(
      soDaGhiService.save(user, { edits: [], deletes: ['a', 'b'] }),
    ).rejects.toMatchObject({ message: expect.stringContaining('NCR-2026-0001') })
    expect(entriesRepo.delete).not.toHaveBeenCalled()
    expect(entryDocsRepo.delete).not.toHaveBeenCalled()
  })

  it('xoá BỚT dòng của phiếu có biên bản → cho (biên bản báo "sổ đã đổi")', async () => {
    vi.mocked(entriesRepo.listByIdsWithDm).mockResolvedValue([dong('a')] as never)
    vi.mocked(entriesRepo.listByDoc)
      .mockResolvedValueOnce([dong('a'), dong('b')] as never) // lúc gác
      .mockResolvedValueOnce([dong('b')] as never) // sau khi xoá
    vi.mocked(ncrRepo.findActiveByDoc).mockResolvedValue({
      code: 'NCR-2026-0001',
      doc_no: 'X',
    } as never)
    const r = await soDaGhiService.save(user, { edits: [], deletes: ['a'] })
    expect(r).toMatchObject({ deleted: 1, docs_removed: 0 })
  })

  it('phiếu không có biên bản → xoá hết dòng thì xoá luôn đầu phiếu như cũ', async () => {
    vi.mocked(entriesRepo.listByIdsWithDm).mockResolvedValue([dong('a')] as never)
    vi.mocked(entriesRepo.listByDoc).mockResolvedValue([] as never)
    const r = await soDaGhiService.save(user, { edits: [], deletes: ['a'] })
    expect(r).toMatchObject({ deleted: 1, docs_removed: 1 })
    expect(entryDocsRepo.delete).toHaveBeenCalledWith('d1')
  })
})

describe('Lưu thay đổi — nhật ký sửa sổ (0308)', () => {
  it('dòng đổi số ghi trước → sau + lý do + người sửa; dòng chỉ đổi người làm thì không ghi', async () => {
    vi.mocked(entriesRepo.listByIdsWithDm).mockResolvedValue([
      dong('a'),
      dong('b'),
    ] as never)
    await soDaGhiService.save(user, {
      edits: [
        { id: 'a', qty: 7, defect_qty: 3, text: 'Mối hàn hở' },
        { id: 'b', worker_name: 'Lan' },
      ],
      deletes: [],
      reason: 'Thống kê gõ nhầm',
    })
    expect(entryEditLogRepo.insert).toHaveBeenCalledWith([
      {
        entry_id: 'a',
        production_order_id: 'lsx1',
        stage: 'han',
        entry_date: '2026-11-28',
        qty_before: 10,
        qty_after: 7,
        defect_before: 0,
        defect_after: 3,
        reason: 'Thống kê gõ nhầm',
        actor_id: 'u1',
      },
    ])
  })
})
