import { redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { canAction } from '@/modules/core/rbac/rbac.service'
import { stageConfigService } from '@/modules/dept/production/stage-config.service'
import { ThemScreen } from './ThemScreen'
import { crumbThietLap } from '../../khu'

export const metadata = { title: 'Thiết lập · Thêm công đoạn' }
export const dynamic = 'force-dynamic'

/**
 * THÊM CÔNG ĐOẠN — B3 bản vẽ dựng lại Cấu hình công đoạn 21/12/2026 (Q6). Đoạn tĩnh
 * `moi` thắng `[code]` cùng cấp; mã "moi" vì thế bị giữ (`MA_GIU`, schema chặn).
 * `?sau=<mã>`: mở từ danh sách đang chọn công đoạn đó — đứng sau nó, đếm như nó.
 */
export default async function ThemCongDoanPage({
  searchParams,
}: {
  searchParams: Promise<{ sau?: string }>
}) {
  const [user, sp] = await Promise.all([authService.requirePageUser(), searchParams])
  if (!(await canAction(user, 'production.stage.configure'))) redirect('/production')
  const [data, crumb] = await Promise.all([
    stageConfigService.get(user),
    crumbThietLap(user),
  ])
  return <ThemScreen data={data} sau={sp.sau ?? null} crumb={crumb} />
}
