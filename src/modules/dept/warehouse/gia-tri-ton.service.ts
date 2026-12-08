import type { User } from '@/modules/core/users/users.repo'
import { BadRequest, Conflict, Forbidden, NotFound } from '@/server/http'
import { canAction } from '@/modules/core/rbac/rbac.service'
import {
  dongMacDinh,
  viSaoKhongSua,
  type DongNhapGia,
  type MaLyDoGia,
} from '@/lib/kho-sua-gia'
import { giaRepo, type NhatKyGia } from './gia.repo'
import { laTruongKho } from './stocktakes.service'
import { todayVn } from '@/lib/date-vn'
import {
  chuaCoGia,
  giaTheoMa,
  giaTriDong,
  tongGiaTri,
  type GiaMa,
  type NguonGia,
  type TongGiaTri,
} from '@/lib/kho-gia-tri-ton'
import { canViewWarehouse } from './warehouse.service'
import { nxtRepo } from './nxt.repo'
import type { StockRow } from './stock.repo'

/**
 * GIÁ TRỊ TỒN KHO (bản vẽ SWXCvdRe… · B1, duyệt 02/12/2026) — chỉ đọc.
 *
 * Đơn giá = bình quân của Báo cáo tháng cho tháng đang chạy (`lib/kho-gia-tri-ton`).
 * Q2: ai vào được khu Kho đều thấy giá (như Báo cáo tháng).
 */

/** Rổ của màn Tồn kho (đồng bộ `ton/ro-ton.ts`). */
export type RoGia =
  'has' | 'chung' | 'chua_gia' | 'low' | 'out' | 'qc' | 'blocked' | 'short' | 'all'

export type DongGia = StockRow & {
  don_gia: number | null
  gia_tri: number | null
  nguon: NguonGia | null
}

export const gan = (r: StockRow, g: GiaMa | undefined): DongGia => {
  const don_gia = g?.don_gia ?? null
  return {
    ...r,
    don_gia,
    gia_tri: giaTriDong(r.qty_ok, don_gia),
    nguon: g?.nguon ?? null,
  }
}

/**
 * Tập ĐỦ của một rổ trong số mã có tồn — để cộng giá trị và xuất Excel. Rổ
 * `out` (hết dùng được) không có giá trị nên rỗng; `short`/`chung` lọc trong
 * bộ nhớ ở `listStockPage` nên chỗ gọi đưa `tapIds` vào.
 */
export function locRo(
  coTon: readonly DongGia[],
  ro: RoGia,
  tapIds?: readonly string[],
): DongGia[] {
  if (ro === 'short' || ro === 'chung') {
    const s = new Set(tapIds ?? [])
    return coTon.filter((r) => s.has(r.material_id))
  }
  switch (ro) {
    case 'has':
    case 'all':
      return [...coTon]
    case 'chua_gia':
      return coTon.filter(chuaCoGia)
    case 'low':
      return coTon.filter((r) => r.is_low)
    case 'qc':
      return coTon.filter((r) => r.qty_qc > 0)
    case 'blocked':
      return coTon.filter((r) => r.qty_blocked > 0)
    case 'out':
      return []
  }
}

