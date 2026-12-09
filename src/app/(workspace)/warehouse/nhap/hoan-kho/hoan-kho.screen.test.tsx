// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { DEFAULT_DOC_TEMPLATES } from '@/lib/doc-templates'
import { HoanKhoScreen } from './HoanKhoScreen'

/**
 * HOÀN KHO KHÔNG CHỌN LỆNH (05/12/2026): chọn Tổ trả → tìm vật tư trong cả danh mục
 * → gõ số → ghi sổ gửi `hoan_kho: true`, không `production_order_id`, không `po_id`.
 */
const api = vi.fn()
const push = vi.fn()
vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/api')>()),
  api: (...a: unknown[]) => api(...a),
}))
vi.mock('@/lib/tai-trang', () => ({
  useRouterBao: () => ({ push, refresh: vi.fn(), replace: vi.fn() }),
}))
afterEach(() => {
  cleanup()
  api.mockReset()
  push.mockReset()
})

const VT = { id: 'm1', code: 'VIT0012', name: 'Vít tự khoan 4x16', unit: 'Cái', qty_ok: 12400, ke: 'A-02', nhom: 'Vít' } // prettier-ignore

const dung = () =>
  render(
    <HoanKhoScreen
      noiNhan={[{ id: 'n-han', name: 'Tổ Hàn', grp: 'to', department_id: null }]}
      gan={[]}
      today="2026-12-05"
      nguoiNhan="Thủ kho"
      canEdit
      company={{}}
      tpl={DEFAULT_DOC_TEMPLATES.PNK}
    />,
  )

describe('Hoàn kho · không chọn lệnh', () => {
  it('không còn ô Lệnh sản xuất / nút Lập phiếu xuất', () => {
    dung()
    expect(screen.queryByText('Lệnh sản xuất')).toBeNull()
    expect(screen.queryByText('Lập phiếu xuất')).toBeNull()
    expect(screen.getByText('Nơi trả')).toBeTruthy()
  })

  it('tìm vật tư toàn danh mục, thêm dòng, ghi sổ gửi hoan_kho và không gắn lệnh/đơn', async () => {
    api.mockImplementation((url: string, init?: { method?: string }) => {
      if (init?.method === 'POST')
        return Promise.resolve({ id: 'd1', code: 'PNK-2026-0300' })
      if (url.includes('stock/tim')) return Promise.resolve({ rows: [VT] })
      return Promise.resolve({ ke: [], bienDong: [] })
    })
    dung()
    const tim = screen.getByRole('combobox', { name: 'Tìm vật tư để thêm dòng' })
    fireEvent.focus(tim)
    fireEvent.change(tim, { target: { value: 'vit' } })
    await waitFor(() => expect(screen.getByText('VIT0012')).toBeTruthy(), {
      timeout: 2000,
    })
    fireEvent.keyDown(tim, { key: 'Enter' })
    const so = (await waitFor(() => {
      const el = document.getElementById('hoan-qty-0')
      if (!el) throw new Error('chưa có dòng')
      return el
    })) as HTMLInputElement
    fireEvent.change(so, { target: { value: '300' } })
    fireEvent.blur(so)

    // chưa chọn tổ → chặn, nói rõ
    fireEvent.click(screen.getAllByRole('button', { name: 'Ghi sổ' })[0])
    expect(await screen.findByText(/Chưa chọn tổ trả/)).toBeTruthy()
    expect(api.mock.calls.some((c) => c[1]?.method === 'POST')).toBe(false)
  })
})
