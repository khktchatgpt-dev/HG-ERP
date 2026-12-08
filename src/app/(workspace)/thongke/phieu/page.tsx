import { authService } from '@/modules/core/auth/auth.service'
import { phieuDaGhiService } from '@/modules/dept/production/phieu-da-ghi.service'
import { laTab } from '@/lib/phieu-da-ghi'
import { PhieuDaGhiScreen } from './PhieuDaGhiScreen'

export const dynamic = 'force-dynamic'

/**
 * PHIẾU ĐÃ GHI — danh sách phiếu báo sản lượng của một kỳ (bản vẽ duyệt 08/12/2026
 * WufCimq4…, Artboard B, Bước 3). Tham số: `tu` · `den` (yyyy-mm-dd; mặc định mùng 1
 * tháng này → hôm nay, trần 92 ngày) do máy chủ đọc; `tab` · `lsx` · `cd` · `to` ·
 * `nguoi` · `q` chỉ là khung nhìn mở sẵn — lọc chạy ở trình duyệt.
 */
export default async function PhieuDaGhiPage({
  searchParams,
}: {
  searchParams: Promise<{
    tu?: string
    den?: string
    tab?: string
    lsx?: string
    cd?: string
    to?: string
    nguoi?: string
    q?: string
  }>
}) {
  const [sp, user] = await Promise.all([searchParams, authService.requirePageUser()])
  const p = await phieuDaGhiService.load(user, sp)
  return (
    <PhieuDaGhiScreen
      p={p}
      init={{
        tab: laTab(sp.tab) ? sp.tab : 'all',
        loc: {
          lsx: sp.lsx || null,
          stage: sp.cd || null,
          team: sp.to || null,
          actor: sp.nguoi || null,
          tim: (sp.q ?? '').slice(0, 200),
        },
      }}
    />
  )
}
