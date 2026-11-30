// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ToastProvider } from '@/components/kit'
import { ToastProvider as UiToastProvider } from '@/components/ui/Toast'
import type { Po } from '@/app/(mua-hang)/mua-hang/don/_lib/po-types'
import { ApiError } from '@/lib/api'
import { DonScreen } from './DonScreen'
import { ALL_VIEW } from './views'

/**
 * CHỌN NHIỀU ĐƠN trên màn THẬT (bản vẽ 5VRuDBQE…, duyệt 30/11/2026). Dữ liệu GIẢ.
 * Canh bốn điều của bản vẽ: bấm dòng vẫn mở đơn (khác 17/09), thanh chỉ hiện khi
 * tích, đơn chưa hẹn giao bị kể tên + bỏ qua, chạy xong đơn hỏng giữ tích.
 */

const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/mua-hang/don',
}))
const apiMock = vi.fn()
vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/api')>()),
  api: (...a: unknown[]) => apiMock(...a),
}))

const ME = 'u-tp'
const po = (id: string, code: string, o: Partial<Po> = {}): Po => ({
  id,
  code,
  production_order_id: null,
  supplier_id: 's1',
  status: 'draft',
  currency: 'VND',
  vat_rate: null,
  price_includes_vat: false,
  expected_at: '2026-12-10',
  terms: null,
  note: null,
  created_at: '2026-11-20T00:00:00Z',
  created_by: 'u-nv',
  assigned_to: 'u-nv',
  supplier_name: 'NCC GIẢ',
  lsx_code: null,
  order_code: null,
  total: 1_000_000,
  ...o,
})
const POS = [
  po('a', 'PO-GIA-01'),
  po('b', 'PO-GIA-02', { expected_at: null }),
  po('c', 'PO-GIA-03'),
  po('d', 'PO-GIA-04', { status: 'approved' }),
]

function view(
  perm: Parameters<typeof DonScreen>[0]['chonPerm'] = {
    manageAny: true,
    approve: false,
    tpToi: true,
    daXem: [],
  },
) {
  return render(
    <UiToastProvider>
      <ToastProvider>
        <DonScreen
          today="2026-11-30"
          pos={POS}
          people={[{ id: 'u-nv', name: 'Nhân Viên Giả' }]}
          suppliers={[{ id: 's1', name: 'NCC GIẢ' }]}
          lsxs={[]}
          meId={ME}
          canEdit
          truncatedAt={null}
          initial={ALL_VIEW}
          openId={null}
          defaultScope="phong"
          urlScope="phong"
          chonPerm={perm}
        />
      </ToastProvider>
    </UiToastProvider>,
  )
}
const tick = (code: string) => userEvent.click(screen.getByRole('checkbox', { name: `Chọn ${code}` })) // prettier-ignore
const bar = () => screen.queryByRole('region', { name: 'Việc với các đơn đã chọn' })

beforeEach(() => {
  localStorage.clear()
  push.mockReset()
  apiMock.mockReset()
})
afterEach(() => cleanup())

