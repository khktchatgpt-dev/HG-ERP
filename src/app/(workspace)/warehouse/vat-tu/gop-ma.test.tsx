// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import xemThat from '@/test/fixtures/gop-ma-bul0058.json'
import { GopMaHop, viChuaGop } from './gop-ma'

/**
 * Hộp Gộp mã (B1 bản vẽ Tu9K1Epu63Qn5F1nerD22P). Dữ liệu xem trước là bản ĐO THẬT
 * 21/12/2026 của `materialsService.mergePreview` cho NK-0039 + BUL0058 (chỉ đọc).
 */
const api = vi.fn()
vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/api')>()),
  api: (...a: unknown[]) => api(...a),
}))
afterEach(() => {
  cleanup()
  api.mockReset()
})

const NK = xemThat.ma.find((m) => m.code === 'NK-0039')!
const BUL = xemThat.ma.find((m) => m.code === 'BUL0058')!
const ds = [
  { id: NK.id, code: 'NK-0039' },
  { id: BUL.id, code: 'BUL0058' },
]

describe('viChuaGop', () => {
  it('tích 1 mã → nói mã đang tích + việc làm tiếp', () => {
    expect(viChuaGop([{ id: 'x', code: 'BUL0058' }])).toBe(
      'Gộp cần từ 2 mã — đang tích 1 (BUL0058). Tích thêm mã cùng món rồi bấm lại.',
    )
  })
  it('tích 2 mã → mở hộp được', () => expect(viChuaGop(ds)).toBeNull())
})

describe('GopMaHop — NK-0039 vào BUL0058', () => {
  it('chọn sẵn mã nên giữ + tên trên đơn mua; nút nói đúng việc; tồn sau gộp 714', async () => {
    api.mockResolvedValueOnce(xemThat)
    render(<GopMaHop ds={ds} onClose={() => {}} onDone={() => {}} />)
    const nut = await screen.findByRole('button', { name: 'Gộp NK-0039 vào BUL0058' })
    expect(nut.getAttribute('aria-disabled')).toBeNull()
    expect(api.mock.calls[0][0]).toBe(`/api/dept/warehouse/materials/merge?ids=${NK.id},${BUL.id}`)
    expect((screen.getByRole('radio', { name: 'Giữ BUL0058' }) as HTMLInputElement).checked).toBe(true) // prettier-ignore
    expect(screen.getByText('tên đang in trên đơn mua PO-2026-0290', { exact: false })).toBeTruthy()
    expect(document.querySelector('.chua')?.textContent).toContain('tồn sau gộp 714 Con')
    expect(document.querySelector('.chua')?.textContent).toContain('7 dòng chuyển sang')
  })

  it('bấm gộp → gửi mã giữ, mã bỏ, tên đơn mua; báo câu kết quả', async () => {
    api.mockResolvedValueOnce(xemThat).mockResolvedValueOnce({
      keep_code: 'BUL0058',
      drop_codes: ['NK-0039'],
      moved: 7,
      ton_chuyen: 94,
      name: 'Bulon 6x30x15',
    })
    const onDone = vi.fn()
    render(<GopMaHop ds={ds} onClose={() => {}} onDone={onDone} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Gộp NK-0039 vào BUL0058' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(api.mock.calls[1]).toEqual([
      '/api/dept/warehouse/materials/merge',
      { method: 'POST', body: { keep: BUL.id, drops: [NK.id], name: 'Bulon 6x30x15' } },
    ])
    expect(onDone).toHaveBeenCalledWith(
      [NK.id],
      'Đã gộp NK-0039 vào BUL0058 · 7 dòng chuyển sang · tồn 714 Con · tên giữ “Bulon 6x30x15”.',
    )
  })

  it('điều kiện chưa qua → nút khoá, câu vướng + cách gỡ ngay trong hộp, không gửi', async () => {
    api.mockResolvedValueOnce({
      ...xemThat,
      checks: xemThat.checks.map((c) =>
        c.key === 'dot_kiem'
          ? { ...c, ok: false, cau: 'Đợt kiểm KK-2026-0009 đang mở có cả hai mã', cach: 'Duyệt hoặc huỷ đợt đó rồi gộp.' } // prettier-ignore
          : c,
      ),
    })
    render(<GopMaHop ds={ds} onClose={() => {}} onDone={() => {}} />)
    const nut = await screen.findByRole('button', { name: 'Gộp NK-0039 vào BUL0058' })
    expect(nut.getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText('Cách gỡ: Duyệt hoặc huỷ đợt đó rồi gộp.')).toBeTruthy()
    expect(document.querySelector('.chua')?.textContent).toContain('1 điều kiện chưa qua')
    fireEvent.click(nut)
    expect(api).toHaveBeenCalledTimes(1)
  })

  it('gõ tên khác mà để trống → khoá, nói "Gõ tên sau gộp"', async () => {
    api.mockResolvedValueOnce(xemThat)
    render(<GopMaHop ds={ds} onClose={() => {}} onDone={() => {}} />)
    await screen.findByRole('button', { name: 'Gộp NK-0039 vào BUL0058' })
    fireEvent.click(screen.getByRole('radio', { name: 'Gõ tên khác' }))
    expect(document.querySelector('.chua')?.textContent).toBe('Gõ tên sau gộp')
  })
})
