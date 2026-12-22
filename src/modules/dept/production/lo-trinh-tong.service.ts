import { catalogsService } from '@/modules/core/catalogs/catalogs.service'
import { resolveStageConfigs, type StageConfig } from '@/lib/stage-config'
import { spDiQuaTheoCongDoan } from '@/lib/sp-di-qua'
import { hangCuaLenh, type HangTong } from '@/lib/lo-trinh-tong'
import { componentsRepo } from './components.repo'
import { lsxLinesRepo } from './lsx-lines.repo'
import { productionRepo } from './production.repo'
import { stageConfigRepo } from './stage-config.repo'
import type { User } from '@/modules/core/users/users.repo'

export type LenhTong = {
  id: string
  code: string
  customer_name: string
  ship_date: string | null
  hangs: HangTong[]
}

export type LoTrinhTong = { cfg: StageConfig[]; lenhs: LenhTong[] }

/** Tập `product_id|công đoạn` hồ sơ SP KHAI — cùng nguồn mục "Sản phẩm đi qua". */
export async function hoSoKhai(): Promise<Set<string>> {
  const r = await stageConfigRepo.clusterRoutes()
  const by = spDiQuaTheoCongDoan(r.cums, new Map(r.sp.map((p) => [p.id, p])))
  return new Set(
    Object.entries(by).flatMap(([s, ps]) => ps.map((p) => `${p.product_id}|${s}`)),
  )
}

/**
 * LỘ TRÌNH GỘP MỌI LỆNH ĐANG CHẠY (B4 bản vẽ EQefhMcfPqMFK5B7L6AdUe, Q4) — một lượt
 * đọc cho cả 19 lệnh (~470 dòng SP, ~4.500 dòng bảng chi tiết 12/2026). Chỉ đọc; sửa
 * ô vẫn ở lưới MỘT lệnh, qua đường Lưu định hình sẵn có.
 */
export const loTrinhTongService = {
  async get(user: User): Promise<LoTrinhTong> {
    const active = await productionRepo.listActive()
    const ids = active.map((l) => l.id)
    const [lines, comps, catalog, hoSo] = await Promise.all([
      lsxLinesRepo.listLinesBulk(ids),
      componentsRepo.listByLsxBulk(ids),
      catalogsService.list(user, 'production_stage'),
      hoSoKhai(),
    ])
    const cfg = resolveStageConfigs(catalog.filter((s) => s.is_active))
    const lenhs = active
      .map((o) => ({
        id: o.id,
        code: o.code,
        customer_name: o.customer_name,
        ship_date: o.ship_date,
        hangs: hangCuaLenh(
          lines
            .filter((l) => l.production_order_id === o.id)
            .map((l) => ({
              id: l.id,
              product_id: l.product_id,
              product_code: l.product_code,
              product_name: l.name_vi ?? l.product_code,
              qty: l.qty,
              unit: l.unit,
            })),
          comps
            .filter((c) => c.production_order_id === o.id)
            .map((c) => ({
              key: c.id,
              id: c.id,
              production_order_line_id: c.production_order_line_id,
              kind: c.kind,
              cluster: c.cluster ?? '',
              group_code: c.group_code,
              stages: c.stages,
              first_stage: c.first_stage,
              final_stage: c.final_stage,
            })),
          cfg,
          hoSo,
        ),
      }))
      .sort(
        (a, b) =>
          (a.ship_date ?? '9999').localeCompare(b.ship_date ?? '9999') ||
          a.code.localeCompare(b.code),
      )
    return { cfg, lenhs }
  },
}
