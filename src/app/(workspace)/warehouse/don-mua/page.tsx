import { authService } from '@/modules/core/auth/auth.service'
import { loadSoDonMua } from '@/modules/dept/warehouse/so-don-mua.service'
import { todayVn } from '@/lib/date-vn'
import { SoDonMuaScreen } from './SoDonMuaScreen'

export const metadata = { title: 'Kho · Đơn mua' }
export const dynamic = 'force-dynamic'

/**
 * KHO › ĐƠN MUA — sổ MỌI đơn mua (cả nháp / chờ duyệt từ 22/12/2026, chỉ xem,
 * tab riêng + xếp cuối "Tất cả"), khuôn C (B1, bản vẽ
 * https://claude.ai/artifact/1YfP3gef9pt79kv2j7NM6u, Q1–Q6 + V1–V3 duyệt
 * 07/12/2026). Gồm đơn ngoài lệnh và đơn đã về đủ — hai thứ "Đơn mua theo lệnh"
 * và "Nhận hàng" không bày. `?q=` = từ khoá mang sang từ Nhận hàng ("Tìm trong
 * mọi đơn →", kèm `tu=ngoai`) hoặc lượt tìm trước khi mở một đơn — màn tự ghi
 * lên URL và tự đọc lại ở trình duyệt (11/12/2026) để Back trả về đúng kết quả.
 * Chỉ đọc: nhận hàng ở trang một đơn.
 */
export default async function SoDonMuaPage() {
  await authService.requirePageUser()
  const today = todayVn()
  const dons = await loadSoDonMua(today)
  return <SoDonMuaScreen dons={dons} today={today} />
}