export const giaTriTonService = {
  /** Bảng giá mọi mã từng có dòng sổ (một lượt đọc sổ, ~2.600 dòng đo 02/12/2026). */
  async bangGia(user: User): Promise<{ homNay: string; gia: Map<string, GiaMa> }> {
    if (!(await canViewWarehouse(user))) throw Forbidden('Chỉ phòng Kho truy cập được')
    const homNay = todayVn()
    const dong = await nxtRepo.dongSoDen(homNay)
    return { homNay, gia: giaTheoMa(dong, homNay) }
  },

  tong: (rows: readonly DongGia[]): TongGiaTri => tongGiaTri(rows),

  /** Q3: trưởng kho (anh Hào) hoặc Kế toán trưởng (quyền chốt kỳ); admin luôn được. */
  async coTheSuaGia(user: User): Promise<boolean> {
    if (user.role === 'admin') return true
    const [truong, ktt] = await Promise.all([
      laTruongKho(user),
      canAction(user, 'warehouse.period.close'),
    ])
    return truong || ktt
  },

  /** Khung mã: các dòng nhập + sửa được không (kèm lý do) + nhật ký sửa giá. */
  async chiTietGia(user: User, materialId: string): Promise<ChiTietGia> {
    if (!(await canViewWarehouse(user))) throw Forbidden('Chỉ phòng Kho truy cập được')
    const [dong, nhatKy, coTheSua, daChot] = await Promise.all([
      giaRepo.dongNhapCuaMa(materialId),
      giaRepo.nhatKy(materialId),
      giaTriTonService.coTheSuaGia(user),
      nxtRepo.kyDaChot(),
    ])
    const chotDen = daChot.at(-1)?.den ?? null
    const md = dongMacDinh(dong, chotDen)
    return {
      dong: dong.map((d) => ({ ...d, vi_sao: viSaoKhongSua(d, chotDen) })),
      mac_dinh: md?.id ?? null,
      nhat_ky: nhatKy,
      co_the_sua: coTheSua,
    }
  },

  /** Đổi giá MỘT dòng nhập. gia_cu = giá người sửa đã thấy (null = đang thiếu). */
  async suaGia(
    user: User,
    p: {
      movement_id: string
      gia_cu: number | null
      gia_moi: number
      ly_do: MaLyDoGia
      ghi_chu?: string | null
    },
  ): Promise<{ ok: true }> {
    if (!(await giaTriTonService.coTheSuaGia(user))) {
      throw Forbidden('Trưởng kho hoặc Kế toán trưởng sửa giá.')
    }
    const [d, daChot] = await Promise.all([
      giaRepo.motDong(p.movement_id),
      nxtRepo.kyDaChot(),
    ])
    if (!d) throw NotFound('Không tìm thấy dòng nhập này.')
    const vs = viSaoKhongSua(d, daChot.at(-1)?.den ?? null)
    if (vs) throw BadRequest(vs)
    const ok = await giaRepo.datGia({
      movement_id: p.movement_id,
      gia_cu: p.gia_cu,
      gia_moi: p.gia_moi,
      ly_do: p.ly_do,
      ghi_chu: p.ghi_chu ?? null,
      user_id: user.id,
    })
    if (!ok)
      throw Conflict('Giá dòng này vừa được người khác đổi — tải lại để xem giá mới.')
    return { ok: true }
  },

  /**
   * ĐIỀN GIÁ NHIỀU MÃ (rổ "Chưa có giá"): mỗi mã đặt giá cho MỌI dòng nhập do Kho
   * ghi còn thiếu giá (không theo đơn, không đảo, không nằm trong tháng đã chốt).
   */
  async dienGiaNhieu(
    user: User,
    items: { material_id: string; gia: number }[],
  ): Promise<{ ma: number; dong: number; bo_qua: string[] }> {
    if (!(await giaTriTonService.coTheSuaGia(user))) {
      throw Forbidden('Trưởng kho hoặc Kế toán trưởng điền giá.')
    }
    const [ds, daChot] = await Promise.all([
      giaRepo.dongThieuGia(items.map((i) => i.material_id)),
      nxtRepo.kyDaChot(),
    ])
    const chotDen = daChot.at(-1)?.den ?? null
    const giaTheoMa = new Map(items.map((i) => [i.material_id, i.gia]))
    const daDien = new Set<string>()
    let dong = 0
    for (const d of ds) {
      const gia = giaTheoMa.get(d.material_id)
      if (!gia || d.qty <= 0 || viSaoKhongSua(d, chotDen)) continue
      const ok = await giaRepo.datGia({
        movement_id: d.id,
        gia_cu: null,
        gia_moi: gia,
        ly_do: 'bo_sung',
        ghi_chu: 'Điền giá nhiều mã',
        user_id: user.id,
      })
      if (ok) {
        dong++
        daDien.add(d.material_id)
      }
    }
    // Mã không còn dòng nào để điền (đã có người điền, hay chỉ có dòng tháng đã chốt).
    const bo_qua = items
      .filter((i) => !daDien.has(i.material_id))
      .map((i) => i.material_id)
    return { ma: daDien.size, dong, bo_qua }
  },
}

export type ChiTietGia = {
  dong: (DongNhapGia & { vi_sao: string | null })[]
  /** Dòng chọn sẵn khi mở ô sửa (dòng sửa được mới nhất, ưu tiên dòng thiếu giá). */
  mac_dinh: string | null
  nhat_ky: NhatKyGia[]
  co_the_sua: boolean
}
