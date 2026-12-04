// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CapNhatNhanh } from './cap-nhat-nhanh'
import type { TonRow } from './TonKhoScreen'

/** Cập nhật số thực tế: phần THỪA mang đơn giá (giá trị tồn B3, Q4 duyệt 02/12/2026). */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
const api = vi.fn()
vi.mock('@/lib/api', () => ({
  api: (...a: unknown[]) => api(...a),
  apiErrorText: (_e: unknown, f = 'lỗi') => f,
}))
afterEach(() => {
  cleanup()
  api.mockReset()
})

const row = (p: Partial<TonRow>): TonRow => ({
  material_id: 'm1',
  code: 'GOT0021',
  name: 'Gót chân bán nguyệt đen',
  unit: 'Cái',
  qty_ok: 100,
  on_hand: 100,
  qty_qc: 0,
  qty_blocked: 0,
  reserved: 0,
  available: 100,
  shelf_location: null,
  is_low: false,
  min_stock: 0,
  don_gia: null,
  gia_tri: null,
  nguon: null,
  ...p,
})
const dung = (r: TonRow) =>
  render(
    <CapNhatNhanh
      row={r}
      cuaLenh={[]}
      laTruong
      canEdit
      onDong={vi.fn()}
      onXong={vi.fn()}
    />,
  )

describe('Cập nhật số thực tế · đơn giá phần thừa', () => {
  it('mã chưa có giá, đếm thừa: chặn tới khi gõ giá; gửi kèm don_gia', async () => {
    api.mockResolvedValue({ trang_thai: 'da_ghi', doc_code: 'KK-1', xuat_bu: [] })
    dung(row({}))
    fireEvent.change(screen.getByRole('textbox', { name: 'Đếm được GOT0021' }), { target: { value: '120' } }) // prettier-ignore
    const o = screen.getByRole('textbox', { name: 'Đơn giá phần thừa GOT0021' })
    fireEvent.submit(screen.getByRole('form'))
    expect(await screen.findByText(/Mã chưa có giá/)).toBeTruthy()
    expect(api).not.toHaveBeenCalled()
    fireEvent.change(o, { target: { value: '12.500' } })
    expect(screen.getByText(/250\.000 đ/)).toBeTruthy()
    fireEvent.submit(screen.getByRole('form'))
    await waitFor(() => expect(api).toHaveBeenCalled())
    expect((api.mock.calls[0][1] as { body: { lines: { don_gia?: number }[] } }).body.lines[0].don_gia).toBe(12500) // prettier-ignore
  })

  it('mã đã có giá: ô mở sẵn bình quân; đếm thiếu thì không hỏi giá', () => {
    dung(row({ don_gia: 159000 }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Đếm được GOT0021' }), { target: { value: '105' } }) // prettier-ignore
    expect((screen.getByRole('textbox', { name: 'Đơn giá phần thừa GOT0021' }) as HTMLInputElement).value).toBe('159.000') // prettier-ignore
    fireEvent.change(screen.getByRole('textbox', { name: 'Đếm được GOT0021' }), { target: { value: '90' } }) // prettier-ignore
    expect(
      screen.queryByRole('textbox', { name: 'Đơn giá phần thừa GOT0021' }),
    ).toBeNull()
  })
})
