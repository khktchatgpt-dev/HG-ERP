import { authService } from '@/modules/core/auth/auth.service'
import { canAction } from '@/modules/core/rbac/rbac.service'
import { departmentsRepo } from '@/modules/core/departments/departments.repo'
import { settingsService } from '@/modules/core/settings/settings.service'
import { docTemplatesService } from '@/modules/core/doc-templates/doc-templates.service'
import { todayVn } from '@/lib/date-vn'
import { HoanKhoScreen } from './HoanKhoScreen'

export const metadata = { title: 'Kho · Hoàn kho từ tổ' }
export const dynamic = 'force-dynamic'

/** Tổ xếp theo CÔNG ĐOẠN, không theo chữ cái — cùng luật với màn Xuất kho. */
const TO_THEO_CONG_DOAN = [
  'phôi',
  'hàn',
  'nguội',
  'sơn sắt',
  'sơn nhôm',
  'may',
  'cắt vải',
  'cơ điện',
]
const thuTuTo = (n: string) => {
  const k = n.toLowerCase().replace(/^tổ\s+/, '')
  const i = TO_THEO_CONG_DOAN.indexOf(k)
  return i < 0 ? 99 : i
}

/**
 * HOÀN KHO TỪ TỔ — `/warehouse/nhap/hoan-kho`. 05/12/2026: KHÔNG chọn lệnh sản
 * xuất — chọn Tổ trả, tìm vật tư trong cả danh mục, giá hoàn = giá BQ hiện tại.
 */
export default async function HoanKhoPage() {
  const user = await authService.requirePageUser()

  const [deps, company, tpl, canEdit] = await Promise.all([
    departmentsRepo.list(),
    settingsService.getAll(),
    docTemplatesService.get('PNK'),
    user.role === 'admin'
      ? Promise.resolve(true)
      : canAction(user, 'warehouse.stock.write'),
  ])

  const to = deps
    .map((d) => d.name)
    .filter((n) => /^tổ\s+/i.test(n) || /^cắt vải$/i.test(n))
    .sort((a, b) => thuTuTo(a) - thuTuTo(b))

  return (
    <HoanKhoScreen
      to={to}
      today={todayVn()}
      nguoiNhan={user.name ?? user.email}
      canEdit={canEdit}
      company={company}
      tpl={tpl}
    />
  )
}
