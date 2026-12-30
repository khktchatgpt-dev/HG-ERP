// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ToastProvider } from '@/components/kit'
import { ApiError } from '@/lib/api'
import type { Line } from '@/app/(mua-hang)/mua-hang/don/_lib/po-line'
import { DanExcelSheet } from './dan-excel'
import type { DonDeDocTon } from './ton-vat-tu'

/** HỘP DÁN TỪ EXCEL (B2): dòng chưa có mã → dùng mã gần giống hoặc tạo mã ngay tại chỗ. */
const api = vi.fn()
vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/api')>()),
  api: (...a: unknown[]) => api(...a),
}))

const NEM = 'Mút - xốp - nệm - gòn'
const vt = (id: string, name: string, spec: string | null = null) => ({ id, code: id, name, spec, unit: 'Cái', group_name: NEM, last_line: null, on_hand: null, last_purchase_price: null, vat_rate: null }) // prettier-ignore
const HONG = { ...vt('XM-1', 'Nệm Halli hồng'), on_hand: 10 }
const tao = () => api.mock.calls.filter(([u, o]) => String(u).endsWith('/materials') && o?.method === 'POST') // prettier-ignore
let taoMa: (body: { name: string }) => unknown

beforeEach(() => {
  taoMa = (b) => ({ material: { id: `moi-${b.name}` } })
  api.mockImplementation(async (url: string, o?: { body: { name: string } }) => {
    if (url.includes('taxonomy')) return { units: ['Cái'], packUnits: [], groups: [{ name: NEM, po_template: null, subs: [], grades: [], finishes: [] }] } // prettier-ignore
    if (url.includes('/ton?')) return { giu: { 'XM-1': 2 }, ve: { 'XM-1': { qty: 5, eta: null, don: 'PO-9', soDon: 1 } } } // prettier-ignore
    if (url.includes('/match'))
      return {
        results: [
          { match: HONG, candidates: [HONG], confidence: 'sure' },
          { match: null, candidates: [HONG], confidence: null },
          { match: null, candidates: [], confidence: null },
        ],
      }
    if (url.includes('?ids=')) return { materials: decodeURIComponent(url.split('ids=')[1]).split(',').map((id) => vt(id, id)) } // prettier-ignore
    return taoMa(o!.body)
  })
})
afterEach(() => {
  cleanup()
  api.mockReset()
})

async function moHop(chuaMa = 2) {
  const onConfirm = vi.fn<(x: { lines: Line[] }) => void>()
  render(
    <ToastProvider>
      <DanExcelSheet
        don={
          {
            header: { poType: 'other' },
            po: null,
            editing: true,
          } as unknown as DonDeDocTon
        }
        template="outsourcing"
        currency="VND"
        onClose={() => {}}
        onConfirm={onConfirm}
      />
    </ToastProvider>,
  )
  const to = ['Tên hàng\tĐVT\tSL\tĐơn giá', 'Nệm Halli hồng\tCái\t6\t100', 'Nệm Halli tím\tcái\t2\t200', 'Nệm Sirdal\tcái\t3\t300'].join('\n') // prettier-ignore
  fireEvent.change(document.querySelector('textarea')!, { target: { value: to } })
  fireEvent.click(screen.getByRole('button', { name: 'Khớp mã 3 dòng' }))
  await screen.findByText(new RegExp(`Tạo mã mới cho cả ${chuaMa} dòng`))
  return onConfirm
}
const nut = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement

describe('danh sách nhóm vật tư', () => {
  const luot = () => api.mock.calls.filter(([u]) => String(u).includes('taxonomy')).length
  it('tải ngay khi mở hộp, bấm Khớp mã không tải lại', async () => {
    const mo = moHop()
    expect(luot()).toBe(1)
    await mo
    expect(luot()).toBe(1)
  })
  it('lượt tải sẵn bị hỏng thì tải lại lúc khớp mã', async () => {
    const that = api.getMockImplementation()!
    let hong = false
    api.mockImplementation(async (url: string, o?: unknown) => {
      if (url.includes('taxonomy') && !hong) {
        hong = true
        throw new ApiError(500, 'hỏng')
      }
      return that(url, o)
    })
    await moHop()
    expect(luot()).toBe(2)
    fireEvent.click(nut('Tạo mã mới cho cả 2 dòng chưa có mã'))
    expect(nut('Tạo 2 mã mới')).toBeTruthy()
  })
})

