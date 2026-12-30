import { authService } from '@/modules/core/auth/auth.service'
import { hangVeRepo } from '@/modules/dept/warehouse/hang-ve.repo'
import { loadWatchPos, todayIso } from '@/modules/dept/supply/watch-pos'
import { isIncoming } from '@/lib/supply-watch'
import type { MonCho } from '@/lib/kho-mon-cho'
import { MatHangScreen } from './MatHangScreen'

export const metadata = { title: 'Kho · Nhận hàng theo mặt hàng' }
export const dynamic = 'force-dynamic'

/**
 * KHO › NHẬN HÀNG › THEO MẶT HÀNG (30/12/2026). Câu màn trả lời: "món vừa tới này
 * thuộc đơn nào?". Cùng tập đơn với cách xem theo đơn (đang về + đã duyệt), cùng
 * số "còn chờ" (`lineOpenByPoIds`). Chỉ dòng vật tư còn chờ; dòng theo mã SP (gỗ…)
 * không vào sổ kho nên không có ở đây.
 */
export default async function Page() {
  const user = await authService.requirePageUser()
  const { rows, truncatedAt } = await loadWatchPos(user)
  const dons = new Map(
    rows.filter((p) => isIncoming(p) || p.status === 'approved').map((p) => [p.id, p]),
  )
  const ids = [...dons.keys()]
  const [dong, con] = await Promise.all([
    hangVeRepo.dongVatTu(ids),
    hangVeRepo.lineOpenByPoIds(ids),
  ])
  const mons: MonCho[] = dong.flatMap((d) => {
    const p = dons.get(d.po_id)
    const cho = con.get(d.id) ?? 0
    if (!p || cho <= 0) return []
    return {
      id: d.id,
      po_id: d.po_id,
      po_code: p.code,
      ncc: p.supplier_name,
      lsx_code: p.lsx_code,
      material_id: d.material_id,
      ma: d.mat.code,
      ten: d.mat.name,
      dvt: d.mat.unit ?? '',
      quy_cach: d.spec || d.dimension_text || null,
      ghi_chu: d.note || null,
      con: cho,
      hen: p.expected_at ? p.expected_at.slice(0, 10) : null,
      cho_xac_nhan: p.status === 'approved',
    }
  })
  return <MatHangScreen mons={mons} today={todayIso()} truncatedAt={truncatedAt} />
}
