// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { SuaThongTinXuatSheet, type DauXuatHien } from './sua-thong-tin-xuat'

/**
 * HỘP "SỬA THÔNG TIN" PHIẾU XUẤT (12/12/2026). Ca thật dẫn tới nó: PXK-2026-0058 ghi
 * nơi nhận "Kho" thay vì "Khoán Thúy" — phải đảo cả phiếu rồi lập lại. Hộp điền sẵn
 * đầu phiếu đang ghi, chưa đổi thì chặn tại chỗ, Lưu gửi đúng ô tới route riêng.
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

const NOI = [
  { id: 'r-kho', name: 'Kho', grp: 'khac' as const, department_id: null },
  { id: 'r-khoan', name: 'Khoán Thúy', grp: 'khoan' as const, department_id: null },
]
const DAU: DauXuatHien = {
  recipient_id: 'r-kho',
  noi: 'Kho',
  nguoi_lay: 'Tô thị Thanh Thúy',
  ghi_chu: 'Lấy gấp',
  dau: '[Vượt khả dụng] lệnh 13 cần trước',
}

function dung(dau: DauXuatHien = DAU, onClose = vi.fn()) {
  render(
    <SuaThongTinXuatSheet
      docId="x58"
      code="PXK-2026-0058"
      dau={dau}
      noiNhan={NOI}
      gan={[]}
      onClose={onClose}
    />,
  )
  return onClose
}

describe('SuaThongTinXuatSheet', () => {
  it('điền sẵn đầu phiếu; chưa đổi thì chặn; đổi người lấy → Lưu gửi cả ba ô rồi tải lại', async () => {
    api.mockResolvedValue({ tom_tat: 'Người lấy: Tô thị Thanh Thúy → Anh Tuấn' })
    const onClose = dung()
    expect((screen.getByLabelText('Người lấy') as HTMLInputElement).value).toBe(
      'Tô thị Thanh Thúy',
    )
    expect((screen.getByLabelText('Ghi chú phiếu') as HTMLInputElement).value).toBe(
      'Lấy gấp',
    )
    expect(screen.getByText(/Giữ nguyên vết máy ghi: \[Vượt khả dụng\]/)).toBeTruthy()
    expect(screen.getByText('Chưa đổi thông tin nào')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Người lấy'), {
      target: { value: 'Anh Tuấn' },
    })
    expect(
      screen.getByText(/Sẽ đổi: Người lấy: Tô thị Thanh Thúy → Anh Tuấn/),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu · 1 thay đổi' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(api).toHaveBeenCalledWith('/api/dept/warehouse/docs/x58/thong-tin-xuat', {
      method: 'PUT',
      body: {
        recipient_id: 'r-kho',
        nguoi_lay: 'Anh Tuấn',
        note: 'Lấy gấp',
        reason: null,
      },
    })
    expect(refresh).toHaveBeenCalled()
  })

  it('phiếu cũ chưa gắn danh mục nơi nhận → nói rõ để trống là giữ nguyên chữ đang in', () => {
    dung({ recipient_id: null, noi: 'Tổ Phôi', nguoi_lay: '', ghi_chu: '', dau: null })
    expect(
      screen.getByText(/Đang ghi “Tổ Phôi” — chưa gắn danh mục nơi nhận/),
    ).toBeTruthy()
    expect(screen.queryByText(/Giữ nguyên vết máy ghi/)).toBeNull()
  })

  it('máy chủ từ chối → câu lỗi tại chỗ, hộp không đóng', async () => {
    const { ApiError } = await import('@/lib/api')
    api.mockRejectedValue(new ApiError(409, 'Phiếu ngày 06/12/2026 thuộc kỳ kho đã chốt'))
    const onClose = dung()
    fireEvent.change(screen.getByLabelText('Ghi chú phiếu'), {
      target: { value: 'khác' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu · 1 thay đổi' }))
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toMatch(/kỳ kho đã chốt/),
    )
    expect(onClose).not.toHaveBeenCalled()
  })
})
