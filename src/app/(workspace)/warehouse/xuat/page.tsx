import { authService } from '@/modules/core/auth/auth.service'
import { canAction } from '@/modules/core/rbac/rbac.service'
import { departmentsRepo } from '@/modules/core/departments/departments.repo'
import { stockRepo } from '@/modules/dept/warehouse/stock.repo'
import { settingsService } from '@/modules/core/settings/settings.service'
import { docTemplatesService } from '@/modules/core/doc-templates/doc-templates.service'
import { todayVn } from '@/lib/date-vn'
import { XuatScreen } from './XuatScreen'

export const metadata = { title: 'Kho · Xuất hàng' }
export const dynamic = 'force-dynamic'

/**
 * XUẤT KHO THEO THỰC TẾ LẤY — `/warehouse/xuat` (Bước 2 Kho,
 * `docs/kho-buoc-2-xuat-kho.md`). Chủ dự án chốt 16/09/2026: không so định
 * mức; thủ kho ghi mã, số lượng, lý do và bộ phận nhận. 04/12/2026: KHÔNG chọn lệnh.
 *
 * Trang nạp tên phòng/tổ nhận và quyền ghi sổ. Cả danh mục vật tư (13.540 mã) KHÔNG
 * nạp — chỉ nạp MÃ CÒN TỒN kèm tồn dùng được: ô thêm dòng lọc tại máy, chọn xong
 * không phải tra tồn. Mã kho hết mới hỏi server (`stock/tim`).
 */
export default async function WarehouseIssuePage() {
  const user = await authService.requirePageUser()
  const [deps, company, tpl, canEdit, tonSan] = await Promise.all([
    departmentsRepo.list(),
    // Xem bản in TRƯỚC khi ghi sổ (yêu cầu 16/09): mẫu 02-VT + khối công ty.
    settingsService.getAll(),
    docTemplatesService.get('PXK'),
    user.role === 'admin'
      ? Promise.resolve(true)
      : canAction(user, 'warehouse.stock.write'),
    stockRepo.conTon(),
  ])

  return (
    <XuatScreen
      phong={deps.map((d) => d.name).sort((a, b) => a.localeCompare(b, 'vi'))}
      tonSan={tonSan}
      today={todayVn()}
      nguoiLap={user.name ?? user.email}
      canEdit={canEdit}
      company={company}
      tpl={tpl}
    />
  )
}
