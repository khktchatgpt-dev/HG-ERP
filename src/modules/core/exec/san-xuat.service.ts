import { db } from '@/server/db'
import { docHet } from '@/server/doc-het'
import { assertAction } from '@/modules/core/rbac/rbac.service'
import { canEnterWorkspace } from '@/workspaces/access'
import type { User } from '@/modules/core/users/users.repo'
import { giaCongRepo } from '@/modules/dept/production/gia-cong.repo'
import { productionRepo } from '@/modules/dept/production/production.repo'
import { soCongDoanTongService } from '@/modules/dept/production/so-cong-doan-tong.service'
import {
  chiaCot,
  demDonTre,
  dungDong,
  type GdsxDong,
  type GdsxDonMua,
  type GdsxOGiaCong,
} from '@/lib/gd-san-xuat'
import { soTheoPhuongAn } from '@/lib/gia-cong-so'

/**
 * THEO DÕI SẢN XUẤT của Giám đốc (`/exec/production`) — tầng nạp dữ liệu.
 *
 * Phần trăm công đoạn đi qua `soCongDoanTongService` (cùng `khoiLuongOf` với Sổ công
 * đoạn và Hồ sơ lệnh), kèm số ĐẠT của phiếu gia công: hàng đội khoán làm xong cũng là
 * hàng đã làm. Mọi kết luận (quá hạn, vướng gì, ai gỡ) nằm ở `lib/gd-san-xuat`.
 */
export type GdSanXuatBoard = {
  today: string
  dong: GdsxDong[]
  /** Công đoạn thành cột, theo thứ tự danh mục. */
  cot: { code: string; label: string }[]
  /** Nhãn công đoạn các lệnh có đi qua mà chưa ai ghi số. */
  chua_co_so: string[]
  /** Có phiếu gia công thì mới bày cột "Ở gia công" — chưa ghi khác với bằng 0. */
  co_gia_cong: boolean
  ghi_gan_nhat: string | null
  /** Lệnh đang chờ Giám đốc duyệt. */
  cho_duyet: number
  /** Được mở Sổ công đoạn của Thống kê. */
  mo_so_cong_doan: boolean
}

/** Đơn mua chưa đóng kèm MỌI lệnh nó mua cho (lệnh chính + đơn gộp). */
async function donMuaDangCho(): Promise<GdsxDonMua[]> {
  type Raw = {
    id: string
    status: string
    expected_at: string | null
    production_order_id: string | null
    extra: { production_order_id: string }[] | null
  }
  const rows = await docHet<Raw>((from, to) =>
    db()
      .from('supply_purchase_orders')
      .select(
        'id, status, expected_at, production_order_id, extra:supply_po_extra_lsx(production_order_id)',
      )
      .in('status', ['ordered', 'confirmed', 'in_transit', 'partial'])
      .order('id')
      .range(from, to),
  )
  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    expected_at: r.expected_at,
    lsx_ids: [
      ...(r.production_order_id ? [r.production_order_id] : []),
      ...(r.extra ?? []).map((x) => x.production_order_id),
    ],
  }))
}

/** Hàng đang ở điểm gia công theo lệnh — cùng phép tính với Sổ gia công. */
async function oGiaCong(): Promise<{ co: boolean; theo: Map<string, GdsxOGiaCong> }> {
  const plans = await giaCongRepo.listOpenPlans()
  const lines = await giaCongRepo.linesForPlans(plans.map((p) => p.id))
  const so = soTheoPhuongAn(lines)
  const theo = new Map<string, GdsxOGiaCong>()
  for (const p of plans) {
    const o = so.get(p.id)?.o_diem ?? 0
    if (o <= 0) continue
    const cur = theo.get(p.production_order_id) ?? { cum: 0, bo: 0 }
    if (p.cluster_name) cur.cum += o
    else cur.bo += o
    theo.set(p.production_order_id, cur)
  }
  return { co: lines.length > 0, theo }
}

export const gdSanXuatService = {
  async board(user: User): Promise<GdSanXuatBoard> {
    await assertAction(user, 'exec.tower.view')
    const [so, pos, gc, cho, moSo] = await Promise.all([
      soCongDoanTongService.load({ giaCong: true }),
      donMuaDangCho(),
      oGiaCong(),
      productionRepo.listByStatus(['pending_approval']),
      canEnterWorkspace(user, 'production'),
    ])
    const tre = demDonTre(pos, so.today)
    const dong = dungDong(
      so.lenh.map((l) => ({
        id: l.id,
        code: l.code,
        khach: l.customer,
        status: l.status,
        han: l.han,
        so_dong: l.n_dong,
        co_bang: l.n_dong - l.unshaped,
        cd: l.ty_le,
        ghi_cuoi: l.ghi_cuoi,
        don_tre: tre.get(l.id) ?? 0,
        o_gia_cong: gc.theo.get(l.id) ?? { cum: 0, bo: 0 },
      })),
      so.today,
    )
    const { cot, chua_co_so } = chiaCot(dong, so.thu_tu)
    const nhan = (c: string) => so.nhan[c] ?? c
    return {
      today: so.today,
      dong,
      cot: cot.map((code) => ({ code, label: nhan(code) })),
      chua_co_so: chua_co_so.map(nhan),
      co_gia_cong: gc.co,
      ghi_gan_nhat: so.ghi_gan_nhat,
      cho_duyet: cho.length,
      mo_so_cong_doan: moSo,
    }
  },
}
