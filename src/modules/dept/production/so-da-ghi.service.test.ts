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
vi.mock('./entry-doc-log.repo', () => ({ entryDocLogRepo: { insert: vi.fn() } }))
vi.mock('./entry-docs.repo', () => ({
  entryDocsRepo: { delete: vi.fn(), findById: vi.fn() },
}))
vi.mock('./production.repo', () => ({
  productionRepo: { findById: vi.fn(async () => ({ status: 'in_progress' })) },
}))
vi.mock('./defect-codes.repo', () => ({
  defectCodesRepo: {
    listActive: vi.fn(async () => [{ code: 'HAN_HO', label: 'Mối hàn hở' }]),
  },
}))
vi.mock('./ncr.repo', () => ({ ncrRepo: { findActiveByDoc: vi.fn(async () => null) } }))
vi.mock('@/modules/core/rbac/rbac.service', () => ({ canAction: vi.fn() }))

import { soDaGhiService } from './so-da-ghi.service'
import { entriesRepo } from './entries.repo'
import { entryDocsRepo } from './entry-docs.repo'
import { entryEditLogRepo } from './entry-edit-log.repo'
import { entryDocLogRepo } from './entry-doc-log.repo'
import { ncrRepo } from './ncr.repo'
import { productionRepo } from './production.repo'
import { canAction } from '@/modules/core/rbac/rbac.service'
import type { User } from '@/modules/core/users/users.repo'

const user = { id: 'u1', role: 'employee' } as User
const dong = (id: string, them: Record<string, unknown> = {}) => ({
  id,
  doc_id: 'd1',
  created_by: 'u1',
  team_department_id: 't1',
  entry_date: '2026-11-28',
  production_order_id: 'lsx1',
  stage: 'han',
  qty: 10,
  defect_qty: 0,
  rework_qty: 0,
  kg: null,
  dm_kg: null,
  note: null,
  defect_code: null,
  defect_reason: null,
  worker_name: null,
  component_name: 'Ống chân',
  ...them,
})

beforeEach(() => {
  vi.mocked(entriesRepo.listByIdsWithDm).mockReset()
  vi.mocked(entriesRepo.listByDoc).mockReset()
  vi.mocked(entriesRepo.update).mockReset()
  vi.mocked(entriesRepo.delete).mockReset()
  vi.mocked(entryDocsRepo.delete).mockReset()
  vi.mocked(entryDocsRepo.findById).mockResolvedValue({
    id: 'd1',
    doc_no: 'PBS-2026-0303',
    created_by: 'u1',
  } as never)
  vi.mocked(entryEditLogRepo.insert).mockReset()
  vi.mocked(entryDocLogRepo.insert).mockReset()
  vi.mocked(ncrRepo.findActiveByDoc).mockResolvedValue(null)
  vi.mocked(productionRepo.findById).mockResolvedValue({ status: 'in_progress' } as never)
  vi.mocked(canAction).mockResolvedValue(true)
})

describe('Lưu thay đổi gặp biên bản lỗi (0307)', () => {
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
    vi.mocked(entriesRepo.listByDoc).mockResolvedValue([dong('a'), dong('b')] as never)
    vi.mocked(ncrRepo.findActiveByDoc).mockResolvedValue({
      code: 'NCR-2026-0001',
      doc_no: 'X',
    } as never)
    const r = await soDaGhiService.save(user, { edits: [], deletes: ['a'] })
    expect(r).toMatchObject({ deleted: 1, docs_removed: 0 })
  })

  it('phiếu không có biên bản → xoá hết dòng thì xoá luôn đầu phiếu như cũ', async () => {
    vi.mocked(entriesRepo.listByIdsWithDm).mockResolvedValue([dong('a')] as never)
    vi.mocked(entriesRepo.listByDoc).mockResolvedValue([dong('a')] as never)
    const r = await soDaGhiService.save(user, { edits: [], deletes: ['a'] })
    expect(r).toMatchObject({ deleted: 1, docs_removed: 1 })
    expect(entryDocsRepo.delete).toHaveBeenCalledWith('d1')
    // Phiếu đã xoá thì không còn chỗ ghi lịch sử sửa.
    expect(entryDocLogRepo.insert).not.toHaveBeenCalled()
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
    // Gõ đúng nhãn trong danh mục → lưu thành MÃ, không lưu chữ.
    expect(entriesRepo.update).toHaveBeenCalledWith(
      'a',
      expect.objectContaining({ defect_code: 'HAN_HO', defect_reason: null }),
    )
  })
})

