import { authService } from '@/modules/core/auth/auth.service'
import { noiNhanService } from '@/modules/dept/warehouse/noi-nhan.service'
import { todayVn } from '@/lib/date-vn'
import { KY_TAT_CA, kyTuThamSo } from '@/lib/kho-so-phieu'
import { khoangSo } from '@/lib/kho-noi-nhan'
import { SoXuatScreen } from './SoXuatScreen'

export const metadata = { title: 'Kho · Sổ xuất theo nơi nhận' }
export const dynamic = 'force-dynamic'

/**
 * SỔ XUẤT THEO NƠI NHẬN (0311, bản vẽ XPaESqZXtiSYfWvDcP5QHf, duyệt 05/12/2026):
 * Kho đã xuất cho tổ / khoán / nơi này những gì, bao nhiêu tiền? Danh sách nơi
 * (kèm số dòng của kỳ) và sổ của nơi đang chọn tải song song trên server.
 */
export default async function SoXuatPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; ky?: string; tab?: string }>
}) {
  const user = await authService.requirePageUser()
  const sp = await searchParams
  const today = todayVn()
  const ky = sp.ky === undefined ? KY_TAT_CA : kyTuThamSo(sp.ky, today)
  const { tu, den } = khoangSo(ky, today)
  const ds = await noiNhanService.dem(user, tu, den)
  const chon = ds.find((n) => n.id === sp.id) ?? ds.find((n) => n.so_dong > 0) ?? null
  const so = chon
    ? await noiNhanService.so(user, { recipient_id: chon.id, tu, den })
    : null
  return (
    <SoXuatScreen
      key={`${ky}|${chon?.id ?? ''}`}
      ky={ky}
      today={today}
      noiNhan={ds}
      chonId={chon?.id ?? null}
      so={so}
      tab={sp.tab === 'vat-tu' || sp.tab === 'thang' ? sp.tab : 'phieu'}
    />
  )
}
