import { describe, expect, it, vi } from 'vitest'
import type { User } from '@/modules/core/users/users.repo'
import { docBoLocTon } from './bo-loc'

vi.mock('@/modules/dept/warehouse/phu-trach.service', () => ({
  phamViCuaToi: async () => ({ macDinh: true, nhom: { in: ['Vải'] } }),
}))

/** Trang lệnh của Kho mở Tồn kho bằng `?ro=all&q=<mã>` (27/12/2026). */
describe('docBoLocTon', () => {
  const user = { id: 'u1' } as User

  it('tra một mã: cả danh mục, mọi nhóm dù nhân viên mặc định "Nhóm của tôi"', async () => {
    const r = await docBoLocTon(user, { ro: 'all', q: 'BB-0090' })
    expect(r).toMatchObject({ ro: 'all', q: 'BB-0090', nhomHieuLuc: '' })
    expect(r.nhom).toBeUndefined()
  })

  it('không tìm: nhân viên đã được giao nhóm mở sẵn nhóm của mình, mã đang có tồn', async () => {
    expect(await docBoLocTon(user, {})).toMatchObject({
      ro: 'has',
      nhom: { in: ['Vải'] },
    })
  })
})
