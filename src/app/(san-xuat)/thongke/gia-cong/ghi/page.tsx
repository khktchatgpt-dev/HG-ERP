import { redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { giaCongService } from '@/modules/dept/production/gia-cong.service'
import { productionRepo } from '@/modules/dept/production/production.repo'
import type { LoaiPhieu } from '@/lib/gia-cong-so'
import { GhiPhieuScreen } from './GhiPhieuScreen'

export const metadata = { title: 'Thống kê · Ghi phiếu gia công' }
export const dynamic = 'force-dynamic'

const LOAI: readonly LoaiPhieu[] = ['nhan', 'giao', 'chuyen']

/**
 * GHI PHIẾU GIA CÔNG (B2 Màn 2, khuôn F, một nhịp — lưu là vào sổ). Lưới = phương án
 * MỞ của điểm đang chọn; khoản chưa có phương án thêm bằng "dòng ngoài phương án"
 * (máy chủ tự tạo, Q2).
 */
export default async function GhiPhieuPage({
  searchParams,
}: {
  searchParams: Promise<{ loai?: string; diem?: string }>
}) {
  const user = await authService.requirePageUser()
  const sp = await searchParams
  const [so, diem, stages, lenh] = await Promise.all([
    giaCongService.so(user),
    giaCongService.diem(),
    productionRepo.listStages(),
    productionRepo.listActive(),
  ])
  if (!so.can_edit) redirect('/thongke/gia-cong')
  const loai = LOAI.includes(sp.loai as LoaiPhieu) ? (sp.loai as LoaiPhieu) : 'nhan'
  const diemDau =
    sp.diem && diem.some((d) => d.id === sp.diem && d.is_active) ? sp.diem : ''
  return (
    <GhiPhieuScreen
      key={`${loai}|${diemDau}`}
      today={so.today}
      rows={so.rows}
      diem={diem
        .filter((d) => d.is_active)
        .map((d) => ({ id: d.id, label: d.label, name: d.name }))}
      stages={stages.map((s) => ({ code: s.code, label: s.label }))}
      lenh={lenh.map((l) => ({ id: l.id, code: l.code }))}
      loaiDau={loai}
      diemDau={diemDau}
    />
  )
}
