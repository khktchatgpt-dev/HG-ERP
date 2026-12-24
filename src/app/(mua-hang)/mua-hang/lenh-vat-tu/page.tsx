import './vtl.css'
import { redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { dsLenhChon } from '@/modules/dept/supply/vat-tu-lenh.service'
import { GOC } from './vtl.shared'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Mua hàng · Vật tư theo lệnh' }

/**
 * VẬT TƯ THEO LỆNH — lối vào từ menu. Mở thẳng lệnh đứng đầu ô chọn lệnh: lệnh có
 * bảng kê mua xuất sớm nhất, chưa lệnh nào có bảng kê thì lệnh đang chạy xuất sớm
 * nhất. Quyền vào do layout khu Mua hàng gác; trang chỉ đọc.
 */
export default async function Page() {
  await authService.requirePageUser()
  const ds = await dsLenhChon()
  if (ds.length > 0) redirect(`${GOC}/${ds[0].id}`)
  return (
    <div className="vtl vtl">
      <div className="v-ph">
        <div>
          <div className="crumb">Cung ứng</div>
          <div className="dong">
            <h1>Vật tư theo lệnh</h1>
          </div>
        </div>
      </div>
      <div className="v-rong">
        <div className="ly">Chưa có lệnh sản xuất nào đang chạy.</div>
        <div>Lệnh được duyệt ở khu Bán hàng sẽ hiện ở đây để theo dõi vật tư.</div>
      </div>
    </div>
  )
}
