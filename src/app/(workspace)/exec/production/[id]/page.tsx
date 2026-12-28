import { notFound } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { tienDoLenhService } from '@/modules/core/exec/tien-do-lenh.service'
import { ExecKitFrame } from '../../_shell/KitFrame'
import { MucDam } from '../chung'
import { TienDoScreen } from './TienDoScreen'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Ban Giám đốc · Tiến độ lệnh' }

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/**
 * TIẾN ĐỘ MỘT LỆNH (/exec/production/[id]) — đích bấm dòng của danh sách Theo dõi sản
 * xuất (bản vẽ duyệt 28/12/2026, màn 2). Chỉ xem; duyệt lệnh và hồ sơ đầy đủ vẫn ở
 * `/exec/lsx/[id]`. Layout exec đã gác quyền.
 */
export default async function TienDoLenhPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const [user, { id }] = await Promise.all([authService.requirePageUser(), params])
  if (!UUID.test(id)) notFound()
  const lenh = await tienDoLenhService.load(user, id)
  if (!lenh) notFound()
  return (
    <ExecKitFrame screen>
      <MucDam>
        <TienDoScreen lenh={lenh} />
      </MucDam>
    </ExecKitFrame>
  )
}
