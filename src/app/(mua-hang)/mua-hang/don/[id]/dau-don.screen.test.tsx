// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ToastProvider } from '@/components/kit'
import { ToastProvider as UiToastProvider } from '@/components/ui/Toast'
import { PO_TEMPLATE_META } from '@/lib/po-template'
import fixtures from '@/test/fixtures/don-chi-tiet.json'
import { DonChungTuScreen } from './DonChungTuScreen'

/**
 * ĐẦU ĐƠN MỚI + SÁU CÁCH SỬA LOGIC (27/12/2026) trên màn soạn thật, dữ liệu giả.
 * Mỗi ca dưới đây là một lỗi đã chạy thử thấy ở bản cũ.
 */

const api = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/mua-hang/don/moi',
}))
vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/api')>()),
  api,
}))

type Props = Parameters<typeof DonChungTuScreen>[0]
const GO = '00000000-0000-4000-8000-0000000000b1'
const SON = '00000000-0000-4000-8000-0000000000b2'
const NHIEU = '00000000-0000-4000-8000-0000000000b3'
const L1 = '00000000-0000-4000-8000-0000000000c1'
const L2 = '00000000-0000-4000-8000-0000000000c2'
const ncc = (id: string, name: string, currency: string | null = null) => ({ id, name, currency, payment_terms: null, lead_time_days: null, can_order: true, lock_reason: null, moq: null, vat_rate: null }) // prettier-ignore
const lsx = (id: string, code: string) => ({ id, code, customer_name: 'KHÁCH GIẢ', order_codes: [] }) // prettier-ignore

function donMoi(): Props {
  const p = structuredClone(fixtures['cho-duyet']) as unknown as Props
  return {
    ...p,
    mode: 'create',
    po: null,
    lines: [],
    statusLines: [],
    extraLsx: [],
    suppliers: [ncc(GO, 'GỖ NGOẠI GIẢ', 'USD'), ncc(SON, 'SƠN GIẢ'), ncc(NHIEU, 'NHIỀU MẪU GIẢ')], // prettier-ignore
    lsxs: [lsx(L1, '91 KH-26'), lsx(L2, '92 KH-26')],
    lastTemplates: {},
    thueNcc: { [GO]: { rate: 0, incl: false, n: 3, kieu: 1 } },
    mauTheoNcc: {
      [GO]: [{ t: 'wood', form_id: null }],
      [SON]: [{ t: 'paint', form_id: null }],
      [NHIEU]: [
        { t: 'carton', form_id: null },
        { t: 'label', form_id: null },
      ],
    },
  }
}

const view = (p: Props) =>
  render(
    <UiToastProvider>
      <ToastProvider>
        <DonChungTuScreen {...p} />
      </ToastProvider>
    </UiToastProvider>,
  )
const o = (name: string) =>
  screen.getAllByRole('combobox', { name })[0] as HTMLInputElement
const cau = (name: string) => screen.getByRole('textbox', { name }) as HTMLTextAreaElement
async function chon(name: string, chu: string) {
  const u = userEvent.setup()
  await u.click(o(name))
  await u.clear(o(name))
  await u.type(o(name), chu)
  await u.keyboard('{Enter}')
}

