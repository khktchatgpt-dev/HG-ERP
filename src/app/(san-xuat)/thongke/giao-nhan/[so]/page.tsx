import { notFound, redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { transferDocsService } from '@/modules/dept/production/transfer-docs.service'
import { isProductionStaff } from '@/modules/dept/production/perms'
import { PhieuScreen } from './PhieuScreen'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ so: string }> }) {
  return { title: `Giao nhận · ${decodeURIComponent((await params).so)}` }
}

/**
 * CHI TIẾT PHIẾU GIAO TỔ theo số phiếu (B2, bản vẽ C3CFrTWY…, duyệt 02/12/2026).
 * Cùng quyền vào với danh sách Giao nhận; nút nào bấm được do service (`can`) nói.
 */
export default async function PhieuGiaoPage({
  params,
}: {
  params: Promise<{ so: string }>
}) {
  const user = await authService.requirePageUser()
  const canRecord = user.role === 'admin' || (await isProductionStaff(user))
  if (!canRecord) redirect('/thongke/lenh')
  const so = decodeURIComponent((await params).so)
  const data = await transferDocsService.detail(user, so)
  if (!data) notFound()
  return <PhieuScreen data={data} />
}
