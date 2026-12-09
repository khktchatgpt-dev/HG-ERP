import { authService } from '@/modules/core/auth/auth.service'
import { canAction } from '@/modules/core/rbac/rbac.service'
import { noiNhanService } from '@/modules/dept/warehouse/noi-nhan.service'
import { stockRepo } from '@/modules/dept/warehouse/stock.repo'
import { materialUnitsRepo } from '@/modules/dept/warehouse/material-units.repo'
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
  const [noi, company, tpl, canEdit, tonSan, donViKhac, canKhaiDv] = await Promise.all([
    noiNhanService.list(user),
    // Xem bản in TRƯỚC khi ghi sổ (yêu cầu 16/09): mẫu 02-VT + khối công ty.
    settingsService.getAll(),
    docTemplatesService.get('PXK'),
    user.role === 'admin'
      ? Promise.resolve(true)
      : canAction(user, 'warehouse.stock.write'),
    stockRepo.conTon(),
    // Đơn vị khác (0314): gõ số theo Con / Thùng…, máy đổi về ĐVT kho.
    materialUnitsRepo.listAll(),
    user.role === 'admin'
      ? Promise.resolve(true)
      : canAction(user, 'warehouse.material.update'),
  ])
  // Q2: mã đã khai đơn vị khác → đơn vị lần xuất trước (chờ danh sách mã ở trên).
  const dvQuen = await materialUnitsRepo.donViXuatGanNhat(Object.keys(donViKhac))

  return (
    <XuatScreen
      noiNhan={noi.rows}
      gan={noi.gan}
      tonSan={tonSan}
      donViKhac={donViKhac}
      canKhaiDv={canKhaiDv}
      dvQuen={dvQuen}
      today={todayVn()}
      nguoiLap={user.name ?? user.email}
      canEdit={canEdit}
      company={company}
      tpl={tpl}
    />
  )
}
