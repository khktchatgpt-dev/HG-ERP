import 'server-only'
import { redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { transferDocsService } from '@/modules/dept/production/transfer-docs.service'
import { isProductionStaff } from '@/modules/dept/production/perms'
import { vnTodayIso } from '@/lib/local-date'

const UUID = /^[0-9a-f-]{36}$/i

/**
 * Tải chung cho Tổng quan + Tồn BTP (GĐ1·2): cùng gác quyền với danh sách phiếu,
 * kỳ phiếu = 30 ngày tới hôm nay (phiếu còn chờ nhận luôn có mặt dù cũ hơn).
 */
export async function taiLuanChuyen(lsxRaw: string | undefined) {
  const user = await authService.requirePageUser()
  const canRecord = user.role === 'admin' || (await isProductionStaff(user))
  if (!canRecord) redirect('/thongke/lenh')
  const den = vnTodayIso()
  const d = new Date(`${den}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 30)
  const tu = d.toISOString().slice(0, 10)
  const lsx = lsxRaw && UUID.test(lsxRaw) ? lsxRaw : null
  return transferDocsService.luanChuyen(user, { tu, den, lsxId: lsx })
}
