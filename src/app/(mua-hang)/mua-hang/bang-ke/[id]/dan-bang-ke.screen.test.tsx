// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/Toast'
import { DanBangKe } from './dan-bang-ke'
import type { KeHoachCtx } from './useKeHoachMua'

const api = vi.fn()
vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/api')>()),
  api: (...a: unknown[]) => api(...a),
}))
afterEach(cleanup)

/** Bỏ sót quy cách là "Thép tấm" | 1500x3000x3 rơi vào mã chung tính theo Kg. */
it('khớp mã bằng cả quy cách và đơn vị trên tờ, bày quy cách ở dòng', async () => {
  api.mockResolvedValue({ results: [{ match: null, candidates: [], confidence: null }] })
  const d = { bk: { lsx: { code: 'L1' } }, byId: new Map(), setMoDan: vi.fn() }
  render(
    <ToastProvider>
      <DanBangKe d={d as unknown as KeHoachCtx} />
    </ToastProvider>,
  )
  fireEvent.change(screen.getByLabelText('Vùng dán bảng kê'), {
    target: { value: 'Tên vật tư\tQuy cách\tĐVT\tSL\nThép tấm\t1500x3000x3\tTấm\t3' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Đọc vùng dán' }))
  expect(await screen.findByText('1500x3000x3')).toBeTruthy()
  expect(api.mock.calls[0][1].body.items[0]).toMatchObject({
    name: 'Thép tấm',
    spec: '1500x3000x3',
    unit: 'Tấm',
  })
})
