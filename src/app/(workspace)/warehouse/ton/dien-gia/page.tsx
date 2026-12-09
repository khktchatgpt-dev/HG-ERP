import { authService } from '@/modules/core/auth/auth.service'
import {
  gan,
  giaTriTonService,
  locRo,
} from '@/modules/dept/warehouse/gia-tri-ton.service'
import { tatCaCoTon } from '@/modules/dept/warehouse/ton-co-ton'
import { DienGiaScreen, type MaThieuGia } from './DienGiaScreen'

export const metadata = { title: 'Kho · Điền giá nhiều mã' }
export const dynamic = 'force-dynamic'

/**
 * ĐIỀN GIÁ NHIỀU MÃ — `/warehouse/ton/dien-gia` (giá trị tồn B2, bản vẽ SWXCvdRe…
 * mục 3). Danh sách = đúng rổ "Chưa có giá" của Tồn kho (cùng `locRo`), nên số mã
 * ở đây bằng số trên nút lọc. Chỉ trưởng kho / Kế toán trưởng lưu được — người
 * khác vẫn xem, nút Lưu nói vì sao khoá.
 */
export default async function DienGiaPage() {
  const user = await authService.requirePageUser()
  const [bg, rows, coTheSua] = await Promise.all([
    giaTriTonService.bangGia(user),
    tatCaCoTon({}),
    giaTriTonService.coTheSuaGia(user),
  ])
  const ds: MaThieuGia[] = locRo(
    rows.map((r) => gan(r, bg.gia.get(r.material_id))),
    'chua_gia',
  ).map((r) => ({
    material_id: r.material_id,
    code: r.code,
    name: r.name,
    unit: r.unit,
    group_name: r.group_name,
    qty_ok: r.qty_ok,
  }))
  return <DienGiaScreen rows={ds} coTheSua={coTheSua} />
}
