import { redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { transferDocsService } from '@/modules/dept/production/transfer-docs.service'
import { isProductionStaff } from '@/modules/dept/production/perms'
import { transferDiffsService } from '@/modules/dept/production/transfer-diffs.service'
import { LapPhieuScreen } from './LapPhieuScreen'

export const metadata = { title: 'Giao nhận · Lập phiếu giao' }
export const dynamic = 'force-dynamic'

/**
 * LẬP PHIẾU GIAO TỔ — trang riêng (B1, bản vẽ C3CFrTWYecbksn1AP3WNSV, duyệt
 * 02/12/2026). Cùng quyền vào với danh sách Giao nhận. Chỉ tải danh mục (tổ,
 * công đoạn, lệnh đang chạy); dòng của lệnh tải ở client theo lệnh + công đoạn.
 */
export default async function LapPhieuPage({
  searchParams,
}: {
  searchParams: Promise<{
    lsx?: string
    tu?: string
    cd?: string
    ct?: string | string[]
    /** Giao bù cho dòng chênh Thiếu (B3). */
    chenh?: string
    /** Giao lại hàng đã sửa của phiếu trả lỗi PTL (B4). */
    sua?: string
  }>
}) {
  const user = await authService.requirePageUser()
  const sp = await searchParams
  const canRecord = user.role === 'admin' || (await isProductionStaff(user))
  if (!canRecord) redirect('/thongke/lenh')
  const noi =
    sp.chenh || sp.sua
      ? await transferDiffsService.phieuNoi({ chenh: sp.chenh, sua: sp.sua })
      : null
  const data = await transferDocsService.lapPhieuMeta(user, {
    lsxId: noi?.lsx_id ?? sp.lsx,
  })
  return (
    <LapPhieuScreen
      data={data}
      chon={
        noi
          ? { tu: noi.tu_to ?? undefined, cd: noi.tu_cd, noi }
          : {
              tu: sp.tu,
              cd: sp.cd,
              ct: sp.ct === undefined ? undefined : [sp.ct].flat(),
            }
      }
      noiHong={!!(sp.chenh || sp.sua) && !noi}
    />
  )
}
