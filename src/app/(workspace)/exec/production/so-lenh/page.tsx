import { authService } from '@/modules/core/auth/auth.service'
import { lsxService } from '@/modules/dept/production/lsx.service'
import { SoLenhScreen } from './SoLenhScreen'

export const metadata = { title: 'Ban Giám đốc · Mọi lệnh sản xuất' }

/**
 * MỌI LỆNH SẢN XUẤT (/exec/production/so-lenh) — sổ lệnh theo trạng thái, kể cả nháp,
 * chờ duyệt, đã xong. Trước 28/12/2026 là chính trang /exec/production; trang đó nay
 * chỉ theo dõi lệnh đang mở. Layout exec đã gác quyền.
 */
export default async function ExecSoLenhPage() {
  const user = await authService.requirePageUser()
  const { rows } = await lsxService.list(user, { page: 1, page_size: 300 })
  return <SoLenhScreen rows={rows} />
}
