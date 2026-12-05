import { authService } from '@/modules/core/auth/auth.service'
import { canAction } from '@/modules/core/rbac/rbac.service'
import { noiNhanService } from '@/modules/dept/warehouse/noi-nhan.service'
import { settingsService } from '@/modules/core/settings/settings.service'
import { docTemplatesService } from '@/modules/core/doc-templates/doc-templates.service'
import { todayVn } from '@/lib/date-vn'
import { HoanKhoScreen } from './HoanKhoScreen'

export const metadata = { title: 'Kho · Hoàn kho từ tổ' }
export const dynamic = 'force-dynamic'

/**
 * HOÀN KHO TỪ TỔ — `/warehouse/nhap/hoan-kho`. 05/12/2026: KHÔNG chọn lệnh sản
 * xuất — chọn Tổ trả, tìm vật tư trong cả danh mục, giá hoàn = giá BQ hiện tại.
 */
export default async function HoanKhoPage() {
  const user = await authService.requirePageUser()

  const [noi, company, tpl, canEdit] = await Promise.all([
    noiNhanService.list(user),
    settingsService.getAll(),
    docTemplatesService.get('PNK'),
    user.role === 'admin'
      ? Promise.resolve(true)
      : canAction(user, 'warehouse.stock.write'),
  ])

  return (
    <HoanKhoScreen
      noiNhan={noi.rows}
      gan={noi.gan}
      today={todayVn()}
      nguoiNhan={user.name ?? user.email}
      canEdit={canEdit}
      company={company}
      tpl={tpl}
    />
  )
}
