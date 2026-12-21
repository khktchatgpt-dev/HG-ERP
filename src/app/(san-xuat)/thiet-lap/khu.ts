import 'server-only'
import type { User } from '@/modules/core/users/users.repo'
import { khuChoTrangChung } from '@/workspaces/resolveWorkspace'

/**
 * Đầu trang của nhóm "Thiết lập" nói khu người xem ĐANG ĐỨNG (22/12/2026, Q5 bản vẽ
 * EQefhMcfPqMFK5B7L6AdUe): thống kê mở Công đoạn thì thấy "Thống kê › Thiết lập",
 * quản đốc thấy "Sản xuất › Thiết lập" — cùng cách layout `(san-xuat)` chọn sidebar.
 */
export async function crumbThietLap(user: User): Promise<string> {
  const ws = await khuChoTrangChung(
    user,
    (w) => w.id === 'thongke' || w.id === 'production',
  )
  return `${ws?.id === 'thongke' ? 'Thống kê' : 'Sản xuất'} › Thiết lập`
}
