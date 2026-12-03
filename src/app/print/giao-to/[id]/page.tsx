import { notFound, redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { settingsService } from '@/modules/core/settings/settings.service'
import { docTemplatesService } from '@/modules/core/doc-templates/doc-templates.service'
import { transferDocsService } from '@/modules/dept/production/transfer-docs.service'
import { GiaoToSheet } from '../GiaoToSheet'

/**
 * PHIẾU GIAO TỔ (PGT) — tờ giấy đi theo hàng từ tổ này sang tổ kia (B2, bản vẽ
 * https://claude.ai/artifact/C3CFrTWYecbksn1AP3WNSV mục D, duyệt Q5 02/12/2026).
 * Đọc cùng `transferDocsService.detail` với trang chi tiết — giấy và màn ra một
 * số. Bản vẽ tờ phiếu ở `GiaoToSheet` (dùng chung với bản xem trước lúc lập).
 */
export default async function GiaoToPrintPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const user = await authService.currentUser()
  if (!user) redirect('/login')
  const { id } = await params
  const [p, company, tpl] = await Promise.all([
    transferDocsService.detail(user, id),
    settingsService.getAll(),
    docTemplatesService.get('PGT'),
  ])
  if (!p) notFound()
  return <GiaoToSheet p={p} company={company} tpl={tpl} />
}
