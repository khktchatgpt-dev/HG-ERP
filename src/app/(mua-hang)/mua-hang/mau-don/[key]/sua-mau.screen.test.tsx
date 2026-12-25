// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { ToastProvider } from '@/components/ui/Toast'
import { cotGoc } from '@/lib/po-form'
import { SuaMauScreen } from './SuaMauScreen'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
}))
const api = vi.fn()
vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/api')>()),
  api: (...a: unknown[]) => api(...a),
}))
afterEach(() => {
  cleanup()
  api.mockReset()
})

/** Tiêu đề bảng xem trước (bảng thứ hai của màn). */
const phieu = () =>
  within(screen.getAllByRole('table')[1]).getAllByRole('columnheader').map((h) => h.textContent) // prettier-ignore

describe('sửa bộ cột mẫu đơn mua', () => {
  it('thêm, đổi tên, bỏ, đổi chỗ → phiếu xem trước đổi theo; lưu gửi đúng bộ cột', async () => {
    render(
      <ToastProvider>
        <SuaMauScreen
          ma="simple"
          template="simple"
          tuDat={false}
          daSua={false}
          ten="Đơn giản"
          cols={cotGoc('simple')}
          canManage
        />
      </ToastProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: '+ Mã sản phẩm' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Tên cột Mã sản phẩm' }), { target: { value: 'PO khách' } }) // prettier-ignore
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ cột Ghi chú' }))
    expect(phieu()).toContain('PO khách')
    expect(phieu()).not.toContain('Ghi chú')
    expect(screen.queryByRole('button', { name: 'Bỏ cột Thành tiền' })).toBeNull()

    // Đổi chỗ sai luật: báo tại chỗ, bấm Lưu không gọi máy chủ.
    fireEvent.click(screen.getByRole('button', { name: 'Đưa cột Đơn giá xuống' }))
    expect(screen.getByRole('alert').textContent).toContain('đơn giá')
    fireEvent.click(screen.getByRole('button', { name: 'Lưu mẫu' }))
    expect(api).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Đưa cột Đơn giá lên' }))

    fireEvent.click(screen.getByRole('button', { name: 'Lưu mẫu' }))
    await vi.waitFor(() => expect(api).toHaveBeenCalledTimes(1))
    const body = (api.mock.calls[0][1] as { body: { columns: { key: string; label?: string }[] } }).body // prettier-ignore
    expect(body.columns).toContainEqual({ key: 'x_masp', label: 'PO khách' })
    expect(body.columns.some((c) => c.key === '@note')).toBe(false)
  })
})