beforeEach(() => {
  localStorage.clear()
  api.mockReset()
  api.mockResolvedValue({ needs: [] })
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ notes: [] }))))) // prettier-ignore
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe('đầu đơn mua lúc soạn', () => {
  it('1 · đổi mẫu: câu đã tự gõ giữ nguyên, câu còn của mẫu cũ thì theo mẫu mới', async () => {
    view(donMoi())
    fireEvent.change(cau('Hình thức thanh toán'), { target: { value: 'Trả đủ khi giao' } }) // prettier-ignore
    await chon('Mẫu đơn', PO_TEMPLATE_META.wood.label)
    expect(cau('Hình thức thanh toán').value).toBe('Trả đủ khi giao')
    expect(cau('Tiêu chuẩn chất lượng').value).toBe(PO_TEMPLATE_META.wood.terms.quality)
  })

  it('2 · NCC USD rồi đổi sang NCC chưa khai tiền → về VND và thuế của mẫu', async () => {
    view(donMoi())
    await chon('Nhà cung cấp', 'gỗ')
    expect(o('Tiền tệ').value).toBe('USD')
    expect(o('Kiểu thuế').value).toBe('Không VAT')
    await chon('Nhà cung cấp', 'sơn')
    expect(o('Tiền tệ').value).toBe('VND')
    expect(o('Kiểu thuế').value).not.toBe('Không VAT')
  })

  it('3 · NCC một mẫu thì chọn sẵn; NCC nhiều mẫu để trống; mẫu tự chọn không bị đè', async () => {
    view(donMoi())
    await chon('Nhà cung cấp', 'sơn')
    expect(o('Mẫu đơn').value).toBe(PO_TEMPLATE_META.paint.label)
    await chon('Nhà cung cấp', 'nhiều')
    expect(o('Mẫu đơn').value).toBe('') // prettier-ignore
    await chon('Mẫu đơn', PO_TEMPLATE_META.label.label)
    await chon('Nhà cung cấp', 'sơn')
    expect(o('Mẫu đơn').value).toBe(PO_TEMPLATE_META.label.label)
  })

  it('4 · đủ việc + NCC là tạo nháp được, chưa cần dòng hàng', async () => {
    view(donMoi())
    expect(screen.getAllByText(/Chưa lưu được, còn thiếu/).length).toBeGreaterThan(0)
    await chon('Cho việc', '91')
    await chon('Nhà cung cấp', 'sơn')
    expect(screen.getAllByText(/Muốn gửi duyệt còn thiếu/).length).toBeGreaterThan(0)
    api.mockResolvedValue({ po: { id: 'moi', code: 'PO-GIA' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tạo đơn' }))
    await waitFor(() => {
      const c = api.mock.calls.find(([u, x]) => String(u).endsWith('/supply/pos') && x?.method === 'POST') // prettier-ignore
      expect(c).toBeTruthy()
      const b = typeof c![1].body === 'string' ? JSON.parse(c![1].body) : (c![1].body ?? c![1].json) // prettier-ignore
      expect(b).toMatchObject({ supplier_id: SON, production_order_id: L1, lines: [] })
    })
  })

  it('5 · chưa có dòng hàng, rời trang → đầu đơn vẫn giữ trong trình duyệt', async () => {
    const r = view(donMoi())
    await chon('Nhà cung cấp', 'sơn')
    r.unmount()
    expect(JSON.stringify(localStorage)).toContain(SON)
  })

  it('6 · chọn xong sang ô kế; bấm câu còn thiếu tới đúng ô', async () => {
    view(donMoi())
    await chon('Cho việc', '91')
    await waitFor(() => expect(document.activeElement).toBe(o('Nhà cung cấp')))
    ;(document.activeElement as HTMLElement).blur()
    fireEvent.click(screen.getAllByText(/Chưa lưu được, còn thiếu/)[0])
    await waitFor(() => expect(document.activeElement).toBe(o('Nhà cung cấp')))
  })

  it('6b · đổi việc sang lệnh đang gộp → lệnh đó không hiện hai lần', async () => {
    view(donMoi())
    await chon('Cho việc', '91')
    fireEvent.click(screen.getByRole('button', { name: '+ gộp lệnh' }))
    await chon('Gộp thêm lệnh', '92')
    expect(screen.getByTitle('Bỏ lệnh này khỏi đơn').textContent).toContain('92 KH-26')
    await chon('Cho việc', '92')
    expect(screen.queryByTitle('Bỏ lệnh này khỏi đơn')).toBeNull()
  })

  it('NCC đang khoá: không nói "đủ thông tin", và vẫn thấy hồ sơ giao / thanh toán', () => {
    const p = donMoi()
    p.suppliers = [{ ...p.suppliers[1], can_order: false, lead_time_days: 15, payment_terms: 'Công nợ 30 ngày' }] // prettier-ignore
    p.seed = { ...p.seed, supplierId: SON, lsxId: L1 }
    view(p)
    expect(screen.queryByText('Đủ thông tin để gửi duyệt')).toBeNull()
    expect(screen.getByText(/nhà cung cấp khác \(đang khoá\)/)).toBeTruthy()
    cleanup()
    p.suppliers = [{ ...p.suppliers[0], can_order: true }]
    view(p)
    expect(screen.getByText('Hồ sơ: giao 15 ngày, thanh toán Công nợ 30 ngày')).toBeTruthy() // prettier-ignore
  })

  it('thu gọn rồi bấm câu còn thiếu → tự mở và tới ô', async () => {
    view(donMoi())
    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn' }))
    expect(screen.queryByRole('combobox', { name: 'Cho việc' })).toBeNull()
    fireEvent.click(screen.getAllByText(/Chưa lưu được, còn thiếu/)[0])
    await waitFor(() => expect(document.activeElement).toBe(o('Cho việc')))
  })
})
