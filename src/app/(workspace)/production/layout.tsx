import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { authService } from '@/modules/core/auth/auth.service'
import { canEnterWorkspace } from '@/workspaces/access'
import { khuChoTrangChung } from '@/workspaces/resolveWorkspace'
import { HEADER_DUONG_DAN, laTrangChungSx } from '@/workspaces/khu-dang-dung'
import { WorkspaceShell } from '@/components/workspace/WorkspaceShell'
import { DongBoKhu } from '@/components/workspace/DongBoKhu'
import { WORKSPACES, type WorkspaceConfig } from '@/workspaces/workspaces.config'

/**
 * Layout workspace Sản xuất (xưởng) — plan-production-workspace P1.
 * Quyền vào: theo `canEnterWorkspace` — từ 0086 xem chéo phải có quyền tường
 * minh `workspace.view.production` (openView đã bỏ); quyền này được seed cho
 * Kế hoạch & Cung ứng để giám sát tiến độ (SX-P5).
 * Ghi (tiến độ/sản lượng) vẫn do service guard.
 *
 * 22/12/2026: cấu hình công đoạn dời sang `/thiet-lap/cong-doan` (nhóm route `(san-xuat)`).
 * Cơ chế chọn khu theo trang dùng chung (`HEADER_DUONG_DAN` + `laTrangChungSx`) giữ lại
 * cho trang dùng chung nào sau này nằm dưới `/production`.
 */
const GIA_DINH = (ws: WorkspaceConfig) => ws.id === 'production' || ws.id === 'thongke'

export default async function ProductionLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await authService.currentUser()
  if (!user) redirect('/login')
  if (!(await canEnterWorkspace(user, 'production'))) redirect('/')
  const duong = (await headers()).get(HEADER_DUONG_DAN) ?? ''
  const dang = laTrangChungSx(duong) ? await khuChoTrangChung(user, GIA_DINH) : null
  const ws = dang && GIA_DINH(dang) ? dang : WORKSPACES.production

  return (
    <WorkspaceShell workspace={ws}>
      <DongBoKhu khu={ws.id} />
      {children}
    </WorkspaceShell>
  )
}
