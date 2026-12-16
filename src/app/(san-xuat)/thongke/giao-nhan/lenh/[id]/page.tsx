import { notFound, redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { transferDocsService } from '@/modules/dept/production/transfer-docs.service'
import { isProductionStaff } from '@/modules/dept/production/perms'
import { GiaoNhanLenhScreen } from './GiaoNhanLenhScreen'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Giao nhận · theo lệnh' }

const UUID = /^[0-9a-f-]{36}$/i

/**
 * TRANG GIAO NHẬN CỦA MỘT LỆNH (B2, bản vẽ https://claude.ai/artifact/97Zyer67kqdS7MdXHLxVyR
 * màn 2, duyệt Q1–Q5 04/12/2026). Cùng quyền vào với danh sách Giao nhận.
 */
export default async function GiaoNhanLenhPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string }>
}) {
  const user = await authService.requirePageUser()
  const canRecord = user.role === 'admin' || (await isProductionStaff(user))
  if (!canRecord) redirect('/thongke/lenh')
  const [{ id }, sp] = await Promise.all([params, searchParams])
  if (!UUID.test(id)) notFound()
  const data = await transferDocsService.trangLenh(user, id)
  if (!data) notFound()
  return <GiaoNhanLenhScreen data={data} tabDau={sp.tab === 'phieu' ? 'phieu' : 'du'} />
}
