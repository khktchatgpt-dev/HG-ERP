import '@/events/register' // handler báo lệch kết cấu (bus không tự nạp handler)
import { emit } from '@/events/bus'
import { componentsRepo, type ComponentInput, type ComponentRow } from './components.repo'
import { lamNgoaiService } from './lam-ngoai.service'
import { entriesRepo } from './entries.repo'
import { transfersRepo } from './transfers.repo'
import { jobsRepo } from './jobs.repo'
import { productionRepo } from './production.repo'
import { lsxLinesRepo } from './lsx-lines.repo'
import { productProfileRepo, productsRepo } from '@/modules/dept/technical/technical.repo'
import { productsService } from '@/modules/dept/technical/technical.service'
import { canEditComponents } from './perms'
import { assertAction } from '@/modules/core/rbac/rbac.service'
import {
  aggregateMaterialNeeds,
  calcComponent,
  type MaterialNeed,
} from '@/lib/component-needs'
import { componentRoute, routeForGroup } from '@/lib/stage-route'
import { datCuoiChoChiTietMoi } from '@/lib/chi-tiet-trong-cum'
import { ghepBangChiTiet } from '@/lib/ghep-bang-chi-tiet'
import { vuongCumMacNhien } from '@/lib/tao-cum'
import { DEFAULT_ASSEMBLY_NAME } from '@/lib/default-assembly'
import { khoaCum } from '@/lib/khoa-cum'
import { cumBoTrenLenh } from '@/lib/cum-ho-so-di-theo'
import { isUnshaped, needsRoute, type ShapingRow } from '@/lib/shaping-status'
import { coDinhMucSanXuat } from '@/lib/dinh-muc-san-xuat'
import { countingOf, resolveStageConfigs, splitClusterRoute } from '@/lib/stage-config'
import type { MaterialAllocation } from '@/lib/po-allocation'
import type { User } from '@/modules/core/users/users.repo'
import { BadRequest, NotFound } from '@/server/http'

/**
 * BẢNG ĐỊNH HÌNH chi tiết theo LSX (vai THỐNG KÊ xưởng — user chốt 07/2026):
 * nháp từ BOM Kỹ thuật trong hệ → thống kê sửa → chốt SNAPSHOT per lệnh
 * (sửa BOM sau không đổi lệnh đang chạy). Đại lượng dẫn xuất tính ở service
 * (src/lib/component-needs.ts).
 */

// Guard nằm ở perms.ts (dùng chéo với access.ts không vòng import).
export { canEditComponents }

export type ComponentOrderLine = {
  /** id DÒNG LỆNH (production_order_lines) — 0114. */
  id: string
  product_id: string | null
  product_code: string
  product_name: string
  qty: number
}

async function lsxWithLines(lsxId: string) {
  const lsx = await productionRepo.findById(lsxId)
  if (!lsx) throw NotFound('LSX không tồn tại')
  const orderLines = await lsxLinesRepo.listLines(lsxId)
  const lines: ComponentOrderLine[] = orderLines.map((l) => ({
    id: l.id,
    product_id: l.product_id,
    product_code: l.product_code,
    product_name: l.name_vi ?? l.product_code,
    qty: l.qty,
  }))
  return { lsx, orderLines: lines }
}

// Kiểu + vị từ tình trạng lệnh (isUnshaped / needsRoute) nằm ở lib để màn client
// dùng được cùng luật với badge; re-export cho caller server cũ.
export { isUnshaped, needsRoute, type ShapingRow }

/**
 * Dựng bảng chi tiết của lệnh từ ĐỊNH MỨC Kỹ thuật — KHÔNG guard: nhịp duyệt
 * lệnh (`lsx.service.approve`), script nạp bù và `suggest('bom')` cùng gọi.
 * `missing` = mã SP của dòng lệnh không lấy được gì (chưa gắn SP hoặc hồ sơ
 * chưa có định mức) — màn Lộ trình nói "chờ Kỹ thuật" bằng danh sách này.
 */
