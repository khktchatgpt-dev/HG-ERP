import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('./po-forms.repo', () => ({
  poFormsRepo: { list: vi.fn(), insert: vi.fn(), patch: vi.fn(), removeBase: vi.fn(), snapshot: vi.fn(), saveSnapshot: vi.fn() }, // prettier-ignore
}))
vi.mock('@/modules/core/rbac/rbac.service', () => ({ assertAction: vi.fn() }))
import { cotGoc } from '@/lib/po-form'
import { poFormsRepo } from './po-forms.repo'
import { poFormsService } from './po-forms.service'

const u = { id: 'u1' } as never
const repo = vi.mocked(poFormsRepo)
const mau = (o: object) => ({ id: 'f1', base_template: 'outsourcing', name: 'Nệm', is_base: false, columns: cotGoc('outsourcing'), updated_at: '', updated_by_name: null, ...o }) as never // prettier-ignore

beforeEach(() => {
  vi.resetAllMocks()
  repo.list.mockResolvedValue([])
})

describe('poFormsService', () => {
  it('sửa mẫu có sẵn: lần đầu thêm bản sửa, sửa về gốc thì xoá bản sửa', async () => {
    repo.insert.mockResolvedValue({ id: 'x' })
    const cols = cotGoc('simple').filter((c) => c.key !== '@note')
    await poFormsService.update(u, 'simple', { columns: cols })
    expect(repo.insert.mock.calls[0][0]).toMatchObject({ is_base: true, columns: cols })
    await poFormsService.update(u, 'simple', { columns: cotGoc('simple') })
    expect(repo.removeBase).toHaveBeenCalledWith('simple')
  })

  it('bộ cột sai bị chặn ở máy chủ', async () => {
    await expect(
      poFormsService.create(u, { base_template: 'simple', name: 'A B', columns: [{ key: '@name' }] }), // prettier-ignore
    ).rejects.toThrow('bắt buộc')
    expect(repo.insert).not.toHaveBeenCalled()
  })

  it('chụp: chưa sửa → null; bản sửa → form_id null; tự đặt → id; khác cách tính tiền → chặn', async () => {
    expect(await poFormsService.chup('outsourcing', null)).toBeNull()
    repo.list.mockResolvedValue([mau({}), mau({ id: 'b', is_base: true })])
    expect(await poFormsService.chup('outsourcing', undefined)).toMatchObject({ form_id: null }) // prettier-ignore
    expect(await poFormsService.chup('outsourcing', 'f1')).toMatchObject({ form_id: 'f1', form_name: 'Nệm' }) // prettier-ignore
    await expect(poFormsService.chup('simple', 'f1')).rejects.toThrow('cách tính tiền')
    await expect(poFormsService.chup('outsourcing', 'mat')).rejects.toThrow('không còn')
  })
})
