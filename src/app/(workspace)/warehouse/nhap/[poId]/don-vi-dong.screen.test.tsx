// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ToastProvider } from '@/components/kit'
import type { DonViDongNhan } from '@/lib/don-vi-khac'
import fixtures from '@/test/fixtures/nhan-hang.json'
import { PhieuNhapScreen } from './PhieuNhapScreen'

/**
 * ĐƠN ĐẶT KHÁC ĐVT KHO (09/12/2026): câu chặn hiện NGAY DƯỚI DÒNG từ lúc mở phiếu, và
 * chỉ chặn Ghi sổ khi dòng đó có số Lần này. Câu nhắc hệ số lô thì không chặn gì.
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
const CHAN = 'NH-0513: đơn đặt theo Cây, kho tính Kg — ghi vào sổ là Cây thành Kg.'
const LO = 'Lô theo đơn: 1 Cây ≈ 2,11 Kg, danh mục đang 1,21 (lệch +75%)'

function dung() {
  const p = structuredClone(fixtures['PO-2026-0077']) as unknown as Props
  p.rows = p.rows.map((r) => ({ ...r, qty: 0, goi_y: r.qty_open }))
  const [a, b] = p.rows
  const donVi: Record<string, DonViDongNhan> = {
    [a.po_line_id]: { chan: CHAN },
    [b.po_line_id]: { lo: LO },
  }
  render(
    <ToastProvider>
      <PhieuNhapScreen {...p} donVi={donVi} />
    </ToastProvider>,
  )
}
const o = (code: string) =>
  screen.getByRole('textbox', { name: `Lần này ${code}` }) as HTMLInputElement

describe('phiếu nhập — đơn vị của dòng đơn', () => {
  it('câu chặn + câu nhắc hiện dưới dòng ngay khi mở', () => {
    dung()
    expect(screen.getByRole('alert').textContent).toBe(CHAN)
    expect(screen.getByText(LO)).toBeTruthy()
  })

  it('nhận dòng bị chặn → thanh chốt nói đúng câu, không gửi gì', () => {
    dung()
    fireEvent.change(o('NH-0513'), { target: { value: '90' } })
    fireEvent.blur(o('NH-0513'))
    expect(screen.getByRole('button', { name: `Chưa lưu được: ${CHAN}` })).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: 'Ghi sổ' })[0])
    expect(api).not.toHaveBeenCalled()
  })

  it('chỉ nhận dòng có câu nhắc hệ số lô → không bị chặn', () => {
    dung()
    fireEvent.change(o('NH-0003'), { target: { value: '260' } })
    fireEvent.blur(o('NH-0003'))
    expect(screen.queryByRole('button', { name: /Chưa lưu được/ })).toBeNull()
  })
})
