import { authService } from '@/modules/core/auth/auth.service'
import { sanLuongService } from '@/modules/core/exec/san-luong.service'
import { ExecKitFrame } from '../_shell/KitFrame'
import { MucDam } from '../production/chung'
import { SanLuongScreen } from './SanLuongScreen'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Ban Giám đốc · Sản lượng hằng ngày' }

/**
 * SẢN LƯỢNG HẰNG NGÀY (/exec/san-luong) — bản vẽ duyệt 28/12/2026, màn 4.
 * `?tuan=yyyy-mm-dd` ngày bất kỳ trong tuần muốn xem, `?cd=` công đoạn đang mở; giữ trên
 * địa chỉ để mở một mã rồi quay lại vẫn đúng chỗ. Layout exec đã gác quyền.
 */
export default async function SanLuongPage({
  searchParams,
}: {
  searchParams: Promise<{ tuan?: string; cd?: string }>
}) {
  const [user, { tuan, cd }] = await Promise.all([
    authService.requirePageUser(),
    searchParams,
  ])
  const d = await sanLuongService.load(user, tuan)
  return (
    <ExecKitFrame screen>
      <MucDam>
        <SanLuongScreen key={d.ngay[0]} d={d} cdDau={cd ?? null} />
      </MucDam>
    </ExecKitFrame>
  )
}