describe('Quyền sửa sổ đã ghi (Q4, 08/12/2026)', () => {
  it('thống kê sửa được dòng NGƯỜI KHÁC ghi', async () => {
    vi.mocked(entriesRepo.listByIdsWithDm).mockResolvedValue([
      dong('a', { created_by: 'nguoi-khac' }),
    ] as never)
    const r = await soDaGhiService.save(user, {
      edits: [{ id: 'a', qty: 12 }],
      deletes: [],
    })
    expect(r.updated).toBe(1)
    expect(entriesRepo.update).toHaveBeenCalledWith('a', { qty: 12, kg: null })
  })

  it('không có quyền ghi sản lượng → không sửa được, không ghi gì', async () => {
    vi.mocked(canAction).mockResolvedValue(false)
    vi.mocked(entriesRepo.listByIdsWithDm).mockResolvedValue([dong('a')] as never)
    await expect(
      soDaGhiService.save(user, { edits: [{ id: 'a', qty: 12 }], deletes: [] }),
    ).rejects.toMatchObject({ status: 403 })
    expect(entriesRepo.update).not.toHaveBeenCalled()
  })

  it('xoá HẾT dòng phiếu của người khác = xoá phiếu → chỉ người ghi + quản lý', async () => {
    vi.mocked(entriesRepo.listByIdsWithDm).mockResolvedValue([dong('a')] as never)
    vi.mocked(entriesRepo.listByDoc).mockResolvedValue([dong('a')] as never)
    vi.mocked(entryDocsRepo.findById).mockResolvedValue({
      id: 'd1',
      doc_no: 'PBS-2026-0303',
      created_by: 'nguoi-khac',
    } as never)
    await expect(
      soDaGhiService.save(user, { edits: [], deletes: ['a'] }),
    ).rejects.toMatchObject({ status: 403 })
    expect(entriesRepo.delete).not.toHaveBeenCalled()

    const ql = { id: 'q', role: 'manager' } as User
    const r = await soDaGhiService.save(ql, { edits: [], deletes: ['a'] })
    expect(r.docs_removed).toBe(1)
  })

  it('lệnh đã đóng → khoá, kể cả quản lý', async () => {
    vi.mocked(productionRepo.findById).mockResolvedValue({ status: 'completed' } as never)
    vi.mocked(entriesRepo.listByIdsWithDm).mockResolvedValue([dong('a')] as never)
    await expect(
      soDaGhiService.save({ id: 'q', role: 'admin' } as User, {
        edits: [{ id: 'a', qty: 1 }],
        deletes: [],
      }),
    ).rejects.toMatchObject({ message: expect.stringContaining('Lệnh đã đóng') })
  })
})

