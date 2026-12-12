import { redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { transferDocsService } from '@/modules/dept/production/transfer-docs.service'
import { isProductionStaff } from '@/modules/dept/production/perms'
import { TheoLenhScreen } from './TheoLenhScreen'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Theo lệnh — giao đủ chưa' }

/**
 * THEO LỆNH (B1, bản vẽ https://claude.ai/artifact/CDbbzH7ks1jVBwL5srNABj khung 3,
 * duyệt A1–A5 12/12/2026). Mục menu "3 · Theo dõi BTP" — thay tab Theo lệnh cũ
 * trong danh sách phiếu (Q6). Cùng quyền vào với danh sách Giao nhận.
 */
export default async function TheoLenhPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const user = await authService.requirePageUser()
  const canRecord = user.role === 'admin' || (await isProductionStaff(user))
  if (!canRecord) redirect('/thongke/lenh')
  const [sp, p] = await Promise.all([searchParams, transferDocsService.theoLenh()])
  const tab = sp.tab === 'tat_ca' || sp.tab === 'chua_bang' ? sp.tab : 'cho_giao'
  return <TheoLenhScreen p={p} tabDau={tab} />
}
