// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { SuaGia } from './sua-gia'
import type { TonRow } from './TonKhoScreen'

/** Điền / sửa đơn giá trong khung mã (giá trị tồn B2, bản vẽ SWXCvdRe… mục 3). */
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
const api = vi.fn()
vi.mock('@/lib/api', () => ({
  api: (...a: unknown[]) => api(...a),
  apiErrorText: (_e: unknown, f: string) => f,
  ApiError: class extends Error {},
}))
afterEach(() => {
  cleanup()
  api.mockReset()
  refresh.mockReset()
})

const row = (p: Partial<TonRow>): TonRow => ({
  material_id: 'm1',
  code: 'GOT0021',
  name: 'Gót chân bán nguyệt đen',
  unit: 'Cái',
  qty_ok: 1180,
  on_hand: 1180,
  qty_qc: 0,
  qty_blocked: 0,
  reserved: 0,
  available: 1180,
  shelf_location: null,
  is_low: false,
  min_stock: 0,
  don_gia: null,
  gia_tri: null,
  nguon: null,
  ...p,
})
const dong = (p: Record<string, unknown>) => ({
  id: 'mv1',
  qty: 1180,
  unit_cost: null,
  po_line_id: null,
  ngay: '2026-11-29',
  doc_id: 'd1',
  doc_code: 'KK-2026-0008',
  doc_kind: 'stocktake',
  la_dao: false,
  vi_sao: null,
  ...p,
})

describe('SuaGia', () => {
  it('mã chưa giá: ô điền mở sẵn, lưu gọi dien-gia cho đúng mã', async () => {
    api.mockImplementation((url: string) =>
      url.endsWith('/gia')
        ? Promise.resolve({
            dong: [dong({})],
            mac_dinh: 'mv1',
            nhat_ky: [],
            co_the_sua: true,
          })
        : Promise.resolve({ ma: 1, dong: 1, bo_qua: [] }),
    )
    const xong = vi.fn()
    render(<SuaGia row={row({})} coTheSua onXong={xong} />)
    const o = await screen.findByRole('textbox', { name: 'Đơn giá mới GOT0021' })
    fireEvent.change(o, { target: { value: '12.500' } })
    expect(screen.getByText('14.750.000')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu giá' }))
    await waitFor(() => expect(xong).toHaveBeenCalled())
    expect(api).toHaveBeenCalledWith('/api/dept/warehouse/stock/dien-gia', {
      method: 'POST',
      body: { items: [{ material_id: 'm1', gia: 12500 }] },
    })
    expect(refresh).toHaveBeenCalled()
  })

  it('giá theo đơn mua: không có ô, nói nhờ Cung ứng', async () => {
    api.mockResolvedValue({
      dong: [dong({ po_line_id: 'l1', unit_cost: 159000, vi_sao: 'Giá lấy từ đơn mua — nhờ Cung ứng sửa giá trên đơn.' })], // prettier-ignore
      mac_dinh: null,
      nhat_ky: [],
      co_the_sua: true,
    })
    render(
      <SuaGia row={row({ don_gia: 159000, gia_tri: 1 })} coTheSua onXong={vi.fn()} />,
    )
    expect(await screen.findByText(/nhờ Cung ứng sửa giá/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Sửa đơn giá' })).toBeNull()
  })

  it('đã có giá: Sửa đơn giá → gửi giá cũ đã thấy + lý do; không quyền thì nói ai sửa', async () => {
    api.mockImplementation(
      (url: string, init?: { method?: string }) =>
      init?.method === 'POST'
        ? Promise.resolve({ ok: true })
        : Promise.resolve({ dong: [dong({ unit_cost: 330 })], mac_dinh: 'mv1', nhat_ky: [], co_the_sua: true }), // prettier-ignore
    )
    render(<SuaGia row={row({ code: 'NHO0350', don_gia: 330, gia_tri: 1 })} coTheSua onXong={vi.fn()} />) // prettier-ignore
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa đơn giá' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Đơn giá mới NHO0350' }), { target: { value: '300' } }) // prettier-ignore
    fireEvent.click(screen.getByRole('button', { name: 'Lưu giá' }))
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/api/dept/warehouse/stock/m1/gia', {
        method: 'POST',
        body: {
          movement_id: 'mv1',
          gia_cu: 330,
          gia_moi: 300,
          ly_do: 'nham',
          ghi_chu: null,
        },
      }),
    )
    cleanup()
    render(
      <SuaGia
        row={row({ don_gia: 330, gia_tri: 1 })}
        coTheSua={false}
        onXong={vi.fn()}
      />,
    )
    expect(await screen.findByText(/Trưởng kho hoặc Kế toán trưởng/)).toBeTruthy()
  })
})
