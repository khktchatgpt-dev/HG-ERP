import { redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { giaCongService } from '@/modules/dept/production/gia-cong.service'
import { isProductionStaff } from '@/modules/dept/production/perms'
import { productionRepo } from '@/modules/dept/production/production.repo'
import { GiaCongScreen } from './GiaCongScreen'
import { TAB_SO, type TabSo } from './gia-cong.shared'

export const metadata = { title: 'Thống kê · Gia công ngoài' }
export const dynamic = 'force-dynamic'

/**
 * SỔ GIA CÔNG (B2 Màn 1 + 5, bản vẽ CqEaovg9cit5uZL1ZyqpsR, duyệt 18/12/2026).
 * Khuôn C: "điểm nào đang giữ bao nhiêu hàng của lệnh nào". Tab cuối là danh mục
 * điểm do Thống kê tự quản (B2-7). Mọi số từ `giaCongService` (lib/gia-cong-so).
 */
export default async function GiaCongPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; diem?: string; ghi?: string }>
}) {
  const user = await authService.requirePageUser()
  if (!(user.role === 'admin' || (await isProductionStaff(user))))
    redirect('/thongke/lenh')
  const sp = await searchParams
  const [so, diem, phieu, stages] = await Promise.all([
    giaCongService.so(user),
    giaCongService.diem(),
    giaCongService.phieuGanDay(),
    productionRepo.listStages(),
  ])
  const tab: TabSo = TAB_SO.some((t) => t.key === sp.tab) ? (sp.tab as TabSo) : 'dang'
  const diemId = sp.diem && /^[0-9a-f-]{36}$/i.test(sp.diem) ? sp.diem : ''
  const ghi = sp.ghi && /^PGC-[0-9-]{4,20}$/.test(sp.ghi) ? sp.ghi : null
  return (
    <GiaCongScreen
      key={`${tab}|${diemId}`}
      data={{
        today: so.today,
        rows: so.rows,
        can_edit: so.can_edit,
        diem,
        phieu,
        stages: stages.map((s) => ({ code: s.code, label: s.label })),
      }}
      tabDau={tab}
      diemDau={diemId}
      ghi={ghi}
    />
  )
}