async function bomRowsForLsx(
  lsxId: string,
): Promise<{ rows: ComponentInput[]; missing: string[] }> {
  const { orderLines } = await lsxWithLines(lsxId)
  // Công đoạn ghép theo cấu hình công đoạn (0287) — không còn hằng số; cấu
  // hình đầy đủ để TÁCH lộ trình khai của cụm theo bậc đếm (0288).
  const stagesCat = await productionRepo.listStages()
  const counting = countingOf(stagesCat)
  const stageCfg = resolveStageConfigs(stagesCat ?? [])
  // Cờ định mức của từng SP — `coDinhMucSanXuat` cần nó để nhận SP không có khung.
  const spIds = [
    ...new Set(orderLines.map((l) => l.product_id).filter((x): x is string => !!x)),
  ]
  const bomStatus = new Map(
    (await productsRepo.listPickByIds(spIds)).map((p) => [p.id, p.bom_status]),
  )

  // 0096: đọc ĐỊNH MỨC (technical_product_parts) — bảng duy nhất còn lại.
  // Giàu hơn BOM cũ: có sẵn tên chi tiết thật và quy cách phôi, nên điền
  // thẳng vào cột spec_* thay vì để thống kê gõ lại. KHÔNG có material_id
  // vì định mức không gắn danh mục kho — người nhập tự chọn vật tư nếu cần.
  const out: ComponentInput[] = []
  const missing: string[] = []
  for (const line of orderLines) {
    // Dòng lệnh chưa gắn SP (mã "Thông báo sau") thì không có định mức để lấy.
    if (!line.product_id) {
      missing.push(line.product_code)
      continue
    }
    const [parts, clusters] = await Promise.all([
      productProfileRepo.parts(line.product_id),
      productProfileRepo.clusters(line.product_id),
    ])
    // Chưa có định mức SẢN XUẤT thì coi như chưa có định mức (24/12/2026): hồ sơ chỉ
    // có vật tư mua do Cung ứng ghi mà nạp xuống thì bảng chỉ gồm hàng mua — và có bảng
    // rồi là không tự nạp lại, khung khai sau ở hồ sơ không còn xuống lệnh.
    if (
      !coDinhMucSanXuat({
        nhom: parts.map((p) => p.group_code),
        bomStatus: bomStatus.get(line.product_id),
      })
    ) {
      missing.push(line.product_code)
      continue
    }
    // 0097: CỤM là bản ghi thật (cột `Parts/ Bộ phận` của biểu mẫu BOM mới).
    // Trước đây chỗ này phải MƯỢN `set_item_label` — nhãn món trong bộ — làm
    // cụm, vì định mức chưa có cấp cụm nào khác để lấy.
    const clusterName = new Map(clusters.map((c) => [c.id, c.name]))
    const rows: ComponentInput[] = parts.map((p) => ({
      production_order_line_id: line.id,
      cluster: p.cluster_id ? (clusterName.get(p.cluster_id) ?? null) : null,
      name: p.part_name,
      // 0174: mang nhóm vật tư sang để sổ sản lượng lọc được hàng mua.
      group_code: p.group_code ?? null,
      material_id: null,
      material_type: p.material_kind ?? null,
      spec_thickness_mm: p.dim_a_mm ?? null,
      spec_width_mm: p.dim_b_mm ?? null,
      spec_length_mm: p.cut_length_mm ?? null,
      wall_thickness_mm: p.wall_thickness_mm ?? null,
      unit: p.unit ?? null,
      qty_per_unit: Number(p.qty),
      // kg/chi tiết lấy theo định mức (user chốt 23/08: BOM là nguồn) —
      // backflush kg chạy được ngay từ bản nháp; thống kê sửa được trên lưới.
      dm_kg: p.weight_kg ?? null,
      pcs_per_bar: null,
      // Lộ trình khai ở dòng định mức (0288) — chụp sang lệnh; null = suy.
      stages: p.stages && p.stages.length > 0 ? [...p.stages] : null,
      note: p.material_code ?? null,
    }))

    // CỤM CHUẨN của hồ sơ → dòng ASSEMBLY + chốt khoảng cho chi tiết trong
    // cụm (27/08 — bậc 1 thang đơn vị đếm tự kích hoạt khi BOM đã chuẩn):
    // cụm đếm từ công đoạn ghép (mặc định hàn), chi tiết dừng ngay trước
    // đó. Cụm không định vị được công đoạn ghép (nhóm không qua hàn và
    // không khai first_stage) thì để phẳng — cụm mặc nhiên lo phần còn lại.
    const asmRows: ComponentInput[] = []
    for (const c of clusters) {
      const memberIdx = parts
        .map((p, i) => (p.cluster_id === c.id ? i : -1))
        .filter((i) => i >= 0)
      if (memberIdx.length === 0) continue
      const group = memberIdx.map((i) => parts[i].group_code).find(Boolean) ?? null
      const qtyPer = c.qty_per_product != null ? Number(c.qty_per_product) : 1

      // LỘ TRÌNH KHAI THEO CỤM (0288, B2): Kỹ thuật đánh x từng công đoạn →
      // tách theo bậc đếm (0287): bước đếm chi tiết thuộc các chi tiết trong
      // cụm, bước đếm cụm/bộ thuộc dòng cụm. Nhờ vậy "phôi → nguội → sơn"
      // không cần có hàn ở giữa. Cả hai nửa CHỤP vào `stages` của lệnh.
      const khai = c.stages && c.stages.length > 0 ? c.stages : null
      let first: string | null
      let partFinal: string | null
      let partStages: string[] | null = null
      let asmStages: string[] | null = null
      if (khai) {
        const split = splitClusterRoute(khai, stageCfg)
        if (split.cluster.length === 0) continue // cụm không có bước cụm nào → để phẳng
        partStages = split.part.length ? split.part : null
        asmStages = split.cluster
        first = asmStages[0]
        partFinal = split.part.length ? split.part[split.part.length - 1] : null
      } else {
        // Chưa khai: suggest chạy trước khi lệnh lên kế hoạch → định vị theo
        // lộ trình nhóm, cụm bắt đầu ở công đoạn ghép (cách cũ, 27/08).
        const route = routeForGroup(group)
        first =
          c.first_stage ??
          (counting.join && route.includes(counting.join) ? counting.join : null)
        if (!first) continue
        const idx = route.indexOf(first)
        partFinal = idx > 0 ? route[idx - 1] : null
      }
      for (const i of memberIdx) {
        rows[i] = {
          ...rows[i],
          final_stage: partFinal,
          // Chi tiết trong cụm chưa khai riêng thì mang nửa "chi tiết" của cụm;
          // khai riêng ở dòng định mức thì tôn trọng (người thắng máy).
          stages: rows[i].stages ?? partStages,
          qty_per_assembly: qtyPer > 0 ? Number(parts[i].qty) / qtyPer : null,
        }
      }
      asmRows.push({
        production_order_line_id: line.id,
        kind: 'assembly',
        cluster: c.name,
        name: c.name,
        group_code: group,
        material_id: null,
        unit: 'cụm',
        qty_per_unit: qtyPer,
        dm_kg: null,
        pcs_per_bar: null,
        first_stage: first,
        final_stage: khai ? asmStages![asmStages!.length - 1] : (c.final_stage ?? null),
        stages: asmStages,
        note: c.note ?? null,
      })
    }
    out.push(...rows, ...asmRows)
  }
  return { rows: out, missing }
}

