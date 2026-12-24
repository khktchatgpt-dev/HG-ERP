import { componentsService } from '@/modules/dept/production/components.service'
import { cumChuaKhai, cumDeTrong, khoaSpCum } from '@/lib/cum-khai'
import { entriesService } from '@/modules/dept/production/entries.service'
import { canEditComponents, canSeedProfile } from '@/modules/dept/production/perms'
import { productionRepo } from '@/modules/dept/production/production.repo'
import { lsxLinesRepo } from '@/modules/dept/production/lsx-lines.repo'
import { catalogsService } from '@/modules/core/catalogs/catalogs.service'
import {
  partGroupsRepo,
  productProfileRepo,
  productsRepo,
} from '@/modules/dept/technical/technical.repo'
import { resolveStageConfigs } from '@/lib/stage-config'
import { coDinhMucSanXuat } from '@/lib/dinh-muc-san-xuat'
import { lineUnit } from '@/lib/finish-stages'
import { tenSpPhanBiet } from '@/lib/ten-sp-phan-biet'
import type { User } from '@/modules/core/users/users.repo'
import type { DinhHinhProps } from './dinh-hinh.shared'

/**
 * Tải trọn dữ liệu một lệnh cho hook `useDinhHinh` — dùng chung cho màn Bảng
 * chi tiết (`/thongke/lsx/[id]/dinh-hinh`) và màn gộp Lộ trình công đoạn
 * (`/thiet-lap/lo-trinh?lsx=`, 04/11/2026). Tải song song mọi thứ không phụ
 * thuộc nhau. Trả `null` khi lệnh không tồn tại; lệnh không có dòng SP thì
 * `orderLines` rỗng — màn tự nói.
 */
export async function loadDinhHinhProps(
  user: User,
  lsxId: string,
): Promise<DinhHinhProps | null> {
  const lsx = await productionRepo.findById(lsxId)
  if (!lsx) return null

  const [data, groups, rawLines, canEdit, catalog, partGroups, pbs, seedOk] =
    await Promise.all([
      componentsService.list(user, lsxId),
      lsxLinesRepo.listGroups(lsxId),
      lsxLinesRepo.listLines(lsxId),
      canEditComponents(user),
      catalogsService.list(user, 'production_stage'),
      partGroupsRepo.list(),
      entriesService.docsOfLsx(user, lsxId),
      canSeedProfile(user),
    ])
  // SP đã có định mức ở hồ sơ chưa — quyết định ô "Khởi tạo hồ sơ SP" và câu
  // "chờ Kỹ thuật". Đọc "có định mức SẢN XUẤT" (`coDinhMucSanXuat`, 24/12/2026 — vật
  // tư mua do Cung ứng ghi không tính) HOẶC bom_status 'done' (04/11/2026: chỉ đọc
  // bom_status thì SP có 55 dòng vẫn bị gọi là chờ Kỹ thuật).
  const productIds = [
    ...new Set(rawLines.map((l) => l.product_id).filter((x): x is string => !!x)),
  ]
  const [products, nhomDm, hoSoCum] = await Promise.all([
    productsRepo.listPickByIds(productIds),
    productProfileRepo.nhomDinhMucByProducts(productIds),
    productProfileRepo.clustersByProducts(productIds),
  ])
  // Cụm Kỹ thuật ĐÃ khai SL cụm / SP — còn lại ô CT/SP của dòng cụm để trống,
  // ghi "chưa có" (13/11/2026: chưa có định mức thì nói chưa có, không bày 1).
  // Cụm chỉ có trên lệnh lấy số trên lệnh (16/11/2026, lib/cum-khai).
  const chuaKhai = cumChuaKhai(hoSoCum)
  const productOfLine = new Map(rawLines.map((l) => [l.id, l.product_id]))
  const bomDone = new Set(
    products
      .filter(
        (p) =>
          p.bom_status === 'done' ||
          coDinhMucSanXuat({ nhom: nhomDm.get(p.id) ?? [], bomStatus: p.bom_status }),
      )
      .map((p) => p.id),
  )
  const groupTitle = new Map(groups.map((g) => [g.id, g.title ?? '']))
  const pickById = new Map(products.map((p) => [p.id, p]))
  const tenOf = tenSpPhanBiet(
    rawLines.map((l) => {
      const p = l.product_id ? pickById.get(l.product_id) : undefined
      return {
        id: l.id,
        product_code: l.product_code,
        name: l.name_vi ?? l.product_code,
        customer_item_code: p?.customer_item_code,
        paint: p?.tech_spec?.paint,
      }
    }),
  )

  return {
    lsx: {
      id: lsx.id,
      code: lsx.code,
      customer_name: lsx.customer_name,
      status: lsx.status,
    },
    orderLines: rawLines.map((l) => ({
      id: l.id,
      product_id: l.product_id ?? null,
      product_code: l.product_code,
      product_name: tenOf.get(l.id) ?? l.name_vi ?? l.product_code,
      qty: l.qty,
      unit: lineUnit(l.unit),
      group_title: groupTitle.get(l.group_id) ?? '',
      has_profile: !!l.product_id && bomDone.has(l.product_id),
    })),
    initialRows: data.lines.map((r) => ({
      id: r.id,
      production_order_line_id: r.production_order_line_id,
      kind: r.kind,
      cluster: r.cluster,
      name: r.name,
      group_code: r.group_code,
      material_id: r.material_id,
      material_type: r.material_type,
      spec_thickness_mm: r.spec_thickness_mm,
      spec_width_mm: r.spec_width_mm,
      spec_length_mm: r.spec_length_mm,
      wall_thickness_mm: r.wall_thickness_mm,
      unit: r.unit,
      qty_per_unit: r.qty_per_unit,
      dm_kg: r.dm_kg,
      pcs_per_bar: r.pcs_per_bar,
      qty_per_assembly: r.qty_per_assembly,
      first_stage: r.first_stage,
      final_stage: r.final_stage,
      stages: r.stages ?? null,
      note: r.note,
      // Lệnh đã mang số khác 1 thì bày + giữ số đó (lib/cum-khai.cumDeTrong, 07/12/2026).
      cum_chua_khai:
        r.kind === 'assembly' &&
        !!r.cluster &&
        cumDeTrong(
          r.qty_per_unit,
          chuaKhai.has(
            khoaSpCum(productOfLine.get(r.production_order_line_id) ?? '', r.cluster),
          ),
        ),
    })),
    groups: partGroups.map((g) => ({ code: g.code, label: g.label })),
    stageCfg: resolveStageConfigs(catalog.filter((s) => s.is_active)),
    lockedByEntries: data.locked_by_entries,
    usedIds: data.used_ids,
    usedStages: data.used_stages,
    usedCounts: data.used_counts,
    pbsCount: pbs.length,
    pbsNos: pbs.map((x) => x.doc_no),
    pgtNos: data.locked_pgt,
    lsxClosed: data.lsx_status === 'completed' || data.lsx_status === 'cancelled',
    canEdit,
    canSeedProfile: seedOk,
  }
}
