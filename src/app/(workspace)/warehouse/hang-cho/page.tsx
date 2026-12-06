import { authService } from '@/modules/core/auth/auth.service'
import { canAction } from '@/modules/core/rbac/rbac.service'
import { blockedService } from '@/modules/dept/warehouse/blocked.service'
import { binsRepo, warehousesRepo } from '@/modules/dept/warehouse/stock.repo'
import { HangChoScreen } from './HangChoScreen'

export const metadata = { title: 'Kho · Hàng chờ xử lý' }
export const dynamic = 'force-dynamic'

/** HÀNG CHỜ XỬ LÝ — `/warehouse/hang-cho` (B2/B3 kế hoạch nhận hàng, 06/12/2026). */
export default async function HangChoPage() {
  const user = await authService.requirePageUser()
  const [rows, canWrite, keAll] = await Promise.all([
    blockedService.listVoiQuyet(user),
    user.role === 'admin'
      ? Promise.resolve(true)
      : canAction(user, 'warehouse.stock.write'),
    warehousesRepo.mainId().then((w) => binsRepo.list(w, { active_only: true })),
  ])
  // Kệ cất hàng sau khi mở khoá: khu tiếp nhận trước, rồi kệ thường — không kệ khoá / huỷ.
  const ke = keAll
    .filter((b) => b.kind === 'receiving' || b.kind === 'store')
    .sort((a, b) =>
      a.kind === b.kind ? a.code.localeCompare(b.code) : a.kind === 'receiving' ? -1 : 1,
    )
    .map((b) => ({ id: b.id, code: b.code, name: b.name, kind: b.kind }))
  return <HangChoScreen rows={rows} canWrite={canWrite} ke={ke} />
}
