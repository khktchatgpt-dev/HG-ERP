import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from '@/modules/core/users/users.repo'

/**
 * CẤU HÌNH CÔNG ĐOẠN — Q1 + Q2 bản vẽ dựng lại (duyệt 21/12/2026).
 *
 * Q1: thống kê (`production.output.record`) cấu hình được qua RBAC THẬT (chỉ giả lớp
 * truy vấn DB); tổ trưởng thì không. Q2: công đoạn đã có phiếu thì "Đếm bằng" bị chặn
 * TRƯỚC KHI GHI — với mọi người, kể cả quản trị; giữ nguyên đơn vị thì lưu bình thường.
 */
const perms = vi.hoisted(() => ({ keys: new Set<string>() }))
const repo = vi.hoisted(() => ({
  docs: {} as Record<string, number>,
  updateStage: vi.fn(async () => {}),
  createStage: vi.fn(
    async (s: { code: string; label: string; sort_order: number; meta: unknown }) => ({
      id: 's-moi',
      is_active: true,
      ...s,
    }),
  ),
  setOrder: vi.fn(async () => {}),
}))

vi.mock('@/modules/core/rbac/rbac.repo', () => ({
  rbacRepo: {
    permissionKeysForUser: vi.fn(async () => [...perms.keys]),
    roleKeysForUser: vi.fn(async () => ['production_stat']),
  },
  rbacAuditRepo: { insert: vi.fn(), listRecent: vi.fn() },
}))

const SON = {
  id: 's5',
  code: 'son',
  label: 'Sơn',
  sort_order: 5,
  is_active: true,
  meta: { count_level: 'cluster' },
}
const MAI = { ...SON, id: 's4', code: 'mai', label: 'Mài', sort_order: 4 }
// Hàn đứng trước: công đoạn ghép (đếm cụm đầu tiên) — đổi Mài không làm lệch mốc ghép.
const HAN = { ...SON, id: 's2', code: 'han', label: 'Hàn', sort_order: 2 }

vi.mock('./stage-config.repo', () => ({
  stageConfigRepo: {
    findStage: vi.fn(
      async (code: string) => ({ son: SON, mai: MAI, han: HAN })[code] ?? null,
    ),
    listStagesAll: vi.fn(async () => [HAN, MAI, SON]),
    listTeams: vi.fn(async () => []),
    listFieldsAll: vi.fn(async () => []),
    listDefectCodesAll: vi.fn(async () => []),
    clusterRoutes: vi.fn(async () => ({ cums: [], sp: [] })),
    docCountByStage: vi.fn(async () => repo.docs),
    docStatsByStage: vi.fn(async () =>
      Object.fromEntries(
        Object.entries(repo.docs).map(([k, n]) => [k, { n, last: '2026-12-19' }]),
      ),
    ),
    updateStage: repo.updateStage,
    createStage: repo.createStage,
    setOrder: repo.setOrder,
    setTeams: vi.fn(),
    replaceFields: vi.fn(),
    replaceDefectCodes: vi.fn(),
  },
}))

import { stageConfigService } from './stage-config.service'

const thongKe = {
  id: 'u-tk',
  role: 'employee',
  department_id: 't1',
  name: 'Thống kê',
} as unknown as User
const quanTri = { ...thongKe, id: 'u-ad', role: 'admin' } as unknown as User

const meta = (count_level: 'part' | 'cluster' | 'unit') => ({
  count_level,
  core: { defect: 'on', rework: 'on', kg: 'on', worker: 'on' } as const,
  input_from: null,
  dm_ns: null,
})

beforeEach(() => {
  perms.keys = new Set(['production.member', 'production.output.record'])
  repo.docs = { son: 127 }
  repo.updateStage.mockClear()
  repo.createStage.mockClear()
  repo.setOrder.mockClear()
})

describe('stageConfigService.create — thống kê thêm công đoạn (chủ dự án 22/12/2026)', () => {
  // Hàng GIGA có dán giấy: thống kê là người gặp hàng mới, phải tự thêm được.
  const danGiay = {
    code: 'dan_giay',
    label: 'Dán giấy',
    after: 'son',
    meta: meta('cluster'),
  }

  it('thống kê (ghi sổ) thêm Dán giấy ngay sau Sơn', async () => {
    await stageConfigService.create(thongKe, danGiay)
    expect(repo.createStage).toHaveBeenCalledOnce()
    expect(repo.setOrder).toHaveBeenCalledWith(
      ['han', 'mai', 'son', 'dan_giay'],
      expect.any(Array),
    )
  })

  it('tổ trưởng (không ghi sổ) bị từ chối, không ghi gì', async () => {
    perms.keys = new Set(['production.member', 'production.team.manage'])
    await expect(stageConfigService.create(thongKe, danGiay)).rejects.toThrow()
    expect(repo.createStage).not.toHaveBeenCalled()
  })
})

describe('stageConfigService.update — Q1 quyền thống kê', () => {
  it('thống kê (ghi sổ) sửa được cấu hình', async () => {
    await stageConfigService.update(thongKe, 'son', { label: 'Sơn' })
    expect(repo.updateStage).toHaveBeenCalledOnce()
  })

  it('tổ trưởng (không ghi sổ) bị từ chối, không ghi gì', async () => {
    perms.keys = new Set(['production.member', 'production.team.manage'])
    await expect(
      stageConfigService.update(thongKe, 'son', { label: 'Sơn' }),
    ).rejects.toThrow()
    expect(repo.updateStage).not.toHaveBeenCalled()
  })
})

describe('stageConfigService.update — Q2 khoá "Đếm bằng" khi đã có phiếu', () => {
  it('đổi Sơn (127 phiếu) từ cụm sang chi tiết: chặn TRƯỚC khi ghi, kể cả quản trị', async () => {
    for (const u of [thongKe, quanTri]) {
      await expect(
        stageConfigService.update(u, 'son', { meta: meta('part') }),
      ).rejects.toThrow(/127 phiếu đếm theo cụm/)
    }
    expect(repo.updateStage).not.toHaveBeenCalled()
  })

  it('giữ nguyên "Đếm bằng" thì lưu bình thường (đổi ô lõi, đầu vào…)', async () => {
    await stageConfigService.update(thongKe, 'son', { meta: meta('cluster') })
    expect(repo.updateStage).toHaveBeenCalledOnce()
  })

  it('công đoạn chưa có phiếu (Mài) thì đổi được', async () => {
    await stageConfigService.update(thongKe, 'mai', { meta: meta('part') })
    expect(repo.updateStage).toHaveBeenCalledOnce()
  })
})

describe('stageConfigService.update — đổi "Đếm bằng" phải giữ luật thứ tự (B2 21/12/2026)', () => {
  it('Mài (chưa có phiếu) sang đếm bộ khi Sơn đếm cụm đứng sau: chặn, kể cả quản trị', async () => {
    for (const u of [thongKe, quanTri]) {
      await expect(
        stageConfigService.update(u, 'mai', { meta: meta('unit') }),
      ).rejects.toThrow(/chặng thành phẩm/)
    }
    expect(repo.updateStage).not.toHaveBeenCalled()
  })

  it('payload trả về mang ngày ghi cuối cho trang công đoạn', async () => {
    const p = await stageConfigService.update(thongKe, 'son', { label: 'Sơn' })
    const son = p.stages.find((x) => x.code === 'son')!
    expect(son.doc_count).toBe(127)
    expect(son.doc_last).toBe('2026-12-19')
    expect(p.stages.find((x) => x.code === 'mai')!.doc_last).toBeNull()
  })
})
