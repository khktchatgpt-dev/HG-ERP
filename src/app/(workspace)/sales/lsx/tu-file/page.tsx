import { redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { canAction } from '@/modules/core/rbac/rbac.service'
import { TuFileScreen } from './TuFileScreen'

export const metadata = { title: 'Bán hàng · Tạo lệnh từ file Excel' }

/**
 * Tạo lệnh từ file Excel (B1, 15/12/2026). Gác đúng hai quyền mà lượt Tạo cần: phát
 * lệnh + lập đơn bán. Mọi dữ liệu (khách, hồ sơ) đến từ nhịp đọc file.
 */
export default async function LsxTuFilePage() {
  const user = await authService.requirePageUser()
  const [lsx, order] = await Promise.all([
    canAction(user, 'production.lsx.issue'),
    canAction(user, 'sales.order.manage'),
  ])
  if (!lsx || !order) redirect('/sales/lsx')
  return <TuFileScreen />
}
