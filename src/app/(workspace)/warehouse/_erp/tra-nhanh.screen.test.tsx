// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { NutTraNhanh } from './tra-nhanh'

/** Nút ⓘ ở dòng phiếu: bấm mới hỏi máy chủ; hộp bày tồn theo kệ + biến động; Esc đóng. */
const api = vi.fn()
vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/api')>()),
  api: (...a: unknown[]) => api(...a),
}))
afterEach(() => {
  cleanup()
  api.mockReset()
})

const VT = { id: 'm1', code: 'NK-0194', name: 'Nút chân vuông', unit: 'cái', qty_ok: 951 }
const CT = {
  ke: [
    { material_id: 'm1', bin_id: 'b1', bin_code: 'A-01', stock_status: 'ok', qty: 900 },
    { material_id: 'm1', bin_id: 'b2', bin_code: 'K-QC', stock_status: 'qc', qty: 51 },
  ],
  bienDong: [
    {
      id: 'x1',
      created_at: '2026-12-04T10:00:00Z',
      direction: 'in',
      qty: 100,
      stock_status: 'ok',
      reason_code: null,
      doc_id: 'd1',
      doc_code: 'PNK-2026-0256',
      lenh_code: null,
    },
  ],
}

describe('NutTraNhanh', () => {
  it('chưa bấm thì không gọi máy chủ; bấm mới tải và bày kệ + phiếu gần nhất', async () => {
    api.mockResolvedValue(CT)
    render(<NutTraNhanh vt={VT} />)
    expect(api).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Tra nhanh NK-0194' }))
    expect(api).toHaveBeenCalledWith('/api/dept/warehouse/stock/m1')
    expect(await screen.findByText('A-01')).toBeTruthy()
    expect(screen.getByText('chờ kiểm')).toBeTruthy()
    expect(screen.getByText('PNK-2026-0256')).toBeTruthy()
    expect(screen.getByText(/951/)).toBeTruthy()
  })

  it('lỗi tải thì nói ngay trong hộp, Esc đóng hộp', async () => {
    api.mockRejectedValue(new Error('hỏng'))
    render(<NutTraNhanh vt={{ ...VT, qty_ok: null }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Tra nhanh NK-0194' }))
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy())
    expect(screen.getByText(/Tồn dùng được/).textContent).toContain('?')
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
