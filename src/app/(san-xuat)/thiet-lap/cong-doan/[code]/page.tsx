import { notFound, redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { canAction } from '@/modules/core/rbac/rbac.service'
import { stageConfigService } from '@/modules/dept/production/stage-config.service'
import { CongDoanCtScreen } from './CongDoanCtScreen'
import { crumbThietLap } from '../../khu'

export const metadata = { title: 'Thiết lập · Một công đoạn' }
export const dynamic = 'force-dynamic'

/**
 * TRANG MỘT CÔNG ĐOẠN — B2 bản vẽ dựng lại Cấu hình công đoạn 21/12/2026 (Q3, khung 2
 * https://claude.ai/artifact/BYe1dvDsa2fqu72nBHnyNW). "Công đoạn này đếm bằng gì,
 * tổ nào làm, phiếu ghi sổ có những ô nào, lỗi gì?" — thay khung sửa 400px bên
 * phải danh sách cũ. Quyền xem = quyền sửa (`production.stage.configure`).
 *
 * Danh mục cả 12 công đoạn vẫn tải trọn (nhỏ): trang cần nó cho "Đứng sau", "Nhận
 * hàng từ", ‹ › và luật thứ tự. `?moi=1` = vừa thêm từ danh sách.
 */
export default async function CongDoanCtPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>
  searchParams: Promise<{ moi?: string }>
}) {
  const [{ code }, sp, user] = await Promise.all([
    params,
    searchParams,
    authService.requirePageUser(),
  ])
  if (!(await canAction(user, 'production.stage.configure'))) redirect('/production')
  const [data, dongSo, crumb] = await Promise.all([
    stageConfigService.get(user),
    stageConfigService.lineCount(user, code),
    crumbThietLap(user),
  ])
  if (!data.stages.some((s) => s.code === code)) notFound()
  return (
    <CongDoanCtScreen
      key={code}
      data={data}
      code={code}
      dongSo={dongSo}
      moi={sp.moi === '1'}
      crumb={crumb}
    />
  )
}
