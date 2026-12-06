import { authService } from '@/modules/core/auth/auth.service'
import { loadSoDonMua } from '@/modules/dept/warehouse/so-don-mua.service'
import { todayVn } from '@/lib/date-vn'
import { SoDonMuaScreen } from './SoDonMuaScreen'

export const metadata = { title: 'Kho · Đơn mua' }
export const dynamic = 'force-dynamic'

/**
 * KHO › ĐƠN MUA — sổ MỌI đơn mua đã duyệt trở đi, khuôn C (B1, bản vẽ
 * https://claude.ai/artifact/1YfP3gef9pt79kv2j7NM6u, Q1–Q6 + V1–V3 duyệt
 * 07/12/2026). Gồm đơn ngoài lệnh và đơn đã về đủ — hai thứ "Đơn mua theo lệnh"
 * và "Nhận hàng" không bày. `?q=` = từ khoá mang sang từ Nhận hàng ("Tìm trong
 * mọi đơn →"). Chỉ đọc: nhận hàng ở trang một đơn.
 */
export default async function SoDonMuaPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>
}) {
  const [, sp] = await Promise.all([authService.requirePageUser(), searchParams])
  const today = todayVn()
  const dons = await loadSoDonMua(today)
  return (
    <SoDonMuaScreen dons={dons} today={today} qDau={sp.q?.trim().slice(0, 80) ?? ''} />
  )
}