it('dòng có nhiều mã đúng cỡ: nhắc chọn, không bị kéo vào mở mã mới hàng loạt', async () => {
  const that = api.getMockImplementation()!
  api.mockImplementation(async (url: string, o?: unknown) => {
    const r = await that(url, o)
    if (url.includes('/match')) r.results[1].dungCo = 2
    return r
  })
  await moHop(1)
  expect(screen.getByText(/dòng có nhiều mã đúng cỡ, chọn một/)).toBeTruthy()
  fireEvent.click(nut('Tạo mã mới cho cả 1 dòng chưa có mã'))
  expect(nut('Tạo 1 mã mới')).toBeTruthy()
})

describe('tồn kho ngay trong hộp', () => {
  it('mã đã khớp hiện tồn, khả dụng, đang về và báo khi kho đủ', async () => {
    await moHop()
    await screen.findByText(/Tồn 10 · khả dụng 8 · đang về 5 \(PO-9\) Cái/)
    // Tờ đặt 6, khả dụng 8 → nhắc.
    expect(screen.getByText(/Kho đang đủ/)).toBeTruthy()
  })
})

describe('dòng chưa có mã', () => {
  it('khai cả loạt → phải xác nhận dòng có mã gần giống → tạo → vào đơn đủ dòng', async () => {
    const onConfirm = await moHop()
    fireEvent.click(nut('Tạo mã mới cho cả 2 dòng chưa có mã'))
    expect(nut('Tạo 2 mã mới').disabled).toBe(true)
    fireEvent.click(screen.getByLabelText(/Đã xem 1 dòng/))
    expect(tao()).toHaveLength(0)
    fireEvent.click(nut('Tạo 2 mã mới'))
    await screen.findByRole('button', { name: 'Thêm 3 dòng vào đơn' })
    expect(tao().map(([, o]) => o.body)).toEqual([
      { name: 'Nệm Halli tím', unit: 'Cái', spec: null, group_name: NEM, material_grade: null, kg_per_m: null }, // prettier-ignore
      { name: 'Nệm Sirdal', unit: 'Cái', spec: null, group_name: NEM, material_grade: null, kg_per_m: null }, // prettier-ignore
    ])
    fireEvent.click(nut('Thêm 3 dòng vào đơn'))
    const { lines } = onConfirm.mock.calls[0][0]
    expect(lines.map((l) => [l.material_id, l.qty, l.price])).toEqual([['XM-1', 6, 100], ['moi-Nệm Halli tím', 2, 200], ['moi-Nệm Sirdal', 3, 300]]) // prettier-ignore
  })
  it('"Dùng mã này" lấy mã gần giống, không tạo gì', async () => {
    await moHop()
    fireEvent.click(nut('Tạo mã mới cho cả 2 dòng chưa có mã'))
    fireEvent.click(nut('Dùng mã này'))
    expect(nut('Tạo 1 mã mới').disabled).toBe(false)
    expect(tao()).toHaveLength(0)
  })
  it('trùng y hệt → dùng mã có sẵn; lỗi khác → nói lý do tại dòng, dòng kia vẫn xong', async () => {
    await moHop()
    taoMa = (b) => {
      throw b.name.includes('tím')
        ? new ApiError(409, 'đã có', 'MATERIAL_EXISTS:XM-9')
        : new ApiError(403, 'Không có quyền tạo vật tư')
    }
    fireEvent.click(nut('Tạo mã mới cho cả 2 dòng chưa có mã'))
    fireEvent.click(screen.getByLabelText(/Đã xem 1 dòng/))
    fireEvent.click(nut('Tạo 2 mã mới'))
    await waitFor(() => screen.getByText(/Chưa tạo được: Không có quyền/))
    expect(nut('Tạo 1 mã mới')).toBeTruthy()
    expect((screen.getByLabelText('Chọn mã cho Nệm Halli tím') as HTMLSelectElement).selectedOptions[0].textContent).toContain('XM-9') // prettier-ignore
  })
})
