import { taiLuanChuyen } from '../luan-chuyen.load'
import { TonBtpScreen } from './TonBtpScreen'

export const metadata = { title: 'Luân chuyển BTP · Tồn BTP' }
export const dynamic = 'force-dynamic'

/**
 * TỒN BÁN THÀNH PHẨM ba tầng (bản vẽ 69sM3sD119keYVSkNBLa7e, duyệt 10/12/2026).
 * Tải MỌI lệnh đang chạy một lượt — ba tầng là lát cắt của cùng dữ liệu, đổi tầng
 * ở trình duyệt (`?lsx=&sp=` qua `history.pushState`) không gọi lại máy chủ.
 */
export default async function TonBtpPage() {
  const p = await taiLuanChuyen(undefined)
  return (
    <TonBtpScreen
      ton={p.ton}
      stages={p.stages}
      teams={p.teams}
      lsx={p.lsx}
      sp={p.sp}
      phieuCho={p.phieu_cho}
      dauVao={p.dau_vao}
      today={p.today}
    />
  )
}
