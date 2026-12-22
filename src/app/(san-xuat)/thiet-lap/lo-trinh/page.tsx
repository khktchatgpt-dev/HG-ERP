import { authService } from '@/modules/core/auth/auth.service'
import {
  componentsService,
  isUnshaped,
} from '@/modules/dept/production/components.service'
import { canEditComponents } from '@/modules/dept/production/perms'
import { loadDinhHinhProps } from '@/app/(san-xuat)/thongke/lsx/[id]/dinh-hinh/load'
import {
  hoSoKhai,
  loTrinhTongService,
} from '@/modules/dept/production/lo-trinh-tong.service'
import { lsxLinesRepo } from '@/modules/dept/production/lsx-lines.repo'
import { LoTrinhSpScreen } from './LoTrinhSpScreen'
import { LoTrinhTongScreen } from './LoTrinhTongScreen'
import { crumbThietLap } from '../khu'

export const metadata = { title: 'Thiết lập · Lộ trình theo sản phẩm' }
export const dynamic = 'force-dynamic'

/**
 * LỘ TRÌNH CÔNG ĐOẠN — lưới mã SP × công đoạn (bản vẽ 21/12/2026
 * https://claude.ai/artifact/9H2dqyyoyk7jCZF21G48Ut, duyệt Q1–Q9). Mở thẳng một
 * lệnh: `?lsx=` — không có thì lưới GỘP mọi lệnh đang chạy (B4 bản vẽ
 * EQefhMcfPqMFK5B7L6AdUe, Q4 22/12/2026, chỉ đọc). `&ap=<mã>`: tới từ ô ◐ để áp theo hồ sơ SP.
 *
 * TỰ NẠP KHI MỞ: lệnh cũ có định mức ở hồ sơ mà chưa có bảng thì nạp ngay, cùng
 * hàm nhịp duyệt dùng. Chỉ khi người xem có quyền sửa.
 */
export default async function LoTrinhPage({
  searchParams,
}: {
  searchParams: Promise<{ lsx?: string; ap?: string; cd?: string }>
}) {
  const user = await authService.requirePageUser()
  const q = await searchParams
  if (!q.lsx) {
    const [data, crumb] = await Promise.all([
      loTrinhTongService.get(user),
      crumbThietLap(user),
    ])
    const cdDau = data.cfg.some((s) => s.code === q.cd) ? q.cd : ''
    return <LoTrinhTongScreen data={data} crumb={crumb} cdDau={cdDau} />
  }
  const [all, canEdit, crumb] = await Promise.all([
    componentsService.shapingOverview(),
    canEditComponents(user),
    crumbThietLap(user),
  ])
  const rows = [...all].sort(
    (a, b) =>
      (a.lsx.ship_date ?? '9999').localeCompare(b.lsx.ship_date ?? '9999') ||
      a.lsx.code.localeCompare(b.lsx.code),
  )
  const lenhs = rows.map((r) => ({
    id: r.lsx.id,
    code: r.lsx.code,
    customer_name: r.lsx.customer_name,
    ship_date: r.lsx.ship_date,
  }))
  const picked = rows.find((r) => r.lsx.id === q.lsx) ?? null
  if (!picked)
    return (
      <LoTrinhSpScreen
        lenhs={[]}
        lenh={null}
        autoNap={null}
        hoSo={{}}
        ap={null}
        crumb={crumb}
      />
    )

  let autoNap: { added: number; missing: string[] } | null = null
  if (canEdit && isUnshaped(picked) && picked.lines_missing_bom < picked.line_count) {
    try {
      const res = await componentsService.autoShapeFromBom(picked.lsx.id)
      if (res.status === 'added') autoNap = { added: res.added, missing: res.missing }
    } catch (e) {
      console.error('[lo-trinh] tự nạp bảng chi tiết lỗi', picked.lsx.id, e)
    }
  }
  const [lenh, dongLenh, khai] = await Promise.all([
    loadDinhHinhProps(user, picked.lsx.id),
    lsxLinesRepo.listLines(picked.lsx.id),
    hoSoKhai(),
  ])
  // mã → công đoạn hồ sơ SP KHAI (◐ + "Áp theo hồ sơ SP"), cùng nguồn lưới gộp.
  const hoSo: Record<string, string[]> = {}
  for (const l of dongLenh) {
    if (!l.product_id || hoSo[l.product_code]) continue
    hoSo[l.product_code] = (lenh?.stageCfg ?? [])
      .map((s) => s.code)
      .filter((c) => khai.has(`${l.product_id}|${c}`))
  }
  return (
    <LoTrinhSpScreen
      lenhs={lenhs}
      lenh={lenh}
      autoNap={autoNap}
      hoSo={hoSo}
      ap={q.ap ?? null}
      crumb={crumb}
    />
  )
}
