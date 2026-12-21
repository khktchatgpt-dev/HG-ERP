// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { a11yViolations } from '@/test/a11y'
import { ONgay } from './o-ngay'

/** Ô ngày dd/mm/yyyy của khu Sản xuất / Thống kê (gia công UX vòng 1, U-4). */
afterEach(cleanup)

const o = () => screen.getByRole('textbox', { name: 'Ngày phiếu' }) as HTMLInputElement

describe('ONgay', () => {
  it('bày ISO thành dd/mm/yyyy; gõ liền "141226" ra 14/12/2026 và báo ISO', () => {
    const doi = vi.fn()
    render(<ONgay value="2026-12-05" onChange={doi} label="Ngày phiếu" />)
    expect(o().value).toBe('05/12/2026')
    fireEvent.change(o(), { target: { value: '14122026' } })
    expect(o().value).toBe('14/12/2026')
    expect(doi).toHaveBeenLastCalledWith('2026-12-14')
  })

  it('ngoài [min, max] vẫn báo ra (màn tự nói câu chặn) nhưng gạch đỏ + aria-invalid', () => {
    const doi = vi.fn()
    render(
      <ONgay value="2026-12-05" max="2026-12-21" onChange={doi} label="Ngày phiếu" />,
    )
    fireEvent.change(o(), { target: { value: '25/12/2026' } })
    expect(doi).toHaveBeenLastCalledWith('2026-12-25')
    expect(o().getAttribute('aria-invalid')).toBe('true')
  })

  it('gõ dở rồi rời ô thì trả về ngày đang giữ; xoá trắng thì báo rỗng', () => {
    const doi = vi.fn()
    render(<ONgay value="2026-12-05" onChange={doi} label="Ngày phiếu" />)
    fireEvent.change(o(), { target: { value: '12/1' } })
    expect(doi).not.toHaveBeenCalled()
    fireEvent.blur(o())
    expect(o().value).toBe('05/12/2026')
    fireEvent.change(o(), { target: { value: '' } })
    expect(doi).toHaveBeenLastCalledWith('')
  })

  it('không vi phạm a11y', async () => {
    const { container } = render(
      <ONgay value="2026-12-05" onChange={() => {}} label="Ngày phiếu" />,
    )
    expect(await a11yViolations(container)).toEqual([])
  })
})
