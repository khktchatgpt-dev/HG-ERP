// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { ToastProvider } from '@/components/kit'
import { ToastProvider as UiToastProvider } from '@/components/ui/Toast'
import { api } from '@/lib/api'
import fixtures from '@/test/fixtures/don-chi-tiet.json'
import { DonChungTuScreen } from './DonChungTuScreen'

/**
 * ĐIỀU CHỈNH GIÁ ĐƠN ĐÃ VỀ ĐỦ (0280, 28/10/2026) — cùng nút Sửa, cùng hộp lý do
 * như điều chỉnh đơn đang chạy; chỉ khác: CHỈ đổi giá (`loiChiGia` chặn tại chỗ).
 * Fixture `ve-du` = PO-2026-0065 thật, 10 dòng đã nhập đủ.
 */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/mua-hang/don/x',
}))
vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/api')>()),
  // Đơn gộp nhiều lệnh: Sửa nạp nhu cầu lệnh — trả đúng dạng route thật.
  api: vi.fn(async (path: string) =>
    String(path).includes('/needs') ? { needs: [] } : { seq: 1, delta_total: -1 },
  ),
}))
beforeEach(() => {
  localStorage.clear()
  vi.mocked(api).mockClear()
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify({ notes: [] })))),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

type Props = Parameters<typeof DonChungTuScreen>[0]
const don = () => structuredClone(fixtures['ve-du']) as unknown as Props
const view = (p: Props) =>
  render(
    <UiToastProvider>
      <ToastProvider>
        <DonChungTuScreen {...p} />
      </ToastProvider>
    </UiToastProvider>,
  )
function moSua(p: Props) {
  view(p)
  fireEvent.click(screen.getByRole('button', { name: 'Sửa' }))
}
function go(el: HTMLElement, v: string) {
  fireEvent.focus(el)
  fireEvent.change(el, { target: { value: v } })
  fireEvent.blur(el)
}

describe('Màn đơn về đủ — điều chỉnh giá', () => {
  it('Sửa mở được lưới dòng; đổi giá, chọn nguyên nhân cạnh bảng → Lưu gửi route điều chỉnh', async () => {
    const p = don()
    expect(p.po!.status).toBe('received')
    moSua(p)
    const first = p.lines[0]
    // Đơn USD: ô giá hiện số Việt (2,15) — tìm theo nhãn ô, không theo giá trị.
    const gia = screen.getAllByLabelText('Đơn giá')[0] as HTMLInputElement
    expect(Number(gia.value.replace(',', '.'))).toBe(Number(first.unit_price))
    go(gia, '2.05')

    const dlg = screen.getByRole('complementary', { name: 'Thay đổi' })
    fireEvent.click(within(dlg).getByLabelText(/NCC đổi giá/))
    fireEvent.change(within(dlg).getByLabelText('Ghi chú điều chỉnh'), {
      target: { value: 'Theo bảng đối chiếu công nợ T10' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))

    await waitFor(() =>
      expect(vi.mocked(api)).toHaveBeenCalledWith(
        `/api/dept/supply/pos/${p.po!.id}/adjustments`,
        expect.objectContaining({
          method: 'POST',
          body: expect.objectContaining({ cause: 'ncc_doi', reason: 'Theo bảng đối chiếu công nợ T10' }), // prettier-ignore
        }),
      ),
    )
    const body = vi.mocked(api).mock.calls.find((c) => String(c[0]).endsWith('/adjustments'))![1] as { body: { lines: { id: string; unit_price: number }[] } } // prettier-ignore
    expect(body.body.lines.find((l) => l.id === first.id)?.unit_price).toBe(2.05)
  })

  it('SL và nút bỏ dòng không gõ được; ghi chú, thuộc SP thì được (0335)', () => {
    const p = don()
    moSua(p)
    expect(screen.queryAllByLabelText('SL đặt')).toHaveLength(0)
    expect(screen.queryAllByLabelText(/^Đổi vật tư/)).toHaveLength(0)
    expect(screen.queryByLabelText('Thêm vật tư')).toBeNull()
    expect(screen.getAllByLabelText('Đơn giá')).toHaveLength(p.lines.length)
    // Vừa mở, chưa sửa gì: không báo thay đổi (mẫu này có ô ẩn lệch sẵn — đo 28/10).
    expect(screen.getByText('Chưa có thay đổi nào.')).toBeTruthy()
  })

  it('chỉ đổi tỷ giá: khung báo giá trị tồn kho tính lại, Lưu gửi đúng ô đã đổi', async () => {
    const p = don()
    const ids = p.lines.map((l) => l.id!)
    p.rangBuoc = { coHoaDon: false, coThanhToan: false, dongCoHang: ids }
    p.po!.fx_rate = 25000
    moSua(p)
    const dlg = screen.getByRole('complementary', { name: 'Thay đổi' })
    go(screen.getByLabelText(/^Tỷ giá/), '26000')
    expect(within(dlg).getByText(/Giá trị tồn kho/)).toBeTruthy()
    fireEvent.click(within(dlg).getByLabelText(/NCC đổi giá/))
    fireEvent.change(within(dlg).getByLabelText('Ghi chú điều chỉnh'), {
      target: { value: 'Theo tỷ giá ngày thanh toán' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    await waitFor(() =>
      expect(vi.mocked(api)).toHaveBeenCalledWith(
        expect.stringMatching(/adjustments$/),
        expect.objectContaining({
          body: expect.objectContaining({ dau: { fx_rate: 26000 } }),
        }),
      ),
    )
  })

  it('đã có hoá đơn: nhà cung cấp khoá; có hàng về: mẫu đơn, loại tiền khoá', () => {
    const p = don()
    p.rangBuoc = { coHoaDon: true, coThanhToan: false, dongCoHang: [p.lines[0].id!] }
    moSua(p)
    expect(screen.queryByLabelText('Nhà cung cấp')).toBeNull()
    expect(screen.queryByLabelText('Mẫu đơn')).toBeNull()
    expect(screen.queryByLabelText('Tiền tệ')).toBeNull()
  })
})
