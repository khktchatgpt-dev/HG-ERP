import { redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { transferDocsService } from '@/modules/dept/production/transfer-docs.service'
import { isProductionStaff } from '@/modules/dept/production/perms'
import { vnTodayIso } from '@/lib/local-date'
import { DS_TABS } from '@/lib/pgt-list'
import { laMuc, TAB_CUA_MUC, type PgtTab } from '@/lib/pgt-muc'
import { GiaoNhanScreen } from './GiaoNhanScreen'

export const metadata = { title: 'Sản xuất · Giao nhận' }
export const dynamic = 'force-dynamic'

const ISO = /^\d{4}-\d{2}-\d{2}$/
const UUID = /^[0-9a-f-]{36}$/i

/** Lùi `n` ngày từ một ngày ISO (giờ VN đã quy về ngày, không lệch múi). */
function lui(iso: string, n: number) {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString().slice(0, 10)
}

/**
 * DANH SÁCH PHIẾU GIAO TỔ (B3, bản vẽ C3CFrTWYecbksn1AP3WNSV mục A, 02/12/2026).
 * Kỳ (`?tu=&den=`, mặc định 30 ngày) và lệnh (`?lsx=`) lọc ở máy chủ; phiếu còn
 * chờ nhận luôn có mặt dù cũ hơn kỳ. Tổ / chiều / tab / tìm lọc ở client.
 */
export default async function GiaoNhanPage({
  searchParams,
}: {
  searchParams: Promise<{
    lsx?: string
    gui?: string
    tu?: string
    den?: string
    muc?: string
    tab?: string
  }>
}) {
  const user = await authService.requirePageUser()
  const sp = await searchParams
  const canRecord = user.role === 'admin' || (await isProductionStaff(user))
  if (!canRecord) redirect('/thongke/lenh')
  const today = vnTodayIso()
  const den = sp.den && ISO.test(sp.den) ? sp.den : today
  let tu = sp.tu && ISO.test(sp.tu) ? sp.tu : lui(den, 30)
  if (tu > den) tu = den
  const lsx = sp.lsx && UUID.test(sp.lsx) ? sp.lsx : null
  const data = await transferDocsService.danhSach(user, { tu, den, lsxId: lsx })
  // `?gui=`: vừa gửi phiếu — báo một dòng (giữ cho liên kết cũ).
  const gui = sp.gui && /^[A-Za-z0-9_-]{1,40}$/.test(sp.gui) ? sp.gui : null
  // `?muc=` (mục menu Luân chuyển BTP) mở tab đầu của mục; `?tab=` (ô đếm Tổng
  // quan) mở đúng tab. Không có cả hai → tab theo vai (Q1 03/12). Bấm menu khi đang
  // ở trang: prop đổi → hook đổi tab (không remount, giữ tổ / ô tìm).
  // Tab Theo lệnh cũ (link đã lưu) → trang Theo lệnh riêng (Q6, 12/12/2026).
  if (sp.tab === 'theo_lenh') redirect('/thongke/giao-nhan/theo-lenh')
  // Mục "Xử lý chênh" cũ (tab phiếu có chênh) → hộp thư dòng chênh (B3, 12/12/2026).
  if (sp.muc === 'chenh') redirect('/thongke/giao-nhan/chenh')
  const TABS: readonly string[] = [...DS_TABS, 'cho_giao']
  const tabDau: PgtTab | null =
    sp.tab && TABS.includes(sp.tab)
      ? (sp.tab as PgtTab)
      : laMuc(sp.muc)
        ? TAB_CUA_MUC[sp.muc]
        : null
  return <GiaoNhanScreen data={data} gui={gui} tabDau={tabDau} />
}