export const componentsService = {
  /**
   * Mọi lệnh đang chạy + tình trạng bảng chi tiết và lộ trình cụm (04/11/2026,
   * mục menu "Lộ trình công đoạn"): kế hoạch mở ra là thấy lệnh nào còn cụm
   * chưa khai, lệnh nào còn chờ Kỹ thuật nạp định mức. Badge sidebar đếm bằng
   * CHÍNH hàm này + `needsRoute`.
   */
  async shapingOverview(): Promise<ShapingRow[]> {
    const active = await productionRepo.listActive()
    const ids = active.map((l) => l.id)
    const [lines, comps, jobs] = await Promise.all([
      lsxLinesRepo.listLinesBulk(ids),
      componentsRepo.listByLsxBulk(ids),
      jobsRepo.listByLsxBulk(ids),
    ])
    // Hồ sơ SP đã có định mức chưa — tách "chờ Kỹ thuật" khỏi "có định mức mà
    // chưa nạp bảng". Đọc "có định mức SẢN XUẤT" (`coDinhMucSanXuat`, 24/12/2026 —
    // vật tư mua do Cung ứng ghi không tính) HOẶC bom_status 'done' (04/11/2026: chỉ
    // đọc bom_status thì SP có 55 dòng vẫn bị gọi là chờ Kỹ thuật).
    const productIds = [
      ...new Set(lines.map((l) => l.product_id).filter((x): x is string => !!x)),
    ]
    const [products, nhomDm] = await Promise.all([
      productsRepo.listPickByIds(productIds),
      productProfileRepo.nhomDinhMucByProducts(productIds),
    ])
    const bomDone = new Set(
      products
        .filter(
          (p) =>
            p.bom_status === 'done' ||
            coDinhMucSanXuat({ nhom: nhomDm.get(p.id) ?? [], bomStatus: p.bom_status }),
        )
        .map((p) => p.id),
    )
    const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1)
    const lineN = new Map<string, number>()
    const missingBomN = new Map<string, number>()
    for (const l of lines) {
      bump(lineN, l.production_order_id)
      if (!l.product_id || !bomDone.has(l.product_id))
        bump(missingBomN, l.production_order_id)
    }
    const compN = new Map<string, number>()
    const clusterN = new Map<string, number>()
    const unroutedN = new Map<string, number>()
    const linesWithRows = new Set<string>()
    for (const c of comps) {
      bump(compN, c.production_order_id)
      linesWithRows.add(c.production_order_line_id)
      if (c.kind === 'assembly') {
        bump(clusterN, c.production_order_id)
        if (!c.stages || c.stages.length === 0) bump(unroutedN, c.production_order_id)
      }
    }
    const linesNoRows = new Map<string, number>()
    for (const l of lines)
      if (!linesWithRows.has(l.id)) bump(linesNoRows, l.production_order_id)
    const jobN = new Map<string, number>()
    for (const j of jobs) bump(jobN, j.production_order_id)
    const ngoaiTron = await lamNgoaiService.lenhDiNgoaiTron(ids, lines)
    return active.map((l) => ({
      lsx: {
        id: l.id,
        code: l.code,
        customer_name: l.customer_name,
        ship_date: l.ship_date,
        status: l.status,
      },
      line_count: lineN.get(l.id) ?? 0,
      component_count: compN.get(l.id) ?? 0,
      cluster_count: clusterN.get(l.id) ?? 0,
      cluster_unrouted: unroutedN.get(l.id) ?? 0,
      lines_without_rows: linesNoRows.get(l.id) ?? 0,
      lines_missing_bom: missingBomN.get(l.id) ?? 0,
      jobs_total: jobN.get(l.id) ?? 0,
      di_ngoai_tron: ngoaiTron.has(l.id),
    }))
  },

  /**
   * TỰ NẠP bảng chi tiết từ định mức Kỹ thuật (04/11/2026) — gọi ở nhịp duyệt
   * lệnh và script nạp bù. Có bảng rồi thì KHÔNG đụng (bản chụp là của lệnh);
   * không lấy được dòng nào thì để trống và trả `missing` để màn nói "chờ Kỹ
   * thuật". Không ghi ngược hồ sơ SP (chỉ chép xuống), không guard quyền —
   * người duyệt lệnh không cần quyền định hình.
   */
  async autoShapeFromBom(lsxId: string): Promise<{
    status: 'added' | 'has_rows' | 'no_bom'
    added: number
    missing: string[]
  }> {
    // Đếm head chứ không liệt kê — tránh Next memoize fetch cùng URL rồi màn
    // đọc lại sau khi nạp vẫn thấy rỗng (xem componentsRepo.existsForLsx).
    if (await componentsRepo.existsForLsx(lsxId))
      return { status: 'has_rows', added: 0, missing: [] }
    const { rows, missing } = await bomRowsForLsx(lsxId)
    if (rows.length === 0) return { status: 'no_bom', added: 0, missing }
    await componentsRepo.replaceAll(lsxId, rows)
    return { status: 'added', added: rows.length, missing }
  },

  /** Đọc: mọi NV đã đăng nhập (xưởng xem việc phải làm, kho/GĐ tra cứu). */
  async list(_user: User, lsxId: string) {
    const { lsx, orderLines } = await lsxWithLines(lsxId)
    const [lines, coSo, pgt, dung] = await Promise.all([
      componentsRepo.listByLsx(lsxId),
      // Báo TRƯỚC cho UI khoá bảng (banner) thay vì để người nhập bấm Lưu rồi
      // mới ăn 400 — save vẫn chặn ở dưới làm lớp cuối.
      entriesRepo.existsForLsx(lsxId),
      transfersRepo.phieuKhoaBang(lsxId),
      componentsRepo.usedRows(lsxId),
    ])
    const daDung = dung.stages
    return {
      lsx_status: lsx.status,
      /**
       * Bảng KHOÁ vì đã có số: sổ sản lượng HOẶC phiếu giao nhận còn hiệu lực
       * (15/11/2026 — dòng giao cascade theo chi tiết, ghi đè bảng là mất dòng giao).
       */
      locked_by_entries: coSo || pgt.length > 0,
      /**
       * id dòng đã có số (sổ / gia công / giao nhận) — từ 30/11/2026 bảng KHÔNG còn
       * khoá cả bảng; màn chỉ khoá nút bỏ của đúng những dòng này (lưu theo dòng).
       */
      used_ids: [...daDung.keys()],
      /** id dòng → công đoạn đã có số — màn Lộ trình khoá đúng ô đó (01/12/2026). */
      used_stages: Object.fromEntries([...daDung].map(([id, s]) => [id, [...s]])),
      /** id dòng → số dòng sổ / gia công / giao nhận gắn vào nó — câu "Xoá + số" nói mất bao nhiêu. */
      used_counts: Object.fromEntries(dung.counts),
      /** Mã phiếu giao đang khoá bảng — câu khoá nói đúng phiếu. */
      locked_pgt: pgt,
      order_lines: orderLines,
      lines,
    }
  },

  /**
   * Ghi đè trọn bộ bảng định hình (pattern BOM editor).
   * `opts.seedProfile` (user chốt 23/08/2026): sau khi lưu, nhập ngược bảng
   * này lên hồ sơ SP cho các SP CHƯA có định mức — chi tiết đường ghi + rào
   * chắn xem `productsService.seedPartsFromShaping`.
   */
  async save(
    user: User,
    lsxId: string,
    input: ComponentInput[],
    opts: {
      seedProfile?: boolean
      syncProfileRoutes?: boolean
      /** Người dùng đã xác nhận: dòng bỏ đi mà đã có số thì xoá kèm số (03/12/2026). */
      deleteNumbers?: boolean
      /** Số cụm / SP thống kê khai trên lệnh — ghi ngược hồ sơ (13/11/2026). */
      clusterQty?: { production_order_line_id: string; cluster: string; qty: number }[]
    } = {},
  ): Promise<{
    seeded: { product_code: string; added: number }[]
    seed_skipped: { product_code: string; reason: string }[]
    /** Hồ sơ SP đã nhận lộ trình cụm từ bảng này (04/11/2026). */
    routes_synced: { product_code: string; updated: number }[]
    routes_skipped: { product_code: string; reason: string }[]
    /** Cụm có trên lệnh nhưng hồ sơ SP không có cụm cùng tên — chỉ ghi trên lệnh. */
    routes_missing: { product_code: string; cluster: string }[]
    /** Hồ sơ SP đã nhận SỐ CỤM / SP từ bảng này (13/11/2026). */
    qty_synced: { product_code: string; updated: number }[]
    /** Hồ sơ SP đã nhận CỤM tạo trên lệnh + chi tiết gán vào (12/12/2026, Q4). */
    clusters_synced: { product_code: string; created: number; assigned: number }[]
    /** Hồ sơ SP GỠ theo phần lệnh vừa gỡ khỏi cụm (16/12/2026, lib/cum-ho-so-di-theo). */
    clusters_undone: { product_code: string; unassigned: number; removed: number }[]
  }> {
    await assertAction(user, 'production.shaping.manage')
    const { lsx, orderLines } = await lsxWithLines(lsxId)
    if (lsx.status === 'completed' || lsx.status === 'cancelled') {
      throw BadRequest('LSX đã kết thúc — bảng định hình chỉ còn để tra cứu')
    }
    const validLineIds = new Set(orderLines.map((l) => l.id))
    for (const l of input) {
      if (!validLineIds.has(l.production_order_line_id)) {
        throw BadRequest('Có dòng chi tiết gắn vào dòng SP không thuộc lệnh này')
      }
    }
    // 04/11/2026: BỎ rào "công đoạn đầu/cuối phải thuộc kế hoạch dòng SP". Lộ
    // trình là của cụm (tab Lộ trình theo cụm ở chính màn này); kế hoạch tổ &
    // hạn chỉ gắn tổ/hạn lên công đoạn có mặt, không được chặn cụm khai thêm
    // bước (lib/stage-route.resolveComponentRoute: khai thắng kế hoạch).
    //
    // 30/11/2026: LƯU THEO DÒNG thay cho ghi đè trọn bảng. Trước đây lệnh có sổ
    // (hoặc phiếu giao) là khoá cả bảng vì xoá-ghi lại sẽ cascade mất số; thống
    // kê muốn thêm một chi tiết / cụm phải xoá phiếu. Nay dòng giữ lại cập nhật
    // tại chỗ, dòng mới thêm vào, chỉ CHẶN bỏ dòng đã có sổ / gia công / giao nhận
    // (và đổi loại chi tiết ↔ cụm trên dòng đó) — lib/ghep-bang-chi-tiet.
    // 01/12/2026: cả bỏ công đoạn ĐÃ CÓ SỐ khỏi lộ trình dòng (số còn trong sổ
    // nhưng không còn được đếm).
    const [cu, daDung, catalog] = await Promise.all([
      componentsRepo.listByLsx(lsxId),
      componentsRepo.usedStages(lsxId),
      productionRepo.listStages(),
    ])
    const nhan = (s: string) => (catalog ?? []).find((x) => x.code === s)?.label ?? s
    // 11/12/2026: chi tiết GÕ TAY thêm vào một cụm đã có dòng cụm thì dừng ngay trước
    // công đoạn cụm bắt đầu, như dòng nạp từ BOM và dòng thêm từ Dán sổ. Trước đó nó
    // mang công đoạn cuối trống → đi hết lộ trình nhóm, hiện lẻ ở Hàn · Nguội · Sơn
    // cạnh dòng cụm (lệnh 02 ROSCO, ghế Sofa). Chỉ dòng CHƯA có id; dòng đang có giữ
    // nguyên — lib/chi-tiet-trong-cum.
    const ke = ghepBangChiTiet(
      cu,
      datCuoiChoChiTietMoi(input, cu, daDung),
      daDung,
      nhan,
      (r) =>
        componentRoute(undefined, {
          group_code: r.group_code ?? null,
          stages: r.stages ?? null,
          first_stage: r.first_stage ?? null,
          final_stage: r.final_stage ?? null,
        }),
      opts.deleteNumbers === true,
    )
    // Q6 (bản vẽ 12/12/2026): mã đã ghi sổ theo cụm mặc nhiên không chia cụm thật được.
    const vuong = vuongCumMacNhien(
      cu,
      input.map((c) => ({ ...c, kind: c.kind ?? ('part' as const) })),
      (id) => daDung.has(id),
    )
    if (vuong.length) {
      const ma = vuong.map(
        (id) => orderLines.find((l) => l.id === id)?.product_code ?? id,
      )
      throw BadRequest(
        `${ma.join(', ')} đã ghi sổ theo "${DEFAULT_ASSEMBLY_NAME}" — tạo cụm thật sẽ tách số đã ghi. Xoá / đảo các dòng sổ đó trước, hoặc giữ không chia cụm`,
      )
    }
    if (ke.chan.length) {
      const dau = ke.chan.slice(0, 3).map((c) => `"${c.name}" ${c.ly_do}`)
      throw BadRequest(
        `${ke.chan.length} dòng không sửa được: ${dau.join('; ')}${ke.chan.length > 3 ? '…' : ''}`,
      )
    }
    // 03/12/2026: xoá dòng đã có số = xoá kèm số (DB cascade). Dòng nằm trong phiếu
    // giao ĐÃ NHẬN thì chặn — tổ nhận đã nhận hàng, phải đảo bằng phiếu ngược.
    let phieuLien: Awaited<ReturnType<typeof componentsRepo.phieuCuaDong>> | null = null
    if (ke.xoaSo.length) {
      phieuLien = await componentsRepo.phieuCuaDong(
        lsxId,
        ke.xoaSo.map((x) => x.id),
      )
      const vuong = ke.xoaSo.filter((x) => phieuLien!.daNhan.has(x.id))
      if (vuong.length) {
        const dau = vuong
          .slice(0, 3)
          .map((x) => `"${x.name}" (phiếu giao ${phieuLien!.daNhan.get(x.id)} đã nhận)`)
        throw BadRequest(
          `${vuong.length} dòng không xoá kèm số được: ${dau.join('; ')} — đảo phiếu giao đó bằng phiếu ngược trước`,
        )
      }
    }
    await componentsRepo.saveMerged(lsxId, ke)
    if (phieuLien)
      await componentsRepo.donPhieuRong(phieuLien.entryDocIds, phieuLien.transferDocIds)

    // ── Nhập ngược lên hồ sơ SP (chỉ SP chưa có định mức) ──────────────────
    // Chạy TRƯỚC hai lượt ghi ngược lộ trình cụm + số cụm / SP bên dưới (08/12/2026):
    // khởi tạo mới đẻ ra cụm ở hồ sơ, hai lượt kia chỉ vá cụm ĐÃ CÓ. Để sau thì lần
    // khởi tạo đầu cụm ra thiếu lộ trình và số cụm / SP, phải Lưu thêm lượt nữa mới đủ.
    const seeded: { product_code: string; added: number }[] = []
    const seedSkipped: { product_code: string; reason: string }[] = []
    if (opts.seedProfile) {
      const seenProducts = new Set<string>()
      for (const line of orderLines) {
        if (!line.product_id || seenProducts.has(line.product_id)) continue
        seenProducts.add(line.product_id)
        // Dòng CỤM (assembly) không nhập ngược — định mức hồ sơ SP là cấp chi
        // tiết; cụm chỉ giữ qua cluster_name trên từng dòng chi tiết.
        const mine = input.filter(
          (c) => c.production_order_line_id === line.id && c.kind !== 'assembly',
        )
        if (!mine.length) continue
        const result = await productsService.seedPartsFromShaping(
          user.id,
          line.product_id,
          lsx.code,
          mine.map((c) => ({
            cluster_name: c.cluster ?? null,
            part_name: c.name,
            material_kind: c.material_type ?? null,
            dim_a_mm: c.spec_thickness_mm ?? null,
            dim_b_mm: c.spec_width_mm ?? null,
            wall_thickness_mm: c.wall_thickness_mm ?? null,
            cut_length_mm: c.spec_length_mm ?? null,
            unit: c.unit ?? null,
            qty: c.qty_per_unit,
            weight_kg: c.dm_kg ?? null,
          })),
        )
        if ('added' in result) {
          seeded.push({ product_code: line.product_code, added: result.added })
        } else if (result.skipped !== 'has_parts') {
          // Đã có định mức là chuyện bình thường (im lặng); khoá/mất SP thì báo.
          seedSkipped.push({ product_code: line.product_code, reason: result.skipped })
        }
      }
    }

    // ── Ghi ngược LỘ TRÌNH CỤM lên hồ sơ SP (chủ dự án chốt 04/11/2026) ──────
    // Người làm kế hoạch định hình trên LỆNH là đường chính; hồ sơ SP đi theo
    // để lần nạp BOM sau mang sẵn lộ trình đã chốt. Khớp theo TÊN cụm trong
    // cùng SP; cụm chỉ có trên lệnh thì báo, không tự đẻ ở hồ sơ. Dòng cụm
    // `stages: null` (= theo hồ sơ) không ghi gì. Mặc định bật; bỏ tick khi
    // lệnh là ngoại lệ một lần.
    // ── Ghi ngược CỤM (tạo trên lệnh) lên hồ sơ SP — Q4 bản vẽ 12/12/2026 ─────
    // Chạy TRƯỚC lộ trình + số cụm: hai lượt đó chỉ vá cụm hồ sơ đã có.
    const clustersSynced: { product_code: string; created: number; assigned: number }[] =
      []
    const routesSkipped: { product_code: string; reason: string }[] = []
    const clustersUndone: {
      product_code: string
      unassigned: number
      removed: number
    }[] = []
    if (opts.syncProfileRoutes !== false) {
      const seenProducts = new Set<string>()
      for (const line of orderLines) {
        if (!line.product_id || seenProducts.has(line.product_id)) continue
        seenProducts.add(line.product_id)
        const lineIds = new Set(
          orderLines.filter((l) => l.product_id === line.product_id).map((l) => l.id),
        )
        const mine = input.filter((c) => lineIds.has(c.production_order_line_id))
        // Gỡ TRƯỚC (16/12/2026): phần lượt Lưu này vừa gỡ khỏi cụm trên lệnh thì hồ sơ
        // gỡ theo — chuyển X → Y là gỡ X rồi lượt gán dưới đưa vào Y. Lệnh không còn
        // dòng cụm nào vẫn phải chạy (gỡ hết), nên đứng trước `if (!rows.size)`.
        const go = cumBoTrenLenh(
          cu.filter((c) => lineIds.has(c.production_order_line_id)),
          mine,
        )
        if (go.roi.length || go.boCum.length) {
          const u = await productsService.undoClustersFromShaping(line.product_id, go)
          if ('skipped' in u) {
            if (u.skipped !== 'no_parts')
              routesSkipped.push({ product_code: line.product_code, reason: u.skipped })
          } else if (u.unassigned > 0 || u.removed > 0)
            clustersUndone.push({ product_code: line.product_code, ...u })
        }
        const rows = new Map<
          string,
          { name: string; parts: { name: string; group_code: string | null }[] }
        >()
        for (const c of mine) {
          if (c.kind !== 'assembly') continue
          const name = (c.cluster ?? c.name).trim()
          if (!rows.has(khoaCum(name))) rows.set(khoaCum(name), { name, parts: [] })
        }
        for (const c of mine) {
          const x = c.kind === 'part' ? rows.get(khoaCum(c.cluster)) : undefined
          if (x) x.parts.push({ name: c.name, group_code: c.group_code ?? null })
        }
        if (!rows.size) continue
        const r = await productsService.syncClustersFromShaping(line.product_id, [
          ...rows.values(),
        ])
        if ('skipped' in r) {
          if (r.skipped !== 'no_parts')
            routesSkipped.push({ product_code: line.product_code, reason: r.skipped })
          continue
        }
        if (r.created > 0 || r.assigned > 0)
          clustersSynced.push({ product_code: line.product_code, ...r })
      }
    }

    const routesSynced: { product_code: string; updated: number }[] = []
    const routesMissing: { product_code: string; cluster: string }[] = []
    if (opts.syncProfileRoutes !== false) {
      const seenProducts = new Set<string>()
      for (const line of orderLines) {
        if (!line.product_id || seenProducts.has(line.product_id)) continue
        seenProducts.add(line.product_id)
        const rows = input
          .filter(
            (c) =>
              c.production_order_line_id === line.id &&
              c.kind === 'assembly' &&
              c.stages &&
              c.stages.length > 0,
          )
          .map((c) => ({ name: (c.cluster ?? c.name).trim(), stages: c.stages! }))
        if (!rows.length) continue
        const r = await productsService.syncClusterRoutesFromShaping(
          user,
          line.product_id,
          lsx.code,
          rows,
        )
        if ('skipped' in r) {
          routesSkipped.push({ product_code: line.product_code, reason: r.skipped })
          continue
        }
        if (r.updated > 0)
          routesSynced.push({ product_code: line.product_code, updated: r.updated })
        for (const name of r.missing)
          routesMissing.push({ product_code: line.product_code, cluster: name })
      }
    }

    // ── Ghi ngược SỐ CỤM / SP lên hồ sơ SP (13/11/2026) ─────────────────────
    // Chỉ những cụm thống kê KHAI (client gửi `clusterQty` cho ô có số — ô để
    // trống "chưa có" thì không gửi, máy tạm tính 1 trên lệnh nhưng không biến
    // số tạm thành số đã khai). Cùng cờ với lộ trình: bỏ tick = ngoại lệ một lần.
    const qtySynced: { product_code: string; updated: number }[] = []
    if (opts.syncProfileRoutes !== false && opts.clusterQty?.length) {
      const seenProducts = new Set<string>()
      for (const line of orderLines) {
        if (!line.product_id || seenProducts.has(line.product_id)) continue
        seenProducts.add(line.product_id)
        const lineIds = new Set(
          orderLines.filter((l) => l.product_id === line.product_id).map((l) => l.id),
        )
        const rows = opts.clusterQty
          .filter((q) => lineIds.has(q.production_order_line_id))
          .map((q) => ({ name: q.cluster, qty: q.qty }))
        if (!rows.length) continue
        const r = await productsService.syncClusterQtyFromShaping(line.product_id, rows)
        if ('skipped' in r) {
          routesSkipped.push({ product_code: line.product_code, reason: r.skipped })
          continue
        }
        if (r.updated > 0)
          qtySynced.push({ product_code: line.product_code, updated: r.updated })
        for (const name of r.missing)
          if (
            !routesMissing.some(
              (m) => m.product_code === line.product_code && m.cluster === name,
            )
          )
            routesMissing.push({ product_code: line.product_code, cluster: name })
      }
    }

    // Lệch định mức hồ sơ SP → việc cho Kỹ thuật (27/11/2026). Handler nuốt lỗi:
    // báo lệch hỏng không được làm lượt lưu bảng thất bại.
    await emit({ name: 'production.components.saved', lsx_id: lsxId, saved_by: user.id })

    return {
      seeded,
      seed_skipped: seedSkipped,
      routes_synced: routesSynced,
      clusters_undone: clustersUndone,
      routes_skipped: routesSkipped,
      routes_missing: routesMissing,
      qty_synced: qtySynced,
      clusters_synced: clustersSynced,
    }
  },

  // `saveAsBom` (lưu ngược bảng định hình thành BOM kỹ thuật) ĐÃ BỎ ở 0096.
  //
  // Nó ghi đè TRỌN BỘ định mức của sản phẩm bằng vài dòng "vật tư + số lượng"
  // gộp từ bảng định hình. Khi còn hai bảng định mức thì vô hại vì nó ghi vào
  // bảng cũ (technical_bom_lines). Gộp về một bảng rồi thì một cú bấm từ màn
  // Sản xuất sẽ quét sạch quy cách, tiết diện, chiều dài cắt, khối lượng và
  // diện tích sơn mà Kỹ thuật đã dựng — không có đường lùi. Định mức là hồ sơ
  // của Kỹ thuật, chỉ sửa từ tab Định mức, theo từng dòng.

  /**
   * Gợi ý điền sẵn — KHÔNG ghi DB, trả dòng cho grid để thống kê sửa:
   *  - 'bom': từ BOM kỹ thuật trong hệ của từng SP (nguồn chính — user chốt).
   *  - 'previous': chép bảng từ LSX gần nhất có cùng SP (SP lặp lại nhiều lệnh).
   */
  async suggest(
    user: User,
    lsxId: string,
    source: 'bom' | 'previous',
  ): Promise<ComponentInput[]> {
    await assertAction(user, 'production.shaping.manage')
    if (source === 'bom') return (await bomRowsForLsx(lsxId)).rows
    const { orderLines } = await lsxWithLines(lsxId)

    // 'previous': lấy bảng của LSX MỚI NHẤT có chứa SP tương ứng, remap sang
    // dòng đơn hiện tại theo product_id.
    const productIds = [
      ...new Set(orderLines.map((l) => l.product_id).filter((x): x is string => !!x)),
    ]
    const prev = await componentsRepo.listPreviousByProducts(productIds, lsxId)
    const lineByProduct = new Map(orderLines.map((l) => [l.product_id, l.id]))
    // Hàng đã sort created_at desc — LSX đầu tiên gặp per product là mới nhất.
    const pickedLsxByProduct = new Map<string, string>()
    const out: ComponentInput[] = []
    for (const row of prev) {
      if (!row.product_id) continue
      const targetLineId = lineByProduct.get(row.product_id)
      if (!targetLineId) continue
      const picked = pickedLsxByProduct.get(row.product_id)
      if (picked && picked !== row.production_order_id) continue
      pickedLsxByProduct.set(row.product_id, row.production_order_id)
      out.push({
        production_order_line_id: targetLineId,
        kind: row.kind,
        cluster: row.cluster,
        name: row.name,
        group_code: row.group_code,
        material_id: row.material_id,
        material_type: row.material_type,
        spec_thickness_mm: row.spec_thickness_mm,
        spec_width_mm: row.spec_width_mm,
        spec_length_mm: row.spec_length_mm,
        wall_thickness_mm: row.wall_thickness_mm,
        unit: row.unit,
        qty_per_unit: row.qty_per_unit,
        dm_kg: row.dm_kg,
        pcs_per_bar: row.pcs_per_bar,
        qty_per_assembly: row.qty_per_assembly,
        first_stage: row.first_stage,
        final_stage: row.final_stage,
        note: row.note,
      })
    }
    return out
  },
}