describe('Sửa dòng — Sửa lại, lý do, lịch sử sửa phiếu (0312)', () => {
  it('Sửa lại > 0 thì ô chữ là LÝ DO và bắt buộc', async () => {
    vi.mocked(entriesRepo.listByIdsWithDm).mockResolvedValue([dong('a')] as never)
    await expect(
      soDaGhiService.save(user, { edits: [{ id: 'a', rework_qty: 2 }], deletes: [] }),
    ).rejects.toMatchObject({ message: expect.stringContaining('lý do') })
    expect(entriesRepo.update).not.toHaveBeenCalled()

    await soDaGhiService.save(user, {
      edits: [{ id: 'a', rework_qty: 2, text: 'Lệch lỗ' }],
      deletes: [],
    })
    expect(entriesRepo.update).toHaveBeenCalledWith('a', {
      rework_qty: 2,
      defect_code: null,
      defect_reason: 'Lệch lỗ',
    })
  })

  it('hết Lỗi và Sửa lại → xoá mã / lý do lỗi, ô chữ quay về ghi chú', async () => {
    vi.mocked(entriesRepo.listByIdsWithDm).mockResolvedValue([
      dong('a', { defect_qty: 3, defect_code: 'HAN_HO' }),
    ] as never)
    await soDaGhiService.save(user, { edits: [{ id: 'a', defect_qty: 0 }], deletes: [] })
    expect(entriesRepo.update).toHaveBeenCalledWith('a', {
      defect_qty: 0,
      defect_code: null,
      defect_reason: null,
    })
  })

  it('dòng về 0 hết → chặn, bảo bấm Xoá dòng', async () => {
    vi.mocked(entriesRepo.listByIdsWithDm).mockResolvedValue([dong('a')] as never)
    await expect(
      soDaGhiService.save(user, { edits: [{ id: 'a', qty: 0 }], deletes: [] }),
    ).rejects.toMatchObject({ message: expect.stringContaining('Xoá dòng') })
  })

  it('ghi MỘT dòng lịch sử cho mỗi phiếu, chữ dựng từ số thật trước → sau', async () => {
    vi.mocked(entriesRepo.listByIdsWithDm).mockResolvedValue([
      dong('a'),
      dong('b', { component_name: 'Thanh ngang', qty: 4 }),
    ] as never)
    vi.mocked(entriesRepo.listByDoc).mockResolvedValue([
      dong('a'),
      dong('b'),
      dong('c'),
    ] as never)
    await soDaGhiService.save(user, {
      edits: [{ id: 'a', qty: 12 }],
      deletes: ['b'],
      reason: 'Đếm lại',
    })
    expect(entryDocLogRepo.insert).toHaveBeenCalledTimes(1)
    expect(entryDocLogRepo.insert).toHaveBeenCalledWith({
      doc_id: 'd1',
      actor_id: 'u1',
      reason: 'Đếm lại',
      changes: [
        { nhan: 'Ống chân · Đạt', truoc: '10', sau: '12' },
        { nhan: 'Thanh ngang', truoc: 'đạt 4', sau: 'xoá dòng' },
      ],
    })
  })

  it('gõ lại đúng số cũ → không ghi gì, không có lịch sử', async () => {
    vi.mocked(entriesRepo.listByIdsWithDm).mockResolvedValue([dong('a')] as never)
    const r = await soDaGhiService.save(user, {
      edits: [{ id: 'a', qty: 10 }],
      deletes: [],
    })
    expect(r.updated).toBe(0)
    expect(entriesRepo.update).not.toHaveBeenCalled()
    expect(entryDocLogRepo.insert).not.toHaveBeenCalled()
  })

  it('trang phiếu: dòng của phiếu khác → chặn; xoá hết dòng → bảo dùng Xoá phiếu', async () => {
    vi.mocked(entriesRepo.listByIdsWithDm).mockResolvedValue([dong('a')] as never)
    await expect(
      soDaGhiService.chuanBi(
        user,
        { edits: [{ id: 'a', qty: 1 }], deletes: [] },
        { docId: 'phieu-khac' },
      ),
    ).rejects.toMatchObject({ message: expect.stringContaining('không thuộc phiếu') })

    vi.mocked(entriesRepo.listByDoc).mockResolvedValue([dong('a')] as never)
    await expect(
      soDaGhiService.chuanBi(user, { edits: [], deletes: ['a'] }, { docId: 'd1' }),
    ).rejects.toMatchObject({ message: expect.stringContaining('Xoá phiếu') })
  })
})
