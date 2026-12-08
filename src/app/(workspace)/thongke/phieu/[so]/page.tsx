import { authService } from '@/modules/core/auth/auth.service'
import { phieuService } from '@/modules/dept/production/phieu.service'
import { KhongCoPhieu, PhieuScreen } from './PhieuScreen'

export const dynamic = 'force-dynamic'

const giaiMa = (s: string) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

/**
 * TRANG PHIẾU — một phiếu báo sản lượng theo SỐ (bản vẽ duyệt 08/12/2026 WufCimq4…,
 * Artboard C, Bước 4). `?lap=1` mở sẵn dòng lập biên bản lỗi (lối tắt từ Ghi sản lượng).
 */
export default async function PhieuPage({
  params,
  searchParams,
}: {
  params: Promise<{ so: string }>
  searchParams: Promise<{ lap?: string }>
}) {
  const [{ so }, sp, user] = await Promise.all([
    params,
    searchParams,
    authService.requirePageUser(),
  ])
  const docNo = giaiMa(so).trim()
  const p = await phieuService.get(user, docNo, { lap: sp.lap === '1' })
  if (!p) return <KhongCoPhieu docNo={docNo} />
  // `key` theo phiếu: bấm ‹ › sang phiếu khác thì ô đang gõ của phiếu cũ không đi theo.
  return <PhieuScreen key={p.doc.id} p={p} />
}
