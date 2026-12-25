import { authService } from '@/modules/core/auth/auth.service'
import { canAction } from '@/modules/core/rbac/rbac.service'
import { poFormsService } from '@/modules/dept/supply/po-forms.service'
import { MauDonScreen } from './MauDonScreen'

export const metadata = { title: 'Mua hàng · Mẫu đơn mua' }

/** MẪU ĐƠN MUA — danh sách (0333). Câu hỏi: "Phòng đang có mẫu nào, in những cột gì?" */
export default async function Page() {
  const user = await authService.requirePageUser()
  const [forms, canManage] = await Promise.all([
    poFormsService.list(),
    canAction(user, 'supply.po.manage'),
  ])
  return <MauDonScreen forms={forms} canManage={canManage} />
}
