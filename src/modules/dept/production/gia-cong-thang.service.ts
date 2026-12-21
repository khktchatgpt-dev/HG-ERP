import { giaCongRepo, type KhoanSo } from './gia-cong.repo'
import { componentsRepo } from './components.repo'
import { lsxLinesRepo } from './lsx-lines.repo'
import { productionRepo } from './production.repo'
import { isProductionStaff } from './perms'
import {
  chuThang,
  khoangThang,
  kgDinhMuc,
  soThang,
  type CompKg,
  type KhoanThang,
} from '@/lib/gia-cong-thang'
import { todayVn } from '@/lib/date-vn'
import type { User } from '@/modules/core/users/users.repo'
import { Forbidden } from '@/server/http'

/**
 * Báo cáo gia công THÁNG (B4) — gom phiếu + phương án + kg định mức thành MỘT payload,
 * file Excel (`gia-cong-excel.ts`) và câu đếm của hộp xuất đều đọc payload này.
 * Số tháng từ `lib/gia-cong-thang` (cùng `soTheoPhuongAn` của Sổ gia công).
 */

export type DongBaoCao = KhoanThang & {
  diem_id: string
  diem: string
  lsx_code: string
  product_code: string
  product_name: string
  /** null = cả SP. */
  cluster_name: string | null
  /** "cụm" khi là cụm, còn lại đơn vị SP — B4-4: chỉ cộng dọc khi cùng đơn vị. */
  don_vi: string
  khoang: string
  kg: number | null
}

export type BaoCaoThang = {
  thang: string
  /** "11/2026". */
  chu_thang: string
  today: string
  rows: DongBaoCao[]
  /** Tháng gần nhất ≤ tháng chọn có phiếu — để hộp xuất gợi ý khi tháng chọn trống. */
  thang_co_phieu: string | null
}

export async function baoCaoThang(
  user: User,
  thang: string,
  diemId?: string | null,
): Promise<BaoCaoThang> {
  if (!(user.role === 'admin' || (await isProductionStaff(user))))
    throw Forbidden('Chỉ nhân sự sản xuất xem được sổ gia công')
  const { den } = khoangThang(thang)
  const [lines, stages] = await Promise.all([
    giaCongRepo.linesForPlans('all'),
    productionRepo.listStages(),
  ])
  const ids = [...new Set(lines.flatMap((l) => [l.plan_id, l.to_plan_id ?? l.plan_id]))]
  const plans = new Map<string, KhoanSo>(
    (await giaCongRepo.plansByIds(ids)).map((p) => [p.id, p]),
  )
  const ten = (id: string) => plans.get(id)?.supplier_name ?? '?'
  let khoan = soThang(lines, thang, ten)
  if (diemId) khoan = khoan.filter((k) => plans.get(k.plan_id)?.supplier_id === diemId)

  const lsxIds = [
    ...new Set(
      khoan.map((k) => plans.get(k.plan_id)?.production_order_id).filter(Boolean),
    ),
  ] as string[]
  const [dongLenh, comps] = await Promise.all([
    lsxLinesRepo.listLinesBulk(lsxIds),
    componentsRepo.listByLsxBulk(lsxIds),
  ])
  const nhanCd = new Map(stages.map((s) => [s.code, s.label]))
  const compCuaDong = new Map<string, CompKg[]>()
  for (const c of comps) {
    const a = compCuaDong.get(c.production_order_line_id) ?? []
    a.push({
      kind: c.kind,
      name: c.name,
      cluster: c.cluster,
      dm_kg: c.dm_kg == null ? null : Number(c.dm_kg),
      qty_per_unit: Number(c.qty_per_unit) || 0,
      qty_per_assembly: c.qty_per_assembly == null ? null : Number(c.qty_per_assembly),
    })
    compCuaDong.set(c.production_order_line_id, a)
  }

  const rows: DongBaoCao[] = []
  for (const k of khoan) {
    const p = plans.get(k.plan_id)
    if (!p) continue
    const cungMa = dongLenh.filter(
      (l) =>
        l.production_order_id === p.production_order_id &&
        l.product_code === p.product_code,
    )
    // Mọi đợt cùng mã chung một định hình — lấy đợt đầu có chi tiết.
    const cs = cungMa.map((l) => compCuaDong.get(l.id) ?? []).find((x) => x.length) ?? []
    const tu = nhanCd.get(p.stage_from) ?? p.stage_from
    const toi = nhanCd.get(p.stage_to) ?? p.stage_to
    rows.push({
      ...k,
      diem_id: p.supplier_id,
      diem: p.supplier_name,
      lsx_code: p.lsx_code,
      product_code: p.product_code,
      product_name: cungMa[0]?.name_vi ?? p.product_code,
      cluster_name: p.cluster_name,
      don_vi: p.cluster_name ? 'cụm' : cungMa[0]?.unit || 'bộ',
      khoang: tu === toi ? tu : `${tu} → ${toi}`,
      kg: kgDinhMuc(cs, p.cluster_name),
    })
  }
  rows.sort(
    (a, b) =>
      a.diem.localeCompare(b.diem, 'vi') ||
      a.lsx_code.localeCompare(b.lsx_code) ||
      a.product_code.localeCompare(b.product_code) ||
      (a.cluster_name ?? '').localeCompare(b.cluster_name ?? '', 'vi'),
  )
  const truocHet = lines.filter((l) => l.entry_date <= den).map((l) => l.entry_date)
  const cuoi = truocHet.length ? truocHet.reduce((a, b) => (b > a ? b : a)) : null
  return {
    thang,
    chu_thang: chuThang(thang),
    today: todayVn(),
    rows,
    thang_co_phieu: cuoi ? cuoi.slice(0, 7) : null,
  }
}
