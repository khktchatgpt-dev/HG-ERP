import { notFound } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { giaCongService } from '@/modules/dept/production/gia-cong.service'
import { productionRepo } from '@/modules/dept/production/production.repo'
import { HttpError } from '@/server/http'
import { PhieuGcScreen } from './PhieuGcScreen'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ so: string }> }) {
  const { so } = await params
  return { title: `Thống kê · ${decodeURIComponent(so)}` }
}

/** TRANG PHIẾU GIA CÔNG (B2 Màn 3, khuôn D): xem, sửa tại chỗ một lượt, xoá, in. */
export default async function PhieuGcPage({
  params,
}: {
  params: Promise<{ so: string }>
}) {
  const user = await authService.requirePageUser()
  const { so } = await params
  const [ct, stages] = await Promise.all([
    giaCongService.chiTiet(user, decodeURIComponent(so)).catch((e) => {
      if (e instanceof HttpError && e.status === 404) return null
      throw e
    }),
    productionRepo.listStages(),
  ])
  if (!ct) notFound()
  return (
    <PhieuGcScreen
      key={ct.dau.id + (ct.lich_su?.length ?? 0)}
      ct={ct}
      stages={stages.map((s) => ({ code: s.code, label: s.label }))}
    />
  )
}
