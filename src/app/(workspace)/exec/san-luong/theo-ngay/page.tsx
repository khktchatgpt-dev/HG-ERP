import { authService } from '@/modules/core/auth/auth.service'
import { theoNgayService } from '@/modules/core/exec/theo-ngay.service'
import { ExecKitFrame } from '../../_shell/KitFrame'
import { MucDam } from '../../production/chung'
import { TheoNgayScreen } from './TheoNgayScreen'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Ban Giám đốc · Sản lượng theo ngày' }

/**
 * SẢN LƯỢNG THEO NGÀY (/exec/san-luong/theo-ngay) — `?tu=&den=` một ngày hoặc một khoảng,
 * `?lenh=&ma=` thu hẹp. Không có ngày thì mở ngày gần nhất có sổ. Layout exec đã gác quyền.
 */
export default async function TheoNgayPage({
  searchParams,
}: {
  searchParams: Promise<{ tu?: string; den?: string; lenh?: string; ma?: string }>
}) {
  const [user, loc] = await Promise.all([authService.requirePageUser(), searchParams])
  const d = await theoNgayService.load(user, loc)
  return (
    <ExecKitFrame screen>
      <MucDam>
        <TheoNgayScreen d={d} />
      </MucDam>
    </ExecKitFrame>
  )
}
