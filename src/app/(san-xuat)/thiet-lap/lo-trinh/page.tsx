import { authService } from '@/modules/core/auth/auth.service'
import { canAction } from '@/modules/core/rbac/rbac.service'
import {
  componentsService,
  isUnshaped,
} from '@/modules/dept/production/components.service'
import { canEditComponents } from '@/modules/dept/production/perms'
import { loadDinhHinhProps } from '@/app/(san-xuat)/thongke/lsx/[id]/dinh-hinh/load'
import { LoTrinhSpScreen } from './LoTrinhSpScreen'
import { crumbThietLap } from '../khu'

export const metadata = { title: 'Thiết lập · Lộ trình theo sản phẩm' }
export const dynamic = 'force-dynamic'

/**
 * LỘ TRÌNH CÔNG ĐOẠN — lưới mã SP × công đoạn (bản vẽ 21/12/2026
 * https://claude.ai/artifact/9H2dqyyoyk7jCZF21G48Ut, duyệt Q1–Q9). Mở thẳng một
 * lệnh: `?lsx=` hoặc lệnh đang chạy có hạn xuất sớm nhất; ô chọn Lệnh + ‹ › để đổi.
 *
 * TỰ NẠP KHI MỞ: lệnh cũ có định mức ở hồ sơ mà chưa có bảng thì nạp ngay, cùng
 * hàm nhịp duyệt dùng. Chỉ khi người xem có quyền sửa.
 */
export default async function LoTrinhPage({
  searchParams,
}: {
  searchParams: Promise<{ lsx?: string }>
}) {
  const user = await authService.requirePageUser()
  const q = await searchParams
  const [all, canEdit, canConfigure, crumb] = await Promise.all([
    componentsService.shapingOverview(),
    canEditComponents(user),
    canAction(user, 'production.stage.configure'),
    crumbThietLap(user),
  ])
  const rows = [...all].sort(
    (a, b) =>
      (a.lsx.ship_date ?? '9999').localeCompare(b.lsx.ship_date ?? '9999') ||
      a.lsx.code.localeCompare(b.lsx.code),
  )
  const lenhs = rows.map((r) => ({
    id: r.lsx.id,
    code: r.lsx.code,
    customer_name: r.lsx.customer_name,
    ship_date: r.lsx.ship_date,
  }))
  const picked = rows.find((r) => r.lsx.id === q.lsx) ?? rows[0] ?? null
  if (!picked)
    return (
      <LoTrinhSpScreen
        lenhs={[]}
        lenh={null}
        autoNap={null}
        canConfigure={canConfigure}
        crumb={crumb}
      />
    )

  let autoNap: { added: number; missing: string[] } | null = null
  if (canEdit && isUnshaped(picked) && picked.lines_missing_bom < picked.line_count) {
    try {
      const res = await componentsService.autoShapeFromBom(picked.lsx.id)
      if (res.status === 'added') autoNap = { added: res.added, missing: res.missing }
    } catch (e) {
      console.error('[lo-trinh] tự nạp bảng chi tiết lỗi', picked.lsx.id, e)
    }
  }
  const lenh = await loadDinhHinhProps(user, picked.lsx.id)
  return (
    <LoTrinhSpScreen
      lenhs={lenhs}
      lenh={lenh}
      autoNap={autoNap}
      canConfigure={canConfigure}
      crumb={crumb}
    />
  )
}
