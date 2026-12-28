import { authService } from '@/modules/core/auth/auth.service'
import { baoCaoSxService } from '@/modules/core/exec/bao-cao-sx.service'
import { ExecKitFrame } from '../_shell/KitFrame'
import { MucDam } from '../production/chung'
import { BaoCaoScreen } from './BaoCaoScreen'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Ban Giám đốc · Báo cáo sản xuất' }

/**
 * BÁO CÁO TỔNG HỢP SẢN XUẤT (/exec/bao-cao-san-xuat) — `?kieu=thang|tuan&ngay=` một ngày
 * bất kỳ trong kỳ, `?muc=` mục đang mở. Không có ngày thì mở kỳ gần nhất có sổ.
 */
export default async function BaoCaoPage({
  searchParams,
}: {
  searchParams: Promise<{ kieu?: string; ngay?: string; muc?: string }>
}) {
  const [user, { kieu, ngay, muc }] = await Promise.all([
    authService.requirePageUser(),
    searchParams,
  ])
  const d = await baoCaoSxService.load(user, { kieu, ngay })
  return (
    <ExecKitFrame screen>
      <MucDam>
        <BaoCaoScreen d={d} mucDau={muc ?? null} />
      </MucDam>
    </ExecKitFrame>
  )
}
