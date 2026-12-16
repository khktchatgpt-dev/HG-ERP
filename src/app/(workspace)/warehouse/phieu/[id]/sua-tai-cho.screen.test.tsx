// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ApiError } from '@/lib/api'
import { SuaTaiChoSheet } from './sua-tai-cho'

/**
 * HỘP "SỬA SỐ LƯỢNG" TẠI CHỖ — phiếu xuất dùng chung hộp của phiếu nhập từ
 * 12/12/2026 (chủ dự án: "Có, làm phiếu xuất"). Màn thật cần phiên đăng nhập nên
 * soi hộp bằng test: chữ hướng dẫn đúng loại phiếu, câu chặn khi chưa đổi, và lượt
 * Lưu gửi đúng dòng đã đổi tới cùng route của phiếu nhập.
 */

const api = vi.fn()
vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/api')>()),
  api: (...a: unknown[]) => api(...a),
}))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }),
}))
afterEach(() => {
  cleanup()
  api.mockReset()
  refresh.mockReset()
})

const DONG = [
  { id: 'mv1', code: 'SAT0352', name: 'Thép hộp 20x40', unit: 'Kg', qty: 20 },
  { id: 'mv2', code: 'VIT0012', name: 'Vít đầu dù 4x15', unit: 'Con', qty: 300 },
]

describe('SuaTaiChoSheet — phiếu xuất', () => {
  it('nói luật của phiếu xuất; chưa đổi thì chặn tại chỗ; Lưu gửi đúng dòng đã đổi rồi tải lại', async () => {
    const onClose = vi.fn()
    api.mockResolvedValue({ tom_tat: 'SAT0352: 20 → 200 Kg' })
    render(
      <SuaTaiChoSheet
        docId="x1"
        code="PXK-2026-0143"
        xuat
        dong={DONG}
        onClose={onClose}
      />,
    )
    expect(screen.getByText(/Tăng số xuất chỉ được khi kho còn đủ hàng/)).toBeTruthy()
    expect(screen.queryByText(/Bớt số chỉ được khi hàng còn trong kho/)).toBeNull()
    expect(screen.getByPlaceholderText('ví dụ: gõ nhầm 200, thực xuất 20')).toBeTruthy()
    expect(screen.getByText('Chưa đổi số dòng nào')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Số đúng SAT0352'), {
      target: { value: '200' },
    })
    const luu = screen.getByRole('button', { name: 'Lưu · 1 dòng đổi' })
    fireEvent.click(luu)
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(api).toHaveBeenCalledWith('/api/dept/warehouse/docs/x1/sua-so-luong', {
      method: 'PUT',
      body: { lines: [{ id: 'mv1', qty: 200 }], reason: null },
    })
    expect(refresh).toHaveBeenCalled()
  })

  it('máy chủ từ chối (kho không đủ) → câu lỗi hiện tại chỗ, hộp không đóng', async () => {
    const onClose = vi.fn()
    api.mockRejectedValue(
      new ApiError(
        409,
        'Kho không đủ để xuất thêm: SAT0352 cần thêm 180, tồn còn 100',
        'SUA_PHIEU_THIEU_TON',
      ),
    )
    render(
      <SuaTaiChoSheet
        docId="x1"
        code="PXK-2026-0143"
        xuat
        dong={DONG}
        onClose={onClose}
      />,
    )
    fireEvent.change(screen.getByLabelText('Số đúng SAT0352'), {
      target: { value: '200' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu · 1 dòng đổi' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/không đủ/))
    expect(onClose).not.toHaveBeenCalled()
  })

  it('phiếu nhập giữ nguyên chữ cũ', () => {
    render(
      <SuaTaiChoSheet docId="r1" code="PNK-2026-0299" dong={DONG} onClose={vi.fn()} />,
    )
    expect(screen.getByText(/Bớt số chỉ được khi hàng còn trong kho/)).toBeTruthy()
    expect(screen.getByPlaceholderText('ví dụ: NCC mang về NK-0236')).toBeTruthy()
  })
})
