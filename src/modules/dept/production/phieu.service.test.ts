import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./entries.repo', () => ({
  entriesRepo: {
    listByIdsWithDm: vi.fn(),
    listByDoc: vi.fn(),
    listForReview: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    patchByDoc: vi.fn(),
  },
}))
vi.mock('./entries.service', () => ({ entriesService: { deleteDoc: vi.fn() } }))
vi.mock('./entry-edit-log.repo', () => ({ entryEditLogRepo: { insert: vi.fn() } }))
vi.mock('./entry-doc-log.repo', () => ({
  entryDocLogRepo: { insert: vi.fn(), listByDoc: vi.fn(async () => []) },
}))
vi.mock('./entry-docs.repo', () => ({
  entryDocsRepo: {
    findById: vi.fn(),
    findFullByNo: vi.fn(),
    neighbors: vi.fn(async () => ({ truoc: 'PBS-2026-1126', sau: null })),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}))
vi.mock('./production.repo', () => ({
  productionRepo: {
    findById: vi.fn(),
    listStages: vi.fn(async () => [
      { code: 'phoi', label: 'Phôi' },
      { code: 'son', label: 'Sơn' },
    ]),
  },
}))
vi.mock('./defect-codes.repo', () => ({
  defectCodesRepo: { listActive: vi.fn(async () => []) },
  codesForStage: vi.fn(() => []),
}))
vi.mock('./ncr.repo', () => ({
  ncrRepo: {
    findActiveByDoc: vi.fn(async () => null),
    listByDocs: vi.fn(async () => []),
  },
}))
vi.mock('./lsx-dossier.service', () => ({ lsxDossierService: { get: vi.fn() } }))
vi.mock('@/modules/core/departments/departments.repo', () => ({
  departmentsRepo: {
    list: vi.fn(async () => [
      { id: 't-phoi', name: 'Tổ Phôi', workspace_id: 'production', stage_code: 'phoi' },
      {
        id: 't-phoi2',
        name: 'Tổ Phôi 2',
        workspace_id: 'production',
        stage_code: 'phoi',
      },
      { id: 't-son', name: 'Tổ Sơn Sắt', workspace_id: 'production', stage_code: 'son' },
    ]),
  },
}))
vi.mock('@/modules/core/rbac/rbac.service', () => ({ canAction: vi.fn() }))
vi.mock('@/lib/local-date', () => ({ vnTodayIso: () => '2026-12-08' }))

import { phieuService } from './phieu.service'
import { entriesRepo } from './entries.repo'
import { entriesService } from './entries.service'
import { entryDocsRepo } from './entry-docs.repo'
import { entryDocLogRepo } from './entry-doc-log.repo'
import { entryEditLogRepo } from './entry-edit-log.repo'
import { productionRepo } from './production.repo'
import { lsxDossierService } from './lsx-dossier.service'
import { canAction } from '@/modules/core/rbac/rbac.service'
import type { User } from '@/modules/core/users/users.repo'

const user = { id: 'u1', role: 'employee' } as User
const DOC = {
  id: 'd1',
  doc_no: 'PBS-2026-1127',
  production_order_id: 'lsx1',
  stage: 'phoi',
  team_department_id: 't-phoi',
  entry_date: '2026-12-07',
  shift: null,
  worker_count: 1,
  hours_per_worker: 2,
  labor_hours: 2,
  note: null,
  created_by: 'loan',
  created_at: '2026-12-07T08:38:00Z',
}
const dong = (id: string, them: Record<string, unknown> = {}) => ({
  id,
  doc_id: 'd1',
  created_by: 'loan',
  team_department_id: 't-phoi',
  entry_date: '2026-12-07',
  production_order_id: 'lsx1',
  component_id: `c-${id}`,
  stage: 'phoi',
  qty: 126,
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
const KHONG = { dau: {}, edits: [], deletes: [] }

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(entryDocsRepo.findById).mockResolvedValue(DOC as never)
  vi.mocked(entryDocsRepo.patch).mockResolvedValue(undefined)
  vi.mocked(entriesRepo.patchByDoc).mockResolvedValue(undefined)
  vi.mocked(entriesRepo.listByIdsWithDm).mockResolvedValue([] as never)
  vi.mocked(entriesRepo.listByDoc).mockResolvedValue([dong('a'), dong('b')] as never)
  vi.mocked(productionRepo.findById).mockResolvedValue({ status: 'in_progress' } as never)
  vi.mocked(canAction).mockResolvedValue(true)
})

describe('Lưu thay đổi — đầu phiếu', () => {
  it('đổi NGÀY: ghi đầu phiếu, chép ngày xuống mọi dòng, một dòng lịch sử', async () => {
    const r = await phieuService.save(user, 'd1', {
      ...KHONG,
      dau: { entry_date: '2026-12-05' },
    })
    expect(r).toEqual({ doi: 1 })
    expect(entryDocsRepo.patch).toHaveBeenCalledWith('d1', { entry_date: '2026-12-05' })
    expect(entriesRepo.patchByDoc).toHaveBeenCalledWith('d1', {
      entry_date: '2026-12-05',
    })
    expect(entryDocLogRepo.insert).toHaveBeenCalledWith({
      doc_id: 'd1',
      actor_id: 'u1',
      reason: null,
      changes: [{ nhan: 'Ngày ghi sổ', truoc: '07/12/2026', sau: '05/12/2026' }],
    })
  })

  it('ngày sau hôm nay → chặn, không ghi gì', async () => {
    await expect(
      phieuService.save(user, 'd1', { ...KHONG, dau: { entry_date: '2026-12-09' } }),
    ).rejects.toMatchObject({ message: expect.stringContaining('sau hôm nay') })
    expect(entryDocsRepo.patch).not.toHaveBeenCalled()
  })

  it('đổi TỔ: chỉ nhận tổ của đúng công đoạn; chép tổ xuống dòng', async () => {
    await expect(
      phieuService.save(user, 'd1', { ...KHONG, dau: { team_department_id: 't-son' } }),
    ).rejects.toMatchObject({ message: expect.stringContaining('công đoạn') })
    expect(entryDocsRepo.patch).not.toHaveBeenCalled()

    await phieuService.save(user, 'd1', {
      ...KHONG,
      dau: { team_department_id: 't-phoi2' },
    })
    expect(entriesRepo.patchByDoc).toHaveBeenCalledWith('d1', {
      team_department_id: 't-phoi2',
    })
    expect(vi.mocked(entryDocLogRepo.insert).mock.calls[0][0].changes).toEqual([
      { nhan: 'Tổ', truoc: 'Tổ Phôi', sau: 'Tổ Phôi 2' },
    ])
  })

  it('xoá trắng giờ công được (không bắt buộc); ghi chú + lý do sửa vào lịch sử', async () => {
    await phieuService.save(user, 'd1', {
      dau: { worker_count: null, hours_per_worker: null, note: 'bù ca' },
      edits: [],
      deletes: [],
      reason: 'ghi nhầm',
    })
    expect(entryDocsRepo.patch).toHaveBeenCalledWith('d1', {
      worker_count: null,
      hours_per_worker: null,
      note: 'bù ca',
    })
    // Ngày / tổ không đổi → không đụng tới dòng.
    expect(entriesRepo.patchByDoc).not.toHaveBeenCalled()
    expect(vi.mocked(entryDocLogRepo.insert).mock.calls[0][0]).toMatchObject({
      reason: 'ghi nhầm',
      changes: [
        { nhan: 'Số công nhân', truoc: '1', sau: '—' },
        { nhan: 'Giờ mỗi người', truoc: '2', sau: '—' },
        { nhan: 'Ghi chú', truoc: '—', sau: 'bù ca' },
      ],
    })
  })

  it('gửi lại đúng giá trị đang lưu → không ghi, không lịch sử', async () => {
    const r = await phieuService.save(user, 'd1', {
      ...KHONG,
      dau: { entry_date: '2026-12-07', worker_count: 1 },
    })
    expect(r).toEqual({ doi: 0 })
    expect(entryDocsRepo.patch).not.toHaveBeenCalled()
    expect(entryDocLogRepo.insert).not.toHaveBeenCalled()
  })

  it('dòng không chép được ngày mới → trả đầu phiếu về như cũ rồi báo lỗi', async () => {
    vi.mocked(entriesRepo.patchByDoc).mockRejectedValue(new Error('mất kết nối'))
    await expect(
      phieuService.save(user, 'd1', { ...KHONG, dau: { entry_date: '2026-12-05' } }),
    ).rejects.toThrow('mất kết nối')
    expect(entryDocsRepo.patch).toHaveBeenLastCalledWith('d1', {
      entry_date: '2026-12-07',
      team_department_id: 't-phoi',
    })
    expect(entryDocLogRepo.insert).not.toHaveBeenCalled()
  })
})

describe('Lưu thay đổi — đầu phiếu + dòng cùng lượt', () => {
  it('dòng sai thì ĐẦU PHIẾU cũng không ghi (gác trước, ghi sau)', async () => {
    vi.mocked(entriesRepo.listByIdsWithDm).mockResolvedValue([dong('a')] as never)
    await expect(
      phieuService.save(user, 'd1', {
        dau: { entry_date: '2026-12-05' },
        edits: [{ id: 'a', qty: 0 }],
        deletes: [],
      }),
    ).rejects.toMatchObject({ message: expect.stringContaining('Xoá dòng') })
    expect(entryDocsRepo.patch).not.toHaveBeenCalled()
    expect(entriesRepo.update).not.toHaveBeenCalled()
  })

  it('một dòng lịch sử gồm cả đầu phiếu lẫn dòng; nhật ký 0308 mang NGÀY MỚI', async () => {
    vi.mocked(entriesRepo.listByIdsWithDm).mockResolvedValue([
      dong('a'),
      dong('b', { component_name: 'Thanh ngang' }),
    ] as never)
    vi.mocked(entriesRepo.listByDoc).mockResolvedValue([
      dong('a'),
      dong('b'),
      dong('c'),
    ] as never)
    const r = await phieuService.save(user, 'd1', {
      dau: { entry_date: '2026-12-05' },
      edits: [{ id: 'a', qty: 130 }],
      deletes: ['b'],
    })
    expect(r).toEqual({ doi: 3 })
    expect(entryDocLogRepo.insert).toHaveBeenCalledTimes(1)
    expect(vi.mocked(entryDocLogRepo.insert).mock.calls[0][0].changes).toEqual([
      { nhan: 'Ngày ghi sổ', truoc: '07/12/2026', sau: '05/12/2026' },
      { nhan: 'Ống chân · Đạt', truoc: '126', sau: '130' },
      { nhan: 'Thanh ngang', truoc: 'đạt 126', sau: 'xoá dòng' },
    ])
    expect(vi.mocked(entryEditLogRepo.insert).mock.calls[0][0]).toMatchObject([
      { entry_id: 'a', entry_date: '2026-12-05', qty_before: 126, qty_after: 130 },
    ])
    expect(entriesRepo.delete).toHaveBeenCalledWith('b')
  })

  it('xoá hết dòng trên trang phiếu → bảo dùng nút Xoá phiếu', async () => {
    vi.mocked(entriesRepo.listByIdsWithDm).mockResolvedValue([
      dong('a'),
      dong('b'),
    ] as never)
    await expect(
      phieuService.save(user, 'd1', { dau: {}, edits: [], deletes: ['a', 'b'] }),
    ).rejects.toMatchObject({ message: expect.stringContaining('Xoá phiếu') })
    expect(entriesRepo.delete).not.toHaveBeenCalled()
  })
})

describe('Lưu thay đổi — quyền và khoá', () => {
  it('thống kê sửa được phiếu người khác ghi (Q4)', async () => {
    await expect(
      phieuService.save(user, 'd1', { ...KHONG, dau: { note: 'x' } }),
    ).resolves.toEqual({ doi: 1 })
  })

  it('không có quyền ghi sản lượng → 403', async () => {
    vi.mocked(canAction).mockResolvedValue(false)
    await expect(
      phieuService.save(user, 'd1', { ...KHONG, dau: { note: 'x' } }),
    ).rejects.toMatchObject({ status: 403 })
    expect(entryDocsRepo.patch).not.toHaveBeenCalled()
  })

  it('lệnh đã hoàn thành → phiếu không sửa được nữa, kể cả quản trị (Q5)', async () => {
    vi.mocked(productionRepo.findById).mockResolvedValue({ status: 'completed' } as never)
    await expect(
      phieuService.save({ id: 'ad', role: 'admin' } as User, 'd1', {
        ...KHONG,
        dau: { note: 'x' },
      }),
    ).rejects.toMatchObject({ message: expect.stringContaining('Lệnh đã hoàn thành') })
  })
})

describe('Xoá phiếu', () => {
  const hoSo = (shipped: number) =>
    ({
      lsx: { id: 'lsx1', status: 'in_progress' },
      lines: [
        {
          product_code: 'S0010HG-IR',
          product_name: 'IBIZA Sofa',
          qty: 126,
          rows: [
            {
              id: 'c-a',
              total_needed: 3060,
              cells: { phoi: { done: 200, shipped } },
            },
          ],
        },
      ],
    }) as never
  const dongXem = () => [
    { ...dong('a'), component_cluster: null, component_sort: 1, component_dm_kg: null },
  ]

  it('hàng đã giao tổ sau → chặn, nói đảo phiếu giao trước', async () => {
    vi.mocked(entriesRepo.listForReview).mockResolvedValue(dongXem() as never)
    vi.mocked(lsxDossierService.get).mockResolvedValue(hoSo(100))
    await expect(phieuService.delete(user, 'd1')).rejects.toMatchObject({
      message: expect.stringContaining('đảo phiếu giao trước'),
    })
    expect(entriesService.deleteDoc).not.toHaveBeenCalled()
  })

  it('chưa giao gì → giao cho cửa gác cũ (người ghi + quản lý, lệnh, biên bản lỗi)', async () => {
    vi.mocked(entriesRepo.listForReview).mockResolvedValue(dongXem() as never)
    vi.mocked(lsxDossierService.get).mockResolvedValue(hoSo(0))
    await phieuService.delete(user, 'd1')
    expect(entriesService.deleteDoc).toHaveBeenCalledWith(user, 'd1')
  })
})

describe('Đọc trang phiếu', () => {
  it('số phiếu không có → null; có → đủ đầu phiếu, dòng, quyền, phiếu kề', async () => {
    vi.mocked(entryDocsRepo.findFullByNo).mockResolvedValueOnce(null)
    expect(await phieuService.get(user, 'PBS-0000')).toBeNull()

    vi.mocked(entryDocsRepo.findFullByNo).mockResolvedValue({
      ...DOC,
      lsx_code: '02/26-27 - ROSCO',
      lsx_status: 'in_progress',
      team_name: 'Tổ Phôi',
      created_by_name: 'Kim Loan',
      nhap_bu: false,
    } as never)
    vi.mocked(entriesRepo.listForReview).mockResolvedValue([
      {
        ...dong('a'),
        component_cluster: null,
        component_sort: 2,
        component_dm_kg: null,
        created_at: '2026-12-07T08:38:00Z',
      },
    ] as never)
    vi.mocked(lsxDossierService.get).mockResolvedValue({
      lsx: { id: 'lsx1', status: 'in_progress' },
      lines: [
        {
          product_code: 'S0010HG-IR',
          product_name: 'IBIZA Sofa',
          qty: 126,
          rows: [
            { id: 'c-a', total_needed: 3060, cells: { phoi: { done: 126, shipped: 0 } } },
          ],
        },
      ],
    } as never)
    const p = (await phieuService.get(user, ' PBS-2026-1127 ', { lap: true }))!
    expect(p.doc).toMatchObject({
      doc_no: 'PBS-2026-1127',
      stage_label: 'Phôi',
      team_name: 'Tổ Phôi',
      created_by_name: 'Kim Loan',
    })
    expect(p.lines).toMatchObject([
      {
        id: 'a',
        product_code: 'S0010HG-IR',
        needed: 3060,
        done: 126,
        shipped: 0,
        qty: 126,
      },
    ])
    expect(p.teams.map((t) => t.name)).toEqual(['Tổ Phôi', 'Tổ Phôi 2'])
    expect(p.ke).toEqual({ truoc: 'PBS-2026-1126', sau: null })
    // Thống kê khác người ghi: sửa được, KHÔNG xoá được.
    expect(p.quyen).toEqual({ sua: true, xoa: false })
    expect(p.closed).toBe(false)
    expect(p.lap_san).toBe(true)
  })

  it('mã HAI dòng lệnh (hai đợt giao): Cần / Đã làm là tổng cả lệnh, dòng cùng chi tiết đứng liền nhau', async () => {
    vi.mocked(entryDocsRepo.findFullByNo).mockResolvedValue({
      ...DOC,
      lsx_code: '02/26-27 - ROSCO',
      lsx_status: 'in_progress',
      team_name: 'Tổ Phôi',
      created_by_name: 'Kim Loan',
      nhap_bu: false,
    } as never)
    const e = (id: string, comp: string, ten: string, sort: number, qty: number) => ({
      ...dong(id, { component_id: comp, component_name: ten, qty }),
      component_cluster: 'Chân giữa',
      component_sort: sort,
      component_dm_kg: null,
      created_at: '2026-12-07T08:38:00Z',
    })
    // Thứ tự đọc từ DB: theo dòng lệnh (đợt 1 hết rồi mới tới đợt 2).
    vi.mocked(entriesRepo.listForReview).mockResolvedValue([
      e('a1', 'ong-1', 'Ống chân', 1, 108),
      e('b1', 'pat-1', 'Pát đế chân', 2, 54),
      e('a2', 'ong-2', 'Ống chân', 1, 12),
    ] as never)
    const row = (id: string, ten: string, can: number, done: number) => ({
      id,
      tier: 'part',
      name: ten,
      cluster: 'Chân giữa',
      total_needed: can,
      cells: { phoi: { done, shipped: 0 } },
    })
    vi.mocked(lsxDossierService.get).mockResolvedValue({
      lsx: { id: 'lsx1', status: 'in_progress' },
      lines: [
        {
          product_code: '2723876-A',
          product_name: 'IBIZA Sofa',
          qty: 54,
          rows: [row('ong-1', 'Ống chân', 108, 108), row('pat-1', 'Pát đế chân', 54, 54)],
        },
        {
          product_code: '2723876-A',
          product_name: 'IBIZA Sofa',
          qty: 1810,
          // Tên lệch hoa thường / khoảng trắng vẫn là một chi tiết (cùng khoá Bảng chi tiết).
          rows: [
            row('ong-2', 'ống  chân', 3620, 12),
            row('pat-2', 'Pát đế chân', 1810, 0),
          ],
        },
      ],
    } as never)
    const p = (await phieuService.get(user, 'PBS-2026-1127'))!
    expect(
      p.lines.map((l) => [l.id, l.name, l.needed, l.done, l.needed_ma, l.done_ma]),
    ).toEqual([
      ['a1', 'Ống chân', 108, 108, 3728, 120],
      ['a2', 'Ống chân', 3620, 12, 3728, 120],
      ['b1', 'Pát đế chân', 54, 54, 1864, 54],
    ])
    // Không còn trường nào mang nhãn đợt xuống màn.
    expect(p.lines.every((l) => !('dot' in l))).toBe(true)
  })

  it('lệnh đã đóng → chỉ xem, kể cả người có quyền', async () => {
    vi.mocked(entryDocsRepo.findFullByNo).mockResolvedValue({
      ...DOC,
      lsx_code: 'L',
      lsx_status: 'completed',
      team_name: 'Tổ Phôi',
      created_by_name: 'Kim Loan',
      nhap_bu: false,
    } as never)
    vi.mocked(entriesRepo.listForReview).mockResolvedValue([] as never)
    vi.mocked(lsxDossierService.get).mockRejectedValue(new Error('x'))
    const p = (await phieuService.get(user, 'PBS-2026-1127'))!
    expect(p.closed).toBe(true)
    expect(p.quyen.sua).toBe(false)
  })
})
