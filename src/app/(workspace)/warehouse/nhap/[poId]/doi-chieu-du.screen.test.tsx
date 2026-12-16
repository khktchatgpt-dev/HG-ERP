// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ToastProvider } from '@/components/kit'
import fixtures from '@/test/fixtures/nhan-hang.json'
import { PhieuNhapScreen } from './PhieuNhapScreen'

/**
 * Hộp "Đối chiếu với đơn" (11/12/2026, Q1–Q6). PO-2026-0077 đóng băng: NH-0513
 * còn chờ 90, NH-0003 còn chờ 260, dung sai 0%. Dư → hộp, chọn theo dòng; chỉ
 * thiếu → ghi thẳng.
 */

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/warehouse/nhap/x',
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

type Props = Parameters<typeof PhieuNhapScreen>[0]

function dung() {
  api.mockResolvedValue({ id: 'doc', code: 'PNK-TEST', po_status: 'partial' })
  const p = structuredClone(fixtures['PO-2026-0077']) as unknown as Props
  p.rows = p.rows.map((r) => ({ ...r, qty: 0, goi_y: r.qty_open, over_tolerance_pct: 0 }))
  p.giaDong = { [p.rows[0].po_line_id]: 1000 }
  render(
    <ToastProvider>
      <PhieuNhapScreen {...p} />
    </ToastProvider>,
  )
  return p
}
type Body = { over_lines?: { po_line_id: string; free: boolean; reason: string }[] }
const gui = () => {
  const call = api.mock.calls.find(([u]) => String(u).includes('/docs/receipt'))
  return call ? (call[1] as { body: Body }).body : null
}
const go = (code: string, v: string) => {
  const o = screen.getByRole('textbox', { name: `Lần này ${code}` })
  fireEvent.change(o, { target: { value: v } })
  fireEvent.blur(o)
}
const ghiSo = () => fireEvent.click(screen.getAllByRole('button', { name: 'Ghi sổ' })[0])
const hop = () => screen.queryByRole('dialog', { name: /đối chiếu với đơn/ })

describe('Đối chiếu với đơn khi Ghi sổ', () => {
  it('chỉ thiếu → không mở hộp, ghi thẳng; thanh chốt nói đơn còn chờ', async () => {
    dung()
    go('NH-0513', '80')
    expect(screen.getByText(/1 dòng thiếu — đơn tiếp tục chờ NCC giao 10/)).toBeTruthy()
    ghiSo()
    expect(hop()).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: 'Ghi sổ không có số' }))
    await waitFor(() => expect(gui()).not.toBeNull())
    expect(gui()!.over_lines).toBeUndefined()
  })

  it('dư → lưới chỉ báo "dư"; Ghi sổ mở hộp, chưa chọn thì chặn và nói đúng dòng', async () => {
    const p = dung()
    go('NH-0513', '100')
    go('NH-0003', '250')
    expect(screen.getByText(/dư 10 .*· 11%/)).toBeTruthy()
    expect(screen.queryByText(/ghi lý do/)).toBeNull()
    expect(
      screen.getByText(/1 dòng dư · 1 dòng thiếu — đối chiếu khi Ghi sổ/),
    ).toBeTruthy()
    ghiSo()
    expect(hop()).toBeTruthy()
    expect(screen.getByText(/Còn thiếu — đơn tiếp tục chờ NCC giao \(1\)/)).toBeTruthy()

    const nut = () => screen.getAllByRole('button', { name: 'Ghi sổ' }).at(-1)!
    fireEvent.click(nut())
    expect(screen.getByRole('alert').textContent).toContain(
      'NH-0513 chưa chọn phần dư và lý do',
    )
    expect(gui()).toBeNull()

    fireEvent.change(screen.getByRole('combobox', { name: /Phần dư NH-0513/ }), { target: { value: 'tinh' } }) // prettier-ignore
    expect(screen.getAllByText('10.000 đ').length).toBeGreaterThan(0)
    fireEvent.change(screen.getByRole('combobox', { name: /Lý do nhận dư NH-0513/ }), { target: { value: 'khac' } }) // prettier-ignore
    expect(screen.getByRole('alert').textContent).toContain('chưa chọn chữ lý do')
    fireEvent.change(screen.getByRole('textbox', { name: /Lý do khác NH-0513/ }), { target: { value: 'NCC tặng thêm' } }) // prettier-ignore
    fireEvent.click(nut())
    fireEvent.click(await screen.findByRole('button', { name: 'Ghi sổ không có số' }))
    await waitFor(() => expect(gui()).not.toBeNull())
    expect(gui()!.over_lines).toEqual([
      { po_line_id: p.rows[0].po_line_id, free: false, reason: 'NCC tặng thêm' },
    ])
  })
})
