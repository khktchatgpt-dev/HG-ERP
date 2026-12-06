import { authService } from '@/modules/core/auth/auth.service'
import { canAction } from '@/modules/core/rbac/rbac.service'
import { blockedService } from '@/modules/dept/warehouse/blocked.service'
import { HangChoScreen } from './HangChoScreen'

export const metadata = { title: 'Kho · Hàng chờ xử lý' }
export const dynamic = 'force-dynamic'

/** HÀNG CHỜ XỬ LÝ — `/warehouse/hang-cho` (B2/B3 kế hoạch nhận hàng, 06/12/2026). */
export default async function HangChoPage() {
  const user = await authService.requirePageUser()
  const [rows, canWrite] = await Promise.all([
    blockedService.listVoiQuyet(user),
    user.role === 'admin'
      ? Promise.resolve(true)
      : canAction(user, 'warehouse.stock.write'),
  ])
  return <HangChoScreen rows={rows} canWrite={canWrite} />
}
