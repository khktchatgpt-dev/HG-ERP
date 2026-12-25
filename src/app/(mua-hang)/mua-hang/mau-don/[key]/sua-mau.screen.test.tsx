// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { ToastProvider } from '@/components/ui/Toast'
import { cotGoc } from '@/lib/po-form'
import { poFormUpdateSchema } from '@/modules/dept/supply/po-forms.schema'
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

/** Tiêu đề bảng hàng của phiếu. */
const phieu = () =>
  within(screen.getByRole('table')).getAllByRole('columnheader').map((h) => h.textContent) // prettier-ignore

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
    const nut = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
    // Thêm vào ngay bên phải cột đang chọn, và chọn luôn cột vừa thêm.
    nut('ĐVT')
    nut('+ Mã sản phẩm')
    expect(phieu()[phieu().indexOf('ĐVT') + 1]).toBe('Mã sản phẩm')
    const ten = screen.getByRole('textbox', { name: 'Tên cột đang chọn' })
    fireEvent.change(ten, { target: { value: 'PO khách' } })
    expect(screen.getByText('Chưa lưu')).toBeTruthy()
    nut('Ghi chú')
    nut('Bỏ cột')
    expect(phieu()).toContain('PO khách')
    expect(phieu()).not.toContain('Ghi chú')

    // Cột bắt buộc không bỏ được, bấm vào thì nói vì sao.
    nut('Đơn giá (VND)')
    nut('Bỏ cột')
    expect(phieu()).toContain('Đơn giá (VND)')
    expect(screen.getByRole('status').textContent).toContain('không bỏ được')

    // Đổi chỗ sai luật: giữ nguyên bảng, báo tại chỗ.
    const truoc = phieu()
    nut('Sang phải →')
    expect(phieu()).toEqual(truoc)
    expect(screen.getByRole('alert').textContent).toContain('Chưa đổi chỗ được')

    // Kéo tiêu đề để đổi chỗ.
    const th = (n: string) => screen.getByRole('columnheader', { name: n })
    screen.getAllByRole('columnheader').forEach((h, k) => {
      h.getBoundingClientRect = () => ({ left: k * 100, right: k * 100 + 100 }) as DOMRect
    })
    const giua = (n: string) => phieu().indexOf(n) * 100 + 50
    const dich = giua('ĐVT')
    fireEvent.pointerDown(th('PO khách'), { clientX: giua('PO khách'), button: 0, pointerType: 'mouse' }) // prettier-ignore
    fireEvent.pointerMove(window, { clientX: dich })
    fireEvent.pointerUp(window, { clientX: dich })
    expect(phieu()[phieu().indexOf('ĐVT') - 1]).toBe('PO khách')

    fireEvent.click(screen.getByRole('button', { name: 'Lưu mẫu' }))
    await vi.waitFor(() => expect(api).toHaveBeenCalledTimes(1))
    const body = (api.mock.calls[0][1] as { body: { columns: { key: string; label?: string }[] } }).body // prettier-ignore
    expect(body.columns).toContainEqual({ key: 'x_masp', label: 'PO khách' })
    expect(body.columns.some((c) => c.key === '@note')).toBe(false)
  })

  it('tạo cột mới: chặn trùng tên, thêm vào phiếu xem trước, lưu kèm kiểu', async () => {
    render(
      <ToastProvider>
        <SuaMauScreen
          ma="simple"
          template="simple"
          tuDat={false}
          daSua={false}
          ten="Đơn giản"
          cols={cotGoc('simple')}
          cotPhong={[{ key: 'u_cu01', label: 'Số PO', kind: 'text' }]}
          canManage
        />
      </ToastProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: '+ Số PO' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tạo cột mới…' }))
    const ten = screen.getByRole('textbox', { name: 'Tên cột mới' })
    fireEvent.change(ten, { target: { value: 'số po' } })
    expect(screen.getByRole('alert').textContent).toContain('cùng tên')
    fireEvent.change(ten, { target: { value: 'Mã sản phẩm' } })
    expect(screen.getByRole('alert').textContent).toContain('đã có sẵn')
    fireEvent.change(ten, { target: { value: 'Độ dày' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'Kiểu dữ liệu' }), { target: { value: 'number' } }) // prettier-ignore
    fireEvent.click(screen.getByRole('button', { name: 'Thêm vào mẫu' }))
    expect(phieu()).toEqual(expect.arrayContaining(['Số PO', 'Độ dày']))
    fireEvent.click(screen.getByRole('button', { name: 'Lưu mẫu' }))
    await vi.waitFor(() => expect(api).toHaveBeenCalledTimes(1))
    const body = (api.mock.calls[0][1] as { body: { columns: unknown[] } }).body
    expect(body.columns).toContainEqual({ key: 'u_cu01', label: 'Số PO', kind: 'text' })
    expect(body.columns).toContainEqual({ key: expect.stringMatching(/^u_[a-z0-9]{8}$/), label: 'Độ dày', kind: 'number' }) // prettier-ignore
    expect(poFormUpdateSchema.safeParse(body).success).toBe(true)
  })
})
