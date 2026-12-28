import { notFound } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { chiTietMaService } from '@/modules/core/exec/chi-tiet-ma.service'
import { ExecKitFrame } from '../../../_shell/KitFrame'
import { MucDam } from '../../chung'
import { ChiTietMaScreen } from './ChiTietMaScreen'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Ban Giám đốc · Chi tiết một mã' }

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

const giaiMa = (s: string) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

/**
 * CHI TIẾT MỘT MÃ (/exec/production/[id]/[ma]) — đích bấm dòng sản phẩm ở Tiến độ một
 * lệnh (bản vẽ duyệt 28/12/2026, màn 3). Chỉ xem. Layout exec đã gác quyền.
 */
export default async function ChiTietMaPage({
  params,
}: {
  params: Promise<{ id: string; ma: string }>
}) {
  const [user, { id, ma }] = await Promise.all([authService.requirePageUser(), params])
  if (!UUID.test(id)) notFound()
  const d = await chiTietMaService.load(user, id, giaiMa(ma))
  if (!d) notFound()
  return (
    <ExecKitFrame screen>
      <MucDam>
        <ChiTietMaScreen key={d.code} d={d} />
      </MucDam>
    </ExecKitFrame>
  )
}
