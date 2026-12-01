import { authService } from '@/modules/core/auth/auth.service'
import { soCongDoanTongService } from '@/modules/dept/production/so-cong-doan-tong.service'
import { TongQuanScreen } from './TongQuanScreen'

export const dynamic = 'force-dynamic'

/**
 * SỔ CÔNG ĐOẠN · TỔNG QUAN (bản vẽ 01/12/2026
 * https://claude.ai/artifact/GDwpPjrfSVPL8xo8UUo93t artboard A). Lưới theo ngày cũ
 * (14/11) dời sang /thongke/so-cong-doan/thang.
 */
export default async function SoCongDoanTongPage() {
  // Gác đăng nhập; ai vào được khu Thống kê đều xem (như lưới theo ngày).
  await authService.requirePageUser()
  const p = await soCongDoanTongService.load()
  return <TongQuanScreen p={p} />
}
