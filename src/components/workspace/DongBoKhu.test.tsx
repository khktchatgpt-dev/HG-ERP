// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { DongBoKhu } from './DongBoKhu'

/**
 * MENU ĐI THEO TRANG (08/12/2026): chuyển trang trong cùng layout gia đình SX mà trang
 * đích thuộc khu khác khu vỏ đang bày → dựng lại layout MỘT lần. Hỏng im lặng (menu chỉ
 * đứng yên ở khu cũ), nên có test canh.
 */
const nav = { pathname: '/thongke/lenh' }
const refresh = vi.fn()
const router = { refresh }
vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useRouter: () => router,
}))

beforeEach(() => {
  refresh.mockClear()
  nav.pathname = '/thongke/lenh'
})
afterEach(cleanup)

describe('DongBoKhu — menu đi theo trang', () => {
  it('trang dùng chung giữ khu đang đứng: không dựng lại', () => {
    render(<DongBoKhu khu="production" />)
    expect(refresh).not.toHaveBeenCalled()
    cleanup()
    render(<DongBoKhu khu="thongke" />)
    expect(refresh).not.toHaveBeenCalled()
  })

  it('menu Sản xuất mà sang trang riêng của Thống kê: dựng lại một lần', () => {
    const v = render(<DongBoKhu khu="production" />)
    nav.pathname = '/thongke/ghi'
    v.rerender(<DongBoKhu khu="production" />)
    expect(refresh).toHaveBeenCalledTimes(1)
    // Layout dựng lại xong, vỏ đổi sang khu Thống kê → yên.
    v.rerender(<DongBoKhu khu="thongke" />)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('layout không đổi được khu: không quay vòng', () => {
    nav.pathname = '/thongke/giao-nhan'
    const v = render(<DongBoKhu khu="production" />)
    v.rerender(<DongBoKhu khu="production" />)
    v.rerender(<DongBoKhu khu="production" />)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('đi tiếp sang trang riêng khác khi vẫn lệch: gọi lại cho trang mới', () => {
    nav.pathname = '/thongke/ghi'
    const v = render(<DongBoKhu khu="production" />)
    nav.pathname = '/thongke/giao-nhan'
    v.rerender(<DongBoKhu khu="production" />)
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('menu Thống kê ở trang riêng của mình: yên', () => {
    nav.pathname = '/thongke/phieu/PBS-2026-1132'
    render(<DongBoKhu khu="thongke" />)
    expect(refresh).not.toHaveBeenCalled()
  })
})