export type ComponentMaterialNeed = MaterialNeed & {
  material_code: string
  material_name: string
  unit: string
}

/**
 * Nhu cầu vật tư GỘP từ bảng định hình của LSX — null nếu lệnh chưa nhập bảng
 * (caller fallback BOM×SL). KHÔNG guard user — hàm nội bộ cho
 * stockService.lsxNeeds (đã guard ở đó).
 */
export async function componentMaterialNeeds(
  lsxId: string,
): Promise<ComponentMaterialNeed[] | null> {
  const rows = await componentsRepo.listByLsx(lsxId)
  if (rows.length === 0) return null
  const lsx = await productionRepo.findById(lsxId)
  if (!lsx) throw NotFound('LSX không tồn tại')
  const orderLines = await lsxLinesRepo.listLines(lsxId)
  const qtyByLine = new Map(orderLines.map((l) => [l.id, l.qty]))

  const agg = aggregateMaterialNeeds(
    rows.map((r) => ({
      material_id: r.material_id,
      calc: calcComponent(
        { qty_per_unit: r.qty_per_unit, dm_kg: r.dm_kg, pcs_per_bar: r.pcs_per_bar },
        qtyByLine.get(r.production_order_line_id) ?? 0,
      ),
    })),
  )
  const infoByMat = new Map(
    rows
      .filter((r) => r.material_id)
      .map((r) => [
        r.material_id as string,
        {
          code: r.material_code ?? '?',
          name: r.material_name ?? '?',
          unit: r.material_unit ?? '',
        },
      ]),
  )
  return agg.map((a) => ({
    ...a,
    material_code: infoByMat.get(a.material_id)?.code ?? '?',
    material_name: infoByMat.get(a.material_id)?.name ?? '?',
    unit: infoByMat.get(a.material_id)?.unit ?? '',
  }))
}

