import { authService } from '@/modules/core/auth/auth.service'
import { nxtCungUng } from '@/modules/dept/supply/nxt-cung-ung.service'
import { kyThang } from '@/lib/kho-nxt'
import { todayVn } from '@/lib/date-vn'
import { NhapXuatTonScreen } from './NhapXuatTonScreen'

export const metadata = { title: 'Mua hàng · Tồn kho · Nhập xuất theo kỳ' }
export const dynamic = 'force-dynamic'

/**
 * NHẬP XUẤT TỒN — khuôn C. Trả lời: "kỳ này từng loại vật tư nhập bao nhiêu, dùng bao
 * nhiêu, còn bao nhiêu, và đã đặt thêm chưa". `?ky=YYYY-MM` hoặc `?ky=nam` (từ đầu năm).
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ ky?: string }>
}) {
  const user = await authService.requirePageUser()
  const { ky: chon } = await searchParams
  const homNay = todayVn()
  const thang = /^\d{4}-(0[1-9]|1[0-2])$/.test(chon ?? '') ? chon! : homNay.slice(0, 7)
  const caNam = chon === 'nam'
  const ky = caNam
    ? { tu: `${homNay.slice(0, 4)}-01-01`, den: homNay }
    : kyThang(`${thang}-01`)
  const { rows, thangDau } = await nxtCungUng(user, ky)
  return (
    <NhapXuatTonScreen
      rows={rows}
      ky={caNam ? 'nam' : thang}
      tu={ky.tu}
      den={ky.den < homNay ? ky.den : homNay}
      thangDau={thangDau ?? homNay.slice(0, 7)}
      thangNay={homNay.slice(0, 7)}
    />
  )
}
