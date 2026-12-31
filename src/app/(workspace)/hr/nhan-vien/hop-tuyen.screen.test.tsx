// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.fn()
vi.mock('@/lib/api', () => ({
  api: (...a: unknown[]) => api(...a),
  apiErrorText: (e: unknown) => String(e),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))
import { HopTuyen } from './hop-tuyen'
import type { DsCtx } from './useNhanVienDs'

const moi = [
  { id: 'm5', may: '.205', ma: '5', ten: 'Le Thi Xuan Binh', dau: '2026-12-24', cuoi: '2026-12-31', luot: 13 }, // prettier-ignore
  { id: 'm32', may: '.205', ma: '32', ten: 'Tran Van Mau', dau: '2026-12-24', cuoi: '2026-12-31', luot: 13 }, // prettier-ignore
  { id: 'c7048', may: '.201', ma: '7048', ten: 'TRAN VAN MAU', dau: '2026-12-03', cuoi: '2026-12-23', luot: 37 }, // prettier-ignore
]
const d = {
  h: {
    homNay: '2026-12-31',
    nv: {
      rieng: false,
      cas: [{ id: 'ca', ten: 'Ca ngày', gio: '07:00–16:00' }],
      ds: [{ code: '5', chucDanh: null }],
      boPhan: ['Tổ Hoàn Thiện'],
    },
  },
  tuyenTuMa: null,
  setBao: vi.fn(),
  setMoTuyen: vi.fn(),
} as unknown as DsCtx

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
beforeEach(async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  api.mockReset()
  api.mockImplementation(async (_u: string, o?: { method?: string }) =>
    o?.method === 'POST' ? { id: 'e1', code: 'HG-26051', luuRieng: null } : moi,
  )
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  await act(async () => root.render(<HopTuyen d={d} />))
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

const o = (id: string) => host.querySelector<HTMLInputElement>(`#${id}`)!
const nut = (chu: string) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent!.includes(chu))!
async function go(id: string, v: string) {
  const el = o(id)
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const bam = (b: HTMLElement) => act(async () => b.click())

describe('hộp Tuyển vào — mã HG tách ID máy', () => {
  it('chọn ID máy mới + máy cũ của cùng người, gửi mã HG và cả hai dòng máy', async () => {
    await bam(nut('Tran Van Mau'))
    // Số ở máy cũ cùng tên nổi lên ngay dưới dòng vừa chọn.
    const ds = [...host.querySelectorAll('.goiy button')].map((b) => b.textContent!)
    expect(ds[0]).toContain('32')
    expect(ds[1]).toContain('7048')
    await bam(nut('TRAN VAN MAU'))
    expect(o('tv-ngayVao').value).toBe('03/12/2026')
    await go('tv-ma', 'hg26051')
    await go('tv-ten', 'Trần Văn Mẫu')
    await go('tv-boPhan', 'Tổ Hoàn Thiện')
    await bam(nut('thêm người nữa'))
    const goi = api.mock.calls.find((c) => c[1]?.method === 'POST')![1].body
    expect(goi).toMatchObject({
      code: 'HG-26051',
      full_name: 'Trần Văn Mẫu',
      hire_date: '2026-12-03',
      device_user_ids: ['m32', 'c7048'],
    })
    // Người kế tiếp: hai ID vừa ghép không bày lại.
    expect(host.querySelector('.goiy')!.textContent).not.toContain('7048')
  })
  it('gõ số máy vào ô mã nhân viên thì không lưu', async () => {
    await go('tv-ma', '32')
    await go('tv-ten', 'Trần Văn Mẫu')
    await go('tv-boPhan', 'Tổ Hoàn Thiện')
    await bam(nut('thêm người nữa'))
    expect(api.mock.calls.some((c) => c[1]?.method === 'POST')).toBe(false)
    expect(host.textContent).toContain('HG-26051')
  })
})
