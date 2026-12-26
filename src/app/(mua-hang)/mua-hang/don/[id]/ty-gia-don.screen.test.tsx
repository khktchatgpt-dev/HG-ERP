// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ToastProvider } from '@/components/kit'
import { ToastProvider as UiToastProvider } from '@/components/ui/Toast'
import fixtures from '@/test/fixtures/don-chi-tiet.json'
import type { PoTemplate } from '@/lib/po-template'
import { poUpdateSchema } from '@/modules/dept/supply/pos.schema'
import { DonChungTuScreen } from './DonChungTuScreen'
import { docTyGia } from './ty-gia-don'

/**
 * GIÁ QUY ĐỔI VND (25/12/2026): đơn ngoại tệ có ô Tỷ giá cho riêng đơn, cột "Đơn giá
 * VND" và tổng quy VND. Dựng nguyên màn đơn NHÁP giả rồi gõ, lưu bằng Ctrl+S.
 */

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/mua-hang/don/x',
}))
const api = vi.fn()
vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/api')>()),
  api: (...a: unknown[]) => api(...a),
}))
beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify({ notes: [] })))),
  )
  api.mockImplementation((url: string) =>
    Promise.resolve(
      url.includes('/needs?') ? { needs: [] } : { po: { id: 'x', code: 'x' } },
    ),
  )
})
afterEach(() => {
  cleanup()
  api.mockReset()
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

type Props = Parameters<typeof DonChungTuScreen>[0]
type FxLine = Props['lines'][number]

function donNhap(
  template: PoTemplate,
  line: Partial<FxLine>,
  po: Partial<NonNullable<Props['po']>>,
): Props {
  const p = structuredClone(fixtures['cho-duyet']) as unknown as Props
  return {
    ...p,
    mode: 'edit',
    po: { ...p.po!, status: 'draft', template, fx_rate: null, ...po },
    lines: [{ ...p.lines[0], qty_ordered: 10, qty2: null, lsx_split: [], ...line }],
  }
}
const view = (p: Props) => (
  <UiToastProvider>
    <ToastProvider>
      <DonChungTuScreen {...p} />
    </ToastProvider>
  </UiToastProvider>
)
const luu = () => api.mock.calls.filter(([u]) => String(u).includes('/supply/pos/'))
async function ctrlS(): Promise<Record<string, unknown>> {
  const truoc = luu().length
  fireEvent.keyDown(window, { key: 's', ctrlKey: true })
  await vi.waitFor(() => expect(luu().length).toBe(truoc + 1))
  const body = luu().at(-1)![1] as { body: { lines: Record<string, unknown>[] } }
  const r = poUpdateSchema.safeParse(body.body)
  expect(r.success, JSON.stringify(r.error?.issues)).toBe(true)
  return body.body
}

const go = { m3_per_unit: 0.01, unit_price: 1500, price_basis: 'unit2' as const }
const oTyGia = () => screen.getAllByLabelText('Tỷ giá của đơn')[0] as HTMLInputElement
function goTyGia(v: string) {
  fireEvent.focus(oTyGia())
  fireEvent.change(oTyGia(), { target: { value: v } })
  fireEvent.blur(oTyGia())
}

describe('giá quy đổi VND theo tỷ giá của đơn (đơn GIẢ)', () => {
  it('gỗ USD: gõ 25.400 → 15 USD/cái ra 381.000 đ, lưu kèm tỷ giá', async () => {
    render(view(donNhap('wood', go, { currency: 'USD' })))
    expect(screen.getByText('Đơn giá VND')).toBeTruthy()
    goTyGia('25.400')
    expect(oTyGia().value).toBe('25.400')
    expect(document.getElementById('dong-hang')!.textContent).toContain('381.000')
    const body = await ctrlS()
    expect([body.currency, body.fx_rate]).toEqual(['USD', 25_400])
  })

  it('xoá tỷ giá → gửi null để lấy theo Kế toán', async () => {
    render(view(donNhap('wood', go, { currency: 'USD', fx_rate: 25_000 })))
    expect(oTyGia().value).toBe('25.000')
    goTyGia('')
    expect((await ctrlS()).fx_rate).toBeNull()
  })

  it('đổi tiền tệ thì bỏ tỷ giá cũ', async () => {
    render(view(donNhap('wood', go, { currency: 'USD', fx_rate: 25_000 })))
    const tien = screen.getByRole('combobox', { name: 'Tiền tệ' })
    fireEvent.change(tien, { target: { value: 'EUR' } })
    fireEvent.keyDown(tien, { key: 'Enter' })
    expect(oTyGia().value).toBe('')
  })

  it('đơn VND không có ô tỷ giá, không có cột quy đổi', async () => {
    render(view(donNhap('wood', go, { currency: 'VND' })))
    expect(screen.queryByText('Đơn giá VND')).toBeNull()
    expect(screen.queryByLabelText('Tỷ giá của đơn')).toBeNull()
    expect((await ctrlS()).fx_rate).toBeNull()
  })

  it.each([
    ['25.400', 25400],
    ['25,400', 25400],
    ['25400', 25400],
    ['25.400,5', 25400.5],
    ['170,25', 170.25],
    ['abc', ''],
    ['0', ''],
  ])('đọc "%s"', (s, n) => expect(docTyGia(s)).toBe(n))
})
