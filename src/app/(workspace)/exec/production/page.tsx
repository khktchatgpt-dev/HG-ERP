import { authService } from '@/modules/core/auth/auth.service'
import { gdSanXuatService } from '@/modules/core/exec/san-xuat.service'
import { GDSX_LOC, type GdsxLoc } from '@/lib/gd-san-xuat'
import { ExecKitFrame } from '../_shell/KitFrame'
import { MucDam } from './chung'
import { TheoDoiScreen } from './TheoDoiScreen'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Ban Giám đốc · Theo dõi sản xuất' }

/**
 * THEO DÕI SẢN XUẤT (/exec/production) — danh sách lệnh đang mở của Giám đốc: tới đâu,
 * vướng gì, phòng nào gỡ (bản vẽ duyệt 28/12/2026, màn 1). Layout exec đã gác quyền.
 *
 * `?loc=qua_han|toi_han|ngung_ghi|don_tre` — ô đếm đang bật, để mở một lệnh rồi quay
 * lại vẫn đúng chỗ đang xem.
 */
export default async function ExecProductionPage({
  searchParams,
}: {
  searchParams: Promise<{ loc?: string }>
}) {
  const [user, { loc }] = await Promise.all([authService.requirePageUser(), searchParams])
  const board = await gdSanXuatService.board(user)
  const dau = GDSX_LOC.includes(loc as GdsxLoc) ? (loc as GdsxLoc) : null
  return (
    <ExecKitFrame screen>
      <MucDam>
        <TheoDoiScreen board={board} locDau={dau} />
      </MucDam>
    </ExecKitFrame>
  )
}
