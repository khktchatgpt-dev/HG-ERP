import { redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { transferDiffsService } from '@/modules/dept/production/transfer-diffs.service'
import { isProductionStaff } from '@/modules/dept/production/perms'
import { ChenhScreen, type ChenhTab } from './ChenhScreen'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Xử lý chênh giao nhận' }

/**
 * XỬ LÝ CHÊNH (B3, bản vẽ https://claude.ai/artifact/YGuhv8bpsbattLAXU4GPrd
 * khung 3–5, duyệt C1–C6 12/12/2026). Khuôn B — hộp thư: dòng chênh sinh lúc
 * nhận, đóng bằng một trong bốn cách. Cùng quyền vào với Giao nhận.
 */
export default async function ChenhPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; id?: string }>
}) {
  const user = await authService.requirePageUser()
  const canRecord = user.role === 'admin' || (await isProductionStaff(user))
  if (!canRecord) redirect('/thongke/lenh')
  const [sp, p] = await Promise.all([searchParams, transferDiffsService.list(user)])
  const tab: ChenhTab = sp.tab === 'dang_sua' || sp.tab === 'xong' ? sp.tab : 'mo'
  return <ChenhScreen p={p} tabDau={tab} chonDau={sp.id ?? null} />
}
