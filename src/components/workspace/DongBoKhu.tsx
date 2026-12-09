'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { khuGhiCookie } from '@/workspaces/khu-dang-dung'
import type { WorkspaceId } from '@/workspaces/workspaces.config'

/**
 * MENU ĐI THEO TRANG khi chuyển trang trong CÙNG một layout (08/12/2026, chủ dự án:
 * "sao giờ thống kê lại ở khu sản xuất").
 *
 * Layout gia đình SX chọn sidebar theo cookie khu đang đứng, nhưng Next KHÔNG dựng lại
 * layout khi chuyển trang bên trong nó. Đang ở Lệnh SX với menu Sản xuất, bấm "Ghi sản
 * lượng" thì URL sang `/thongke/ghi` — trang RIÊNG của khu Thống kê — mà menu vẫn là Sản
 * xuất, không còn mục Phiếu đã ghi / Giao nhận; phải F5 mới đổi (đo 08/12: tải thẳng
 * `/thongke/ghi` ra menu Thống kê, bấm link tới nó thì không).
 *
 * Ở đây: trang đang mở thuộc một khu KHÁC khu vỏ đang bày — đúng luật `khuGhiCookie` mà
 * proxy dùng để ghi cookie, nên trang dùng chung (Lệnh, Hồ sơ lệnh, Báo cáo…) vẫn giữ khu
 * đang đứng — thì `router.refresh()` cho layout dựng lại với cookie proxy vừa ghi.
 *
 * Chỉ gọi MỘT lần cho mỗi đường dẫn: layout không đổi được khu (người xem không vào được
 * khu đích) thì thôi, không quay vòng.
 */
export function DongBoKhu({ khu }: { khu: WorkspaceId }) {
  const pathname = usePathname()
  const router = useRouter()
  const daGoi = useRef<string | null>(null)

  useEffect(() => {
    if (!khuGhiCookie(pathname, khu)) {
      daGoi.current = null
      return
    }
    if (daGoi.current === pathname) return
    daGoi.current = pathname
    router.refresh()
  }, [pathname, khu, router])

  return null
}