describe('Đơn mua — chọn nhiều đơn', () => {
  it('chưa tích thì không có thanh; bấm DÒNG vẫn mở đơn, bấm Ô TÍCH thì không', async () => {
    view()
    expect(bar()).toBeNull()
    await tick('PO-GIA-01')
    expect(push).not.toHaveBeenCalled()
    expect(bar()?.textContent).toMatch(/Đã chọn 1 đơn/)
    await userEvent.click(screen.getByText('PO-GIA-03').closest('tr')!)
    expect(push).toHaveBeenCalledWith('/mua-hang/don/c')
  })

  it('tích 3 nháp có 1 chưa hẹn giao → "Đã xem — trình GĐ (2)" + dòng vàng kể tên đơn bị bỏ qua', async () => {
    view()
    for (const c of ['PO-GIA-01', 'PO-GIA-02', 'PO-GIA-03']) await tick(c)
    expect(screen.getByRole('button', { name: 'Đã xem — trình GĐ (2)' })).toBeTruthy()
    expect(screen.getByRole('status', { name: 'Đơn bị bỏ qua' }).textContent).toMatch(
      /bỏ qua 1.*PO-GIA-02.*hẹn giao/,
    )
  })

  it('lẫn bước → nút xám, bấm vào nói lý do + đơn lệch, bỏ chọn được ngay', async () => {
    view()
    await tick('PO-GIA-01')
    await tick('PO-GIA-04')
    await userEvent.click(screen.getByRole('button', { name: 'Đã xem — trình GĐ' }))
    expect(screen.getByRole('status', { name: 'Vì sao nút xám' }).textContent).toMatch(
      /1\/2 đơn.*PO-GIA-04/,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Bỏ chọn PO-GIA-04' }))
    expect(bar()?.textContent).toMatch(/Đã chọn 1 đơn/)
  })

  it('chạy: đơn xong bỏ tích, đơn hỏng giữ tích kèm lý do server (Q4)', async () => {
    apiMock.mockImplementation((path: string) =>
      path.includes('/c/')
        ? Promise.reject(new ApiError(409, 'NCC đang khoá đặt hàng'))
        : Promise.resolve({}),
    )
    view()
    await tick('PO-GIA-01')
    await tick('PO-GIA-03')
    await userEvent.click(screen.getByRole('button', { name: 'Đã xem — trình GĐ' }))
    await userEvent.click(
      screen.getByRole('button', { name: /Đã xem — trình GĐ · 2 đơn/ }),
    )
    await waitFor(() => expect(screen.getByText(/Xong 1\/2/)).toBeTruthy())
    expect(apiMock).toHaveBeenCalledWith('/api/dept/supply/pos/a/review', expect.objectContaining({ method: 'POST' })) // prettier-ignore
    expect((screen.getByRole('checkbox', { name: 'Chọn PO-GIA-01' }) as HTMLInputElement).checked).toBe(false) // prettier-ignore
    expect((screen.getByRole('checkbox', { name: 'Chọn PO-GIA-03' }) as HTMLInputElement).checked).toBe(true) // prettier-ignore
    expect(screen.getByText(/NCC đang khoá đặt hàng/)).toBeTruthy()
  })

  it('BÀN GIAO: lẫn bước vẫn làm được; MỘT lượt gọi route gộp; đơn xong bỏ tích (Q6)', async () => {
    apiMock.mockResolvedValue({ ok: [{ id: 'a' }, { id: 'd' }], loi: [] })
    view({
      manageAny: true,
      approve: false,
      tpToi: true,
      daXem: [],
      reassign: true,
      nhan: [{ id: 'u-thi', name: 'Thi Giả' }, { id: 'u-nv', name: 'Nhân Viên Giả' }], // prettier-ignore
    })
    await tick('PO-GIA-01')
    await tick('PO-GIA-04') // khác bước — Bàn giao vẫn mở
    await userEvent.click(screen.getByRole('button', { name: 'Bàn giao' }))
    expect(screen.getByText(/Đang phụ trách: Nhân Viên Giả/)).toBeTruthy()
    // NV giả đang giữ CẢ tập → không nằm trong danh sách nhận; Thi chưa giữ đơn nào.
    expect(screen.queryByRole('radio', { name: /Nhân Viên Giả/ })).toBeNull()
    expect(screen.getByText(/đang giữ 0/)).toBeTruthy()
    await userEvent.click(screen.getByRole('radio', { name: /Thi Giả/ }))
    await userEvent.click(
      screen.getByRole('button', { name: 'Bàn giao 2 đơn cho Thi Giả' }),
    )
    await waitFor(() => expect(screen.getByText(/Xong 2\/2/)).toBeTruthy())
    expect(apiMock).toHaveBeenCalledTimes(1)
    expect(apiMock).toHaveBeenCalledWith('/api/dept/supply/pos/reassign', { method: 'POST', body: { ids: ['a', 'd'], user_id: 'u-thi' } }) // prettier-ignore
  })

  it('không có quyền bàn giao → nút xám, bấm ra lý do', async () => {
    view()
    await tick('PO-GIA-01')
    await userEvent.click(screen.getByRole('button', { name: 'Bàn giao' }))
    expect(screen.getByRole('status', { name: 'Vì sao nút xám' }).textContent).toMatch(/trưởng phòng Cung ứng/) // prettier-ignore
  })

  it('ô tích ở tiêu đề chọn mọi đơn ĐANG HIỆN (Q5)', async () => {
    view()
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Chọn cả 4 đơn đang hiện' }),
    )
    expect(bar()?.textContent).toMatch(/Đã chọn 4 đơn \(tất cả đơn đang hiện\)/)
  })

  it('không có quyền thao tác (chonPerm thiếu) thì không có ô tích', () => {
    render(
      <UiToastProvider>
        <ToastProvider>
          <DonScreen
            today="2026-11-30"
            pos={POS}
            people={[]}
            suppliers={[]}
            lsxs={[]}
            meId={ME}
            canEdit={false}
            truncatedAt={null}
            initial={ALL_VIEW}
            openId={null}
            defaultScope="phong"
            urlScope="phong"
          />{' '}
          {/* prettier-ignore */}
        </ToastProvider>
      </UiToastProvider>,
    )
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
  })
})
