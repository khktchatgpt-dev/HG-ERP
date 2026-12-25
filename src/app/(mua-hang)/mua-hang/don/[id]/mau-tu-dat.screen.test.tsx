// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ToastProvider } from '@/components/kit'
import { ToastProvider as UiToastProvider } from '@/components/ui/Toast'
import fixtures from '@/test/fixtures/don-chi-tiet.json'
import { cotGoc } from '@/lib/po-form'
import type { PoMaterial } from '@/lib/po-material.types'
import { poUpdateSchema } from '@/modules/dept/supply/pos.schema'
import { DonChungTuScreen } from './DonChungTuScreen'

/**
 * CHỌN MẪU PHÒNG TỰ ĐẶT khi soạn đơn (0333): ô chọn, cột trên lưới, thân gửi lên.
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

type Props = Parameters<typeof DonChungTuScreen>[0]
const goc = structuredClone(fixtures['cho-duyet']) as unknown as Props
const dong0 = goc.lines[0]
const vatTu: PoMaterial = {
  id: dong0.material_id!,
  code: dong0.material_code,
  name: dong0.material_name,
  unit: dong0.material_unit,
  group_name: null,
  sub_group: null,
  spec: dong0.spec ?? null,
  kg_per_m: null,
  kg_per_unit: null,
  default_bar_length_m: null,
  price_unit: null,
  unit2_factor: null,
  vat_rate: null,
  default_supplier_id: null,
  last_purchase_price: null,
  pack_size: null,
  pack_unit: null,
  material_grade: null,
  on_hand: null,
  last_line: null,
}

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify({ notes: [] })))),
  )
  api.mockImplementation((url: string) =>
    Promise.resolve(
      url.includes('/po-materials?')
        ? { materials: [vatTu] }
        : url.includes('/needs?')
          ? { needs: [] }
          : { po: { id: 'x', code: 'x' } },
    ),
  )
})
afterEach(() => {
  cleanup()
  api.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
})

/** Đơn NHÁP 2 dòng: dòng 1 mang mã SP khách (nạp từ file), dòng 2 mã khác. */
function donNhap(): Props {
  return {
    ...goc,
    mode: 'edit',
    po: { ...goc.po!, status: 'draft' },
    lines: [
      { ...dong0, product_code: '21610-217', note: 'bàn tròn' } as Props['lines'][number],
      goc.lines[1],
    ],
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
const luu = () => api.mock.calls.filter(([u]) => String(u).includes('/supply/pos'))
type Body = {
  form_id?: string | null
  template: string
  lines: { product_code?: string | null; extra?: unknown }[]
}
async function ctrlS(): Promise<Body> {
  const truoc = luu().length
  fireEvent.keyDown(window, { key: 's', ctrlKey: true })
  await vi.waitFor(() => expect(luu().length).toBe(truoc + 1))
  return (luu().at(-1)![1] as { body: Body }).body
}

const t = goc.po!.template
const forms: NonNullable<Props['forms']> = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    base_template: t,
    name: 'Mẫu thử của phòng',
    is_base: false,
    columns: [
      ...cotGoc(t).slice(0, 2),
      { key: 'x_masp', label: 'PO khách' },
      { key: 'u_aaaa', label: 'Số PO', kind: 'text' },
      { key: 'u_bbbb', label: 'Độ dày', kind: 'number' },
      ...cotGoc(t).slice(2),
    ],
  },
]

describe('soạn đơn với mẫu phòng tự đặt', () => {
  it('không đụng ô Mẫu → không gửi form_id (giữ bộ cột đã chụp)', async () => {
    view({ ...donNhap(), forms })
    const o = screen.getAllByRole('textbox', { name: 'SL đặt' })
    fireEvent.change(o[0], { target: { value: '41' } })
    fireEvent.blur(o[0])
    expect('form_id' in (await ctrlS())).toBe(false)
  })

  it('chọn mẫu tự đặt → có cột mới trên lưới, gõ được, gửi form_id', async () => {
    view({ ...donNhap(), forms })
    expect(screen.queryAllByRole('textbox', { name: 'PO khách' })).toHaveLength(0)
    fireEvent.change(screen.getByRole('combobox', { name: 'Mẫu đơn' }), {
      target: { value: `f:${forms[0].id}` },
    })
    const o = screen.getAllByRole('textbox', { name: 'PO khách' })
    expect((o[0] as HTMLInputElement).value).toBe('21610-217')
    fireEvent.change(o[1], { target: { value: 'P3-99' } })
    fireEvent.blur(o[1])
    const body = await ctrlS()
    expect(body.form_id).toBe(forms[0].id)
    expect(body.template).toBe(t)
    expect(body.lines[1].product_code).toBe('P3-99')
    expect(poUpdateSchema.safeParse(body).success).toBe(true)
  })

  it('cột phòng tự tạo: gõ trên lưới, gửi lên trong extra', async () => {
    view({ ...donNhap(), forms })
    fireEvent.change(screen.getByRole('combobox', { name: 'Mẫu đơn' }), {
      target: { value: `f:${forms[0].id}` },
    })
    const go = (ten: string, v: string) => {
      const o = screen.getAllByRole('textbox', { name: ten })[0]
      fireEvent.change(o, { target: { value: v } })
      fireEvent.blur(o)
    }
    go('Số PO', 'PO-778')
    go('Độ dày', '12,5')
    const body = await ctrlS()
    expect(body.lines[0].extra).toEqual({ u_aaaa: 'PO-778', u_bbbb: 12.5 })
    expect(body.lines[1].extra).toBeNull()
    expect(poUpdateSchema.safeParse(body).success).toBe(true)
  })
})