/**
 * PHÂN BỔ THEO SẢN PHẨM của từng vật tư (khoá = MÃ vật tư) — nguồn cho ghi chú
 * "300 Bàn 65 gỗ (4c/sp)" trên dòng đơn đặt. Chỉ đọc từ bảng chi tiết; lệnh
 * chưa nhập bảng → Map rỗng, caller fallback BOM (stock.service).
 *
 * Cùng một vật tư dùng cho NHIỀU chi tiết của cùng một SP (chân trước 2c + chân
 * sau 2c) thì định mức cộng dồn thành 4c/sp — đúng con số sổ tay vẫn ghi.
 */
export async function componentAllocationByCode(
  lsxId: string,
): Promise<Map<string, MaterialAllocation[]>> {
  const rows = await componentsRepo.listByLsx(lsxId)
  const out = new Map<string, MaterialAllocation[]>()
  if (rows.length === 0) return out
  const orderLines = await lsxLinesRepo.listLines(lsxId)
  const lineById = new Map(orderLines.map((l) => [l.id, l]))
  for (const r of rows) {
    if (!r.material_code) continue
    const line = lineById.get(r.production_order_line_id)
    if (!line || !(line.qty > 0)) continue
    // Tên tiếng Việt hay nhiều dòng ("Bàn CNKG Santorin…\nKhung nhôm…") — ghi
    // chú chỉ cần dòng đầu; thiếu tên thì dùng mã SP.
    const label = (line.name_vi ?? '').trim().split('\n')[0] || line.product_code
    const list = out.get(r.material_code) ?? []
    const hit = list.find((a) => a.product === label)
    if (hit) hit.per_unit = (hit.per_unit ?? 0) + r.qty_per_unit
    else list.push({ product: label, qty: line.qty, per_unit: r.qty_per_unit || null })
    if (!out.has(r.material_code)) out.set(r.material_code, list)
  }
  return out
}

export type { ComponentRow }
