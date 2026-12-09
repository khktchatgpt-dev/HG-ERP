import { authService } from '@/modules/core/auth/auth.service'
import { soCongDoanLenhService } from '@/modules/dept/production/so-cong-doan-lenh.service'
import { LenhScreen } from './LenhScreen'

export const dynamic = 'force-dynamic'

/**
 * SỔ CÔNG ĐOẠN · MỘT LỆNH (bản vẽ 01/12/2026 GDwpPjrf…, artboard B bản 2 + C) —
 * lưới tháng như tờ Excel. Tham số: `thang` (yyyy-mm; mặc định tháng ghi gần nhất)
 * · `cd` (mã công đoạn | `all`) · `muc` (cum | ct | ca) · `sp` (MÃ HÀNG) · `dot` (nhãn
 * đợt giao) · `ghi=1`. `cd`/`muc`/`sp`/`dot`/`ghi` đổi phía client (không tải lại); đổi
 * tháng tải lại máy chủ.
 */
export default async function SoCongDoanLenhPage({
  params,
  searchParams,
}: {
  params: Promise<{ lsx: string }>
  searchParams: Promise<{
    thang?: string
    cd?: string
    muc?: string
    sp?: string
    dot?: string
    ghi?: string
  }>
}) {
  const [{ lsx }, sp, user] = await Promise.all([
    params,
    searchParams,
    authService.requirePageUser(),
  ])
  const p = await soCongDoanLenhService.load(user, lsx, sp)
  return (
    <LenhScreen
      key={`${p.lsx.id}|${p.thang}`}
      p={p}
      dau={{
        cd: sp.cd ?? null,
        muc: sp.muc ?? null,
        sp: sp.sp ?? null,
        dot: sp.dot ?? null,
        ghi: sp.ghi === '1',
      }}
    />
  )
}
