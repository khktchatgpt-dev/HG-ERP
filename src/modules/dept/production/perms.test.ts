import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from '@/modules/core/users/users.repo'

/**
 * AI được "Khởi tạo hồ sơ SP" từ bảng chi tiết của lệnh (`canSeedProfile`).
 *
 * Chủ dự án đổi 08/12/2026: thống kê định hình thì bảng của họ thành định mức — chưa
 * có Kỹ thuật khai hồ sơ. Test dựng đúng bộ quyền đo trên DB thật qua RBAC THẬT (chỉ
 * giả lớp truy vấn), để ai siết / nới luật ở `perms.ts` thì thấy ngay vai nào đổi.
 */
const perms = vi.hoisted(() => ({ keys: new Set<string>() }))

vi.mock('@/modules/core/rbac/rbac.repo', () => ({
  rbacRepo: {
    permissionKeysForUser: vi.fn(async () => [...perms.keys]),
    roleKeysForUser: vi.fn(async () => []),
  },
  rbacAuditRepo: { insert: vi.fn(), listRecent: vi.fn() },
}))
vi.mock('@/events/bus', () => ({ emit: vi.fn() }))

import { canEditComponents, canSeedProfile } from './perms'

const nguoi = (id: string) =>
  ({ id, role: 'employee', department_id: null, name: id }) as unknown as User

beforeEach(() => {
  perms.keys = new Set()
})

describe('canSeedProfile — ai được đẩy bảng định hình lên hồ sơ SP', () => {
  it('thống kê (production_stat, đo 08/12/2026) định hình được thì khởi tạo được', async () => {
    perms.keys = new Set([
      'production.member',
      'production.output.record',
      'production.components.edit',
    ])
    expect(await canEditComponents(nguoi('tk'))).toBe(true)
    expect(await canSeedProfile(nguoi('tk'))).toBe(true)
  })

  it('Kỹ thuật và Kế hoạch vẫn khởi tạo được như trước', async () => {
    perms.keys = new Set(['technical.edit'])
    expect(await canSeedProfile(nguoi('kt'))).toBe(true)
    perms.keys = new Set(['production.plan.manage'])
    expect(await canSeedProfile(nguoi('kh'))).toBe(true)
  })

  it('tổ xưởng chỉ ghi sổ (không định hình) thì KHÔNG', async () => {
    perms.keys = new Set(['production.member', 'production.output.record'])
    expect(await canSeedProfile(nguoi('to'))).toBe(false)
  })
})
