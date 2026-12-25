import { notFound } from 'next/navigation'
import { cotGoc, cotTuTaoDaCo } from '@/lib/po-form'
import { isPoTemplate, poTemplateMeta } from '@/lib/po-template'
import { authService } from '@/modules/core/auth/auth.service'
import { canAction } from '@/modules/core/rbac/rbac.service'
import { poFormsService } from '@/modules/dept/supply/po-forms.service'
import { SuaMauScreen } from './SuaMauScreen'

export const metadata = { title: 'Mua hàng · Sửa mẫu đơn mua' }

/** SỬA MỘT MẪU ĐƠN MUA (0333) — `key` là khoá mẫu có sẵn hoặc id mẫu phòng tự đặt. */
export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  const [{ key }, user] = await Promise.all([params, authService.requirePageUser()])
  const [forms, canManage] = await Promise.all([
    poFormsService.list(),
    canAction(user, 'supply.po.manage'),
  ])
  const goc = isPoTemplate(key)
  const form = forms.find((f) =>
    goc ? f.is_base && f.base_template === key : !f.is_base && f.id === key,
  )
  if (!goc && !form) notFound()
  const t = goc ? key : form!.base_template
  return (
    <SuaMauScreen
      key={form?.updated_at ?? key}
      ma={key}
      template={t}
      tuDat={!goc}
      daSua={!!form}
      ten={goc ? poTemplateMeta(t).label : form!.name}
      cols={form?.columns ?? cotGoc(t)}
      cotPhong={cotTuTaoDaCo(forms.map((f) => f.columns))}
      canManage={canManage}
    />
  )
}
