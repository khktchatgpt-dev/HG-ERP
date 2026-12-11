import { batGiaTheoNhan } from '@/lib/kho-nhap-ngoai-don'
import {
  stockRepo,
  movementsRepo,
  docsRepo,
  warehousesRepo,
  insertMovements,
  onHandMany,
  stockInfoMany,
  inspectionGroups,
  issuedByLsx,
  issuedByLsxIds,
  lsxRemainingByIds,
  bomAllocationByCode,
  stocktakeRepo,
  docSummaries,
  giaVonNhap,
  type LsxNeed,
  type StockRow,
  type StockBucket,
  type StockStatus,
  type BinKind,
  type Bin,
  binsRepo,
  stockByBin,
  materialLabels,
  type DocKind,
  type StocktakeLine,
  qty2ActualByIds,
  setQty2Actual,
  type NhomLoc,
} from './stock.repo'
import {
  componentAllocationByCode,
  componentMaterialNeeds,
} from '@/modules/dept/production/components.service'
import type { MaterialAllocation } from '@/lib/po-allocation'
import {
  checkReceiptAgainstPo,
  describeOverReceipt,
  withinToleranceNote,
  type OverReceipt,
} from '@/lib/po-receipt'
import { componentsRepo } from '@/modules/dept/production/components.repo'
import { phanLoaiDong, type KetQuaCap } from '@/lib/cap-vat-tu'
import { computeReservedByMaterial } from '@/lib/reserved-stock'
import { materialsRepo } from './warehouse.repo'
import { deNghiRepo } from './de-nghi.repo'
import { capNhatTheoSoKho } from './de-nghi.so-kho'
import { gopMa } from '@/lib/phieu-nhap-cho'
import { canViewWarehouse } from './warehouse.service'
import { tatCaCoTon } from './ton-co-ton'
import { giaTriTon } from '@/lib/ton-kho-gia-tri'
import { assertAction } from '@/modules/core/rbac/rbac.service'
import { rbacRepo } from '@/modules/core/rbac/rbac.repo'
import {
  supplyRepo,
  RECEIVABLE,
  poLineUnitCosts,
} from '@/modules/dept/supply/supply.repo'
import { poShipmentsRepo } from '@/modules/dept/supply/po-shipments.repo'
import { syncShipmentsFromReceipts } from '@/modules/dept/supply/po-shipments.sync'
import { SUPPLY_DEPT_NAMES } from '@/modules/dept/supply/suppliers.service'
import { productionRepo } from '@/modules/dept/production/production.repo'
import { departmentsRepo } from '@/modules/core/departments/departments.repo'
import { usersRepo, type User } from '@/modules/core/users/users.repo'
import { lsxBomNeeds } from '@/modules/dept/supply/lsx-bom-needs.repo'
import { emit } from '@/events/bus'
import { BadRequest, Conflict, Forbidden, NotFound } from '@/server/http'
import { DAU_DIEU_CHINH, dieuChinhCua } from '@/lib/da-ve'
import {
  ghiChuLuiNgay,
  giuNgayPhieuCu,
  kiemNgayChungTu,
  LUI_TU_DO,
  soNgayLui,
} from '@/lib/ngay-chung-tu-nhap'
import { todayVn } from '@/lib/date-vn'
import {
  loaiSuCo,
  moTaLech,
  moTaNgoaiDon,
  NGOAI_DON_NHAN,
  type LechLoai,
  type NgoaiDonLoai,
} from '@/lib/kho-lech-nhan'
import { poTrackingRepo } from '@/modules/dept/supply/po-tracking.repo'
import { tinhChenhLech } from '@/lib/dieu-chinh-nhap'
import { LSX_XUAT_DUOC } from '@/lib/kho-phieu-xuat'
import { chanDonViDongDon, heSoCua, khopSoGo } from '@/lib/don-vi-khac'
import { materialUnitsRepo } from './material-units.repo'
import { ghiChuDuKhongTien, tachPhanDu } from '@/lib/kho-nhan-du'
import { ghiChuLyDoDu, ghiChuNhanVuot } from '@/lib/kho-doi-chieu'

type ReceiveInput = {
  material_id: string
  qty: number // số ĐẠT vào kho
  qty_rejected?: number
  qc_status?: 'pass' | 'partial' | 'fail'
  ref_type: 'po' | 'external'
  ref_no?: string | null
  shelf_location?: string | null
  note?: string | null
}

type IssueInput = {
  material_id: string
  qty: number
  ref_type: 'lsx' | 'daily'
  ref_no?: string | null
  shelf_location?: string | null
  note?: string | null
}

/**
 * Nhu cầu vật tư LSX — ƯU TIÊN bảng chi tiết nhập tay (plan-lsx-components P3):
 * gộp theo vật tư kèm kg + số cây; qty theo số cây khi có hệ số, không thì kg,
 * không nữa thì số chi tiết — hiển thị tham khảo, người mua tự quyết (không tự
 * trừ). Chưa nhập bảng → fallback BOM×SL (view) như cũ.
 * KHÔNG guard user — dùng ở route needs (mọi NV đọc) lẫn stockService (có guard).
 */

/**
 * NHU CẦU THEO ĐỊNH MỨC — gộp theo vật tư, ĐÃ QUY ĐỔI sang đơn vị mua.
 *
 * Thay `lsxNeedsRepo` (đọc view `v_lsx_material_status`) từ 05/09/2026: view
 * lấy thẳng `parts.qty × SL SP` nên coi SỐ CHI TIẾT là SỐ CÂY — nhôm 2 thanh
 * 1,04 m thành "2 cây" thay vì 0,35 cây, thừa gần 6 lần (xem lib/bom-unit).
 * Dùng chung một đường với bảng kê để hai màn không nói hai con số.
 *
 * Dòng có định mức từ SP CHƯA xác nhận BOM vẫn được tính ở đây (khác bảng kê,
 * nơi người mua tự bật/tắt), nhưng mang cờ `unconfirmed` để màn hình cảnh báo:
 * chặn thẳng thì form soạn đơn trống trơn và không ai đặt được gì.
 */
async function bomLsxNeeds(productionOrderId: string): Promise<LsxNeed[]> {
  const [bom, issued] = await Promise.all([
    lsxBomNeeds(productionOrderId),
    issuedByLsx(productionOrderId),
  ])
  const byMat = new Map<string, LsxNeed & { unconfirmed?: boolean }>()
  for (const l of bom.lines) {
    const cur = byMat.get(l.material_id)
    if (cur) {
      cur.qty_needed += l.qty_needed
      if (!l.bom_confirmed) cur.unconfirmed = true
      continue
    }
    byMat.set(l.material_id, {
      production_order_id: productionOrderId,
      material_id: l.material_id,
      material_code: l.material_code,
      material_name: l.material_name,
      unit: l.unit,
      qty_needed: l.qty_needed,
      qty_issued: 0,
      qty_remaining: 0,
      source: 'bom',
      unconfirmed: !l.bom_confirmed,
    })
  }
  return [...byMat.values()].map((n) => {
    const qtyIssued = Math.max(issued.get(n.material_id) ?? 0, 0)
    return {
      ...n,
      qty_needed: Math.round(n.qty_needed * 10_000) / 10_000,
      qty_issued: qtyIssued,
      qty_remaining: Math.max(
        Math.round((n.qty_needed - qtyIssued) * 10_000) / 10_000,
        0,
      ),
    }
  })
}

/**
 * Gắn TỒN HIỆN CÓ vào từng dòng nhu cầu (0194) — một lượt cho cả danh sách.
 *
 * Người lập phiếu xuất phải thấy kho còn bao nhiêu ngay tại dòng; thiếu nó thì
 * họ gõ số mù rồi bấm Lưu mới ăn lỗi, đúng lỗi "không cho bấm rồi mới báo".
 */
async function kemTonKho(needs: LsxNeed[]): Promise<LsxNeed[]> {
  if (needs.length === 0) return needs
  const ton = await onHandMany([...new Set(needs.map((n) => n.material_id))])
  return needs.map((n) => ({ ...n, on_hand: ton.get(n.material_id) ?? 0 }))
}

export async function smartLsxNeeds(productionOrderId: string): Promise<LsxNeed[]> {
  const comp = await componentMaterialNeeds(productionOrderId)
  /*
   * RỖNG cũng phải rơi về BOM (vá 05/09/2026). `componentMaterialNeeds` chỉ trả
   * null khi lệnh KHÔNG có dòng định hình; lệnh có dòng mà chưa dòng nào gắn mã
   * vật tư thì nó trả `[]` — và trước đây `[]` được coi là "đã có bảng, không
   * cần gì". Đo 05/09: 8/15 lệnh có 994 dòng định hình, 0 dòng có mã, trong khi
   * view định mức có mã cho 7 lệnh → mọi màn nhu cầu trống suốt từ 23/08.
   * Bảng định hình chỉ THAY định mức khi nó thật sự nói được cần vật tư gì.
   */
  if (!comp || comp.length === 0) return kemTonKho(await bomLsxNeeds(productionOrderId))

  const issued = await issuedByLsx(productionOrderId)
  return kemTonKho(
    comp.map((c) => {
      const qtyNeeded = c.bars_needed ?? c.kg_needed ?? c.total_components
      const qtyIssued = issued.get(c.material_id) ?? 0
      return {
        production_order_id: productionOrderId,
        material_id: c.material_id,
        material_code: c.material_code,
        material_name: c.material_name,
        unit: c.unit,
        qty_needed: qtyNeeded,
        qty_issued: qtyIssued,
        qty_remaining: Math.max(qtyNeeded - qtyIssued, 0),
        kg_needed: c.kg_needed,
        bars_needed: c.bars_needed,
        incomplete: c.incomplete,
        source: 'components' as const,
      }
    }),
  )
}

/**
 * PHÂN BỔ THEO SẢN PHẨM của từng vật tư (khoá = MÃ VT) — nguồn ghi chú
 * "300 Bàn 65 gỗ (4c/sp)" trên dòng đơn. Ưu tiên bảng chi tiết (cùng nguồn với
 * smartLsxNeeds); lệnh chưa nhập bảng → BOM × SL đơn (cùng nguồn với view).
 */
export async function lsxAllocationByCode(
  productionOrderId: string,
): Promise<Map<string, MaterialAllocation[]>> {
  const comp = await componentAllocationByCode(productionOrderId)
  if (comp.size > 0) return comp
  return bomAllocationByCode(productionOrderId)
}

/**
 * Tồn ĐẶT TRƯỚC theo vật tư (bước 2 Kho): Σ nhu cầu còn lại của các LSX đã
 * cam kết (approved|in_progress), tính đúng như smartLsxNeeds nhưng gom bằng
 * 3-4 truy vấn hàng loạt (không lặp N lần theo LSX — chạy được ở hot path
 * màn Tồn kho). Logic gộp thuần nằm ở @/lib/reserved-stock (có test).
 */
export async function reservedByCommittedLsx(
  excludeLsxIds: string[] = [],
): Promise<Map<string, number>> {
  // Loại NHIỀU lệnh (0125 — một đơn gộp nhiều LSX): tính khả dụng cho một BỘ
  // LSX thì mọi lệnh trong bộ đều không được tự giữ chỗ chống lại chính mình.
  const exclude = new Set(excludeLsxIds)
  const ids = (await productionRepo.listCommittedIds()).filter((id) => !exclude.has(id))
  if (ids.length === 0) return new Map()
  const compRows = await componentsRepo.listForReserve(ids)
  const compLsxIds = [...new Set(compRows.map((r) => r.production_order_id))]
  const bomIds = ids.filter((id) => !compLsxIds.includes(id))
  const [issuedRows, bomRows] = await Promise.all([
    issuedByLsxIds(compLsxIds),
    lsxRemainingByIds(bomIds),
  ])
  return computeReservedByMaterial(compRows, issuedRows, bomRows)
}

/**
 * Nhu cầu còn lại của các LSX KHÁC đã cam kết — gộp theo vật tư, để trừ khỏi
 * tồn khả dụng khi đề xuất mua (Cách 2, plan-don-dat-hang §P1). Chỉ giữ các
 * vật tư quan tâm (materialIds của LSX đang lập đơn).
 */
export async function reservedByOtherLsx(
  excludeLsxIds: string[],
  materialIds: string[],
): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  if (materialIds.length === 0) return out
  const want = new Set(materialIds)
  const all = await reservedByCommittedLsx(excludeLsxIds)
  for (const [materialId, qty] of all) {
    if (want.has(materialId)) out.set(materialId, qty)
  }
  return out
}

/**
 * Dòng tồn kho kèm đặt trước/khả dụng. `available` âm = ĐÃ HỨA NHIỀU HƠN SỐ CÓ.
 *
 * Nền tính là `qty_ok` (DÙNG ĐƯỢC), KHÔNG phải `on_hand` (0194). Lô đang chờ
 * kiểm hay đang khoá có mặt trong sổ và đếm được, nhưng cấp đi không được —
 * cộng nó vào khả dụng là hệ thống hứa một thứ nhà kho không giao nổi.
 */
export type StockRowAvail = StockRow & {
  reserved: number
  available: number
  /** Đơn giá bình quân gia quyền. Null = chưa lần nhập nào có giá. */
  don_gia_bq: number | null
  /** Tồn × đơn giá bình quân. Null khi chưa có đơn giá. */
  gia_tri: number | null
}

/**
 * ĐƠN VỊ ĐÃ GÕ trên phiếu xuất (0316, luật 4). Dòng gửi `dv` + `so_dv` thì máy chủ đọc
 * hệ số ĐANG LƯU và kiểm `qty` khớp `so_dv × hệ số` (trong nửa đơn vị — chỗ cho "lấy
 * hết"). Không tin phép đổi của trình duyệt: hệ số có thể vừa bị sửa ở máy khác. Trả
 * hàm dựng ba cột `*_entered` cho từng dòng (dòng gõ theo ĐVT kho → không gì).
 */
/**
 * ĐƠN ĐẶT THEO ĐƠN VỊ KHÁC ĐVT KHO → CHẶN NHẬN (09/12/2026). Phiếu nhập chép số của dòng
 * đơn thẳng vào sổ: 142 Cây thành 142 Kg (NHO0107, hàng thật ≈ 300 Kg). Chặn ở máy chủ
 * cho mọi đường nhận theo đơn — câu chặn nói ai gỡ và gỡ thế nào (`chanDonViDongDon`).
 */
async function chanDonViDon(lines: { po_line_id?: string | null; qty: number }[]) {
  const ids = [...new Set(lines.filter((l) => l.po_line_id && l.qty > 0).map((l) => l.po_line_id as string))] // prettier-ignore
  if (!ids.length) return
  const dong = await materialUnitsRepo.dongDonVi(ids)
  const lech = dong.filter((d) => d.line_unit?.trim())
  if (!lech.length) return
  const tatCa = await materialUnitsRepo.listAll()
  const loi = lech
    .map((d) => chanDonViDongDon(d.line_unit, d.dvt, tatCa[d.material_id] ?? [], d.code))
    .filter((x): x is string => !!x)
  if (loi.length) throw BadRequest(loi.join('\n'))
}

async function kiemDonViGo(
  lines: {
    material_id: string
    qty: number
    dv?: string | null
    so_dv?: number | null
  }[],
) {
  const co = lines.filter((l) => l.dv?.trim())
  if (!co.length) return () => ({})
  const [tatCa, mats] = await Promise.all([
    materialUnitsRepo.listAll(),
    Promise.all(
      [...new Set(co.map((l) => l.material_id))].map((id) => materialsRepo.findById(id)),
    ),
  ])
  const theoId = new Map(mats.filter((m) => m != null).map((m) => [m.id, m]))
  const heSo = new Map<(typeof lines)[number], number>()
  for (const l of co) {
    const m = theoId.get(l.material_id)
    if (!m) throw NotFound('Vật tư không tồn tại')
    const f = heSoCua(l.dv as string, m.unit, tatCa[m.id] ?? [])
    if (f == null || f === 1)
      throw BadRequest(
        `${m.code}: "${l.dv}" không phải đơn vị khác đã khai của mã — tải lại trang`,
      )
    if (!(Number(l.so_dv) > 0) || !khopSoGo(l.qty, Number(l.so_dv), f))
      throw BadRequest(
        `${m.code}: hệ số quy đổi "${l.dv}" vừa đổi ở máy khác — tải lại trang rồi gõ lại số`,
      )
    heSo.set(l, f)
  }
  return (l: (typeof lines)[number]) => {
    const f = heSo.get(l)
    return f == null
      ? {}
      : {
          unit_entered: (l.dv as string).trim(),
          qty_entered: Number(l.so_dv),
          factor_entered: f,
        }
  }
}

export const stockService = {
  async listStock(
    user: User,
    opts: { q?: string; group_name?: string | NhomLoc; low_only?: boolean },
  ): Promise<StockRowAvail[]> {
    if (!(await canViewWarehouse(user))) throw Forbidden('Chỉ phòng Kho truy cập được')
    const [rows, reserved] = await Promise.all([
      stockRepo.list({
        q: opts.q,
        group_name: opts.group_name,
        low_only: opts.low_only ?? false,
      }),
      reservedByCommittedLsx(),
    ])
    /*
      GIÁ TRỊ TỒN (0193) — kế toán hỏi mỗi cuối kỳ "tồn này bao nhiêu tiền", mà
      màn tới nay chỉ trả lời được số LƯỢNG. Bình quân gia quyền theo các lần
      NHẬP CÓ GIÁ; vì sao không FIFO xem `lib/ton-kho-gia-tri.ts`.

      Đơn giá tính cho MỌI mã từng nhập, kể cả mã tồn đang 0: "lần mua gần đây
      bình quân bao nhiêu" vẫn là con số có nghĩa, và ngay sau đợt kiểm kê đưa
      tồn về 0 thì cả danh mục rơi vào diện đó.
    */
    const nhapTheoMa = await giaVonNhap()
    return rows.map((r) => {
      const res = reserved.get(r.material_id) ?? 0
      /*
        `qty_ok` chứ không phải `on_hand`: view tồn của đợt dựng lại (0198)
        tách "tồn dùng được" khỏi tổng tồn (hàng chờ kiểm, hàng hỏng không
        dùng được). Giá trị tồn thì tính trên CHÍNH số dùng được ấy — tính
        trên tổng tồn là kê cao tài sản bằng hàng không bán/không dùng được.
      */
      const gv = giaTriTon(r.qty_ok, (nhapTheoMa.get(r.material_id) ?? []).map((m) => ({ direction: 'in' as const, qty: m.qty, unit_cost: m.unit_cost }))) // prettier-ignore
      return {
        ...r,
        reserved: res,
        available: r.qty_ok - res,
        don_gia_bq: gv.donGia,
        gia_tri: gv.giaTri,
      }
    })
  },

  /**
   * MỘT TRANG tồn kho cho màn `/warehouse/stock` (Đợt 1).
   *
   * Thay `listStock` ở màn hình. Bản cũ nạp CẢ 13.229 dòng xuống trình duyệt
   * rồi lọc bằng `useMemo` — mỗi lần mở màn là vài MB và một danh sách không
   * ai đọc hết. `listStock` giữ nguyên cho các đường quét hết chạy nền.
   *
   * RỔ `short` đi đường riêng vì `reserved` không nằm trong view SQL. Nó KHÔNG
   * phải quét cả danh mục: tập có giữ chỗ bị chặn bởi số dòng định mức của các
   * lệnh đang cam kết (vài trăm), nên lọc trong bộ nhớ ở đây là đúng chỗ.
   *
   * RỔ `chung` (Kho đợt 2 · B5, Q4): mã CÓ tồn mà không lệnh đang mở nào được
   * chia — "hàng nào trong kho không lệnh nào đặt?". Chỗ gọi đưa tập mã đã chia
   * cho lệnh (`cuaLenh`, dạng Promise để tải song song với phần còn lại); không
   * đưa thì rổ đếm 0. Lọc trong bộ nhớ trên rổ `has` (168 mã, đo 12/10/2026).
   */
  async listStockPage(
    user: User,
    opts: {
      q?: string
      group_name?: string | NhomLoc
      bucket: StockBucket | 'chung'
      page: number
      page_size: number
      cuaLenh?: Promise<ReadonlySet<string>>
      /** Mọi mã có tồn khớp q/nhóm (`tatCaCoTon`) — chỗ gọi đã có thì đưa vào, khỏi đọc lại. */
      coTon?: Promise<StockRow[]>
      /**
       * Chỉ các mã này (đã phân trang ở chỗ gọi, ≤ page_size id) — rổ "Chưa có
       * giá" của Tồn kho lọc theo giá ở chỗ gọi rồi nhờ đây tính giữ chỗ.
       */
      ids?: Promise<string[]>
    },
  ): Promise<{
    rows: StockRowAvail[]
    total: number
    /** Rổ `short` / `chung` (lọc trong bộ nhớ): id của CẢ rổ — để cộng giá trị theo rổ. */
    tapIds?: string[]
    counts: {
      all: number
      has: number
      low: number
      out: number
      qc: number
      blocked: number
      short: number
      chung: number
    }
  }> {
    if (!(await canViewWarehouse(user))) throw Forbidden('Chỉ phòng Kho truy cập được')

    const reserved = await reservedByCommittedLsx()
    /*
      Đường này KHÔNG tính giá trị tồn (giá vốn bình quân) — nó phục vụ ô đếm
      rổ và bộ lọc, nơi tiền không tham gia. Trả null tường minh thay vì bỏ
      trống: cùng một kiểu `StockRowAvail` cho mọi đường đọc tồn, chỗ gọi
      không phải đoán đường nào có tiền đường nào không.
    */
    const withRes = (r: StockRow): StockRowAvail => {
      const res = reserved.get(r.material_id) ?? 0
      return {
        ...r,
        reserved: res,
        available: r.qty_ok - res,
        don_gia_bq: null,
        gia_tri: null,
      }
    }

    // Tập có giữ chỗ — nền để đếm rổ `short` VÀ để lọc nó, cùng một nguồn.
    const heldIds = [...reserved.keys()]
    const shortAll =
      heldIds.length === 0
        ? []
        : (
            await stockRepo.page({
              q: opts.q,
              group_name: opts.group_name,
              bucket: 'all',
              ids: heldIds,
              page: 1,
              page_size: Math.min(heldIds.length, 1000),
            })
          ).rows
            .map(withRes)
            .filter((r) => r.available < 0)

    const [base, chungAll] = await Promise.all([
      stockRepo.counts({ q: opts.q, group_name: opts.group_name }),
      opts.cuaLenh
        ? Promise.all([
            opts.cuaLenh,
            // Đủ mọi mã có tồn (quét theo trang) — bản cũ đọc một lượt 1000 dòng.
            opts.coTon ?? tatCaCoTon({ q: opts.q, group_name: opts.group_name }),
          ]).then(([set, rows]) =>
            rows.filter((r) => !set.has(r.material_id)).map(withRes),
          )
        : Promise.resolve([] as StockRowAvail[]),
    ])
    const counts = { ...base, short: shortAll.length, chung: chungAll.length }

    if (opts.bucket === 'short' || opts.bucket === 'chung') {
      const tap = opts.bucket === 'short' ? shortAll : chungAll
      const from = (opts.page - 1) * opts.page_size
      return {
        rows: tap.slice(from, from + opts.page_size),
        total: tap.length,
        counts,
        tapIds: tap.map((r) => r.material_id),
      }
    }

    const ids = opts.ids ? await opts.ids : undefined
    if (ids && ids.length === 0) return { rows: [], total: 0, counts }
    const { rows, total } = await stockRepo.page({
      q: opts.q,
      group_name: opts.group_name,
      bucket: opts.bucket,
      ids,
      page: opts.page,
      page_size: opts.page_size,
    })
    return { rows: rows.map(withRes), total, counts }
  },

  /** Nhập kho (FR-WMS-02/04). qty = số ĐẠT; qty_rejected (QC không đạt) không vào tồn (BR-10). */
  async receive(user: User, input: ReceiveInput): Promise<{ id: string }> {
    await assertAction(user, 'warehouse.stock.write')
    const mat = await materialsRepo.findById(input.material_id)
    if (!mat) throw NotFound('Vật tư không tồn tại')
    if (!mat.is_active) throw BadRequest('Vật tư đã ngừng sử dụng, không nhập được')

    return movementsRepo.insert({
      material_id: input.material_id,
      direction: 'in',
      qty: input.qty,
      qty_rejected: input.qty_rejected ?? 0,
      qc_status: input.qc_status ?? null,
      ref_type: input.ref_type,
      ref_no: input.ref_no ?? null,
      shelf_location: input.shelf_location ?? mat.shelf_location,
      note: input.note ?? null,
      created_by: user.id,
    })
  },

  /** Xuất kho (FR-WMS-05/06). Không cho xuất quá tồn hiện có. */
  async issue(user: User, input: IssueInput): Promise<{ id: string }> {
    await assertAction(user, 'warehouse.stock.write')
    const mat = await materialsRepo.findById(input.material_id)
    if (!mat) throw NotFound('Vật tư không tồn tại')

    const onHand = await stockRepo.onHand(input.material_id)
    if (input.qty > onHand) {
      throw BadRequest(
        `Không đủ tồn để xuất: cần ${input.qty}, còn ${onHand} ${mat.unit}`,
      )
    }

    return movementsRepo.insert({
      material_id: input.material_id,
      direction: 'out',
      qty: input.qty,
      ref_type: input.ref_type,
      ref_no: input.ref_no ?? null,
      shelf_location: input.shelf_location ?? mat.shelf_location,
      note: input.note ?? null,
      created_by: user.id,
    })
  },

  async listMovements(
    user: User,
    opts: {
      material_id?: string
      direction?: 'in' | 'out'
      page: number
      page_size: number
    },
  ) {
    if (!(await canViewWarehouse(user))) throw Forbidden()
    return movementsRepo.list({
      material_id: opts.material_id,
      direction: opts.direction,
      page: opts.page,
      page_size: opts.page_size,
    })
  },

  /**
   * CHI TIẾT MỘT MÃ cho ô mở dưới dòng của Tồn kho (B1 lối ERP): tồn theo kệ ×
   * tình trạng + 40 dòng biến động gần nhất (màn gộp theo phiếu). Đọc thuần.
   */
  async chiTietMa(user: User, materialId: string) {
    if (!(await canViewWarehouse(user))) throw Forbidden()
    const [ke, bienDong] = await Promise.all([
      stockByBin({ material_ids: [materialId] }),
      movementsRepo.ganDay(materialId, 40),
    ])
    return { ke, bienDong }
  },

  /**
   * TỒN CỦA MỘT TRANG MÃ cho cột "Tồn" của Danh mục vật tư (16/11/2026). Cùng view
   * `warehouse_stock` với màn Tồn kho: `qty_ok` là đúng số cột "Dùng được" bên đó
   * (bấm số là sang đó), `on_hand` là số view so với ngưỡng (`is_low`). Đọc thuần.
   */
  async tonCuaMa(user: User, materialIds: string[]) {
    if (!(await canViewWarehouse(user))) throw Forbidden()
    return stockRepo.byIds(materialIds)
  },

  /** Giá nhập gần nhất chưa VAT của từng mã (cột Danh mục vật tư, ô giá tự điền). */
  async giaNhapGanNhat(user: User, materialIds: string[]) {
    if (!(await canViewWarehouse(user))) throw Forbidden()
    return stockRepo.giaNhapGanNhat(materialIds)
  },

  // ── Phiếu kho nhiều dòng (0017) ──

  /**
   * SỔ CHỨNG TỪ — kèm TÓM TẮT từng phiếu.
   *
   * Trước 15/09/2026 chỉ trả đầu phiếu, nên màn bày 46 phiếu nhập mà không cột
   * nào nói phiếu nào chứa gì, bao nhiêu, đáng bao nhiêu tiền — muốn biết phải
   * mở từng cái (chủ dự án: "nhập kho chẳng biết đã nhập những gì").
   *
   * Tóm tắt lấy MỘT LƯỢT cho cả trang, không hỏi từng phiếu.
   */
  async listDocs(
    user: User,
    opts: {
      kind?: DocKind
      reason_code?: string
      ids?: string[]
      created_by?: string
      /** Bỏ phiếu đảo (tab Phiếu nhập / Phiếu xuất). */
      goc_only?: boolean
      page: number
      page_size: number
    },
  ) {
    if (!(await canViewWarehouse(user))) throw Forbidden()
    const { rows, total } = await docsRepo.list(opts)
    const tt = await docSummaries(rows.map((r) => r.id))
    return {
      rows: rows.map((r) => ({ ...r, summary: tt.get(r.id) ?? null })),
      total,
    }
  },

  async docDetail(user: User, id: string) {
    if (!(await canViewWarehouse(user))) throw Forbidden()
    const doc = await docsRepo.findById(id)
    if (!doc) throw NotFound('Phiếu không tồn tại')
    const [lines, stLines] = await Promise.all([
      docsRepo.listLines(id),
      // Phiếu KK: biên bản đầy đủ (mọi dòng đã đếm) — movements chỉ chứa dòng lệch.
      doc.kind === 'stocktake' ? stocktakeRepo.listByDoc(id) : Promise.resolve([]),
    ])
    /*
     * Biên bản CHỜ DUYỆT (0157): kèm tồn HIỆN TẠI từng dòng — người duyệt phải
     * thấy "lúc đếm lệch bao nhiêu, giờ lệch bao nhiêu" vì chênh sẽ áp theo tồn
     * lúc duyệt, không phải snapshot.
     */
    let stocktake_lines: (StocktakeLine & { current_qty?: number })[] = stLines
    if (doc.kind === 'stocktake' && doc.status === 'pending' && stLines.length > 0) {
      const current = await onHandMany([...new Set(stLines.map((l) => l.material_id))])
      stocktake_lines = stLines.map((l) => ({
        ...l,
        current_qty: current.get(l.material_id) ?? 0,
      }))
    }
    // K1: phiếu này ĐÃ bị đảo chưa — UI ẩn nút đảo + hiện quan hệ hai chiều.
    const reversed_by =
      doc.kind === 'receipt' || doc.kind === 'issue'
        ? await docsRepo.findReversalOf(id)
        : null
    return { doc, lines, stocktake_lines, reversed_by }
  },

  /** Nhu cầu vật tư còn phải xuất cho 1 LSX (FR-WMS-05 — cần vs đã xuất). */
  async lsxNeeds(user: User, productionOrderId: string): Promise<LsxNeed[]> {
    if (!(await canViewWarehouse(user))) throw Forbidden()
    return smartLsxNeeds(productionOrderId)
  },

  /**
   * NHU CẦU MỘT LỆNH, ĐỐI CHIẾU VỚI KHO (sổ §4.1).
   *
   * Khác `lsxNeeds` ở đúng một điều, và đó là cả vấn đề: bản cũ nói "còn phải
   * cấp 40 cây" mà KHÔNG nói kho có 40 cây không. Người đứng ở quầy cầm con
   * số đó đi ra kệ rồi mới biết là không có — và không biết vì sao không có.
   *
   * Ghép ba nguồn:
   *   ① định mức còn phải cấp (`smartLsxNeeds`)
   *   ② tồn theo BA RỔ (`qty_ok` / `qty_qc` / `qty_blocked`, từ 0194)
   *   ③ phần đã hứa cho các lệnh KHÁC (`reservedByOtherLsx`)
   *
   * Luật phân loại nằm ở `lib/cap-vat-tu.ts` — thuần và có test, vì đây là
   * chỗ dễ sai theo cách chỉ lộ ra khi tổ bên kia ra lấy hàng không còn.
   */
  async lsxNeedsWithStock(
    user: User,
    productionOrderId: string,
  ): Promise<
    (LsxNeed & KetQuaCap & { qty_ok: number; qty_qc: number; qty_blocked: number })[]
  > {
    if (!(await canViewWarehouse(user))) throw Forbidden()
    const needs = await smartLsxNeeds(productionOrderId)
    if (needs.length === 0) return []

    const matIds = needs.map((n) => n.material_id)
    const [rows, reserved] = await Promise.all([
      stockRepo.page({ bucket: 'all', ids: matIds, page: 1, page_size: matIds.length }),
      reservedByOtherLsx([productionOrderId], matIds),
    ])
    const byId = new Map(rows.rows.map((r) => [r.material_id, r]))

    return needs.map((n) => {
      const s = byId.get(n.material_id)
      const qty_ok = s?.qty_ok ?? 0
      const qty_qc = s?.qty_qc ?? 0
      const qty_blocked = s?.qty_blocked ?? 0
      const kq = phanLoaiDong({
        conPhaiCap: n.qty_remaining,
        dungDuoc: qty_ok,
        choKiem: qty_qc,
        dangKhoa: qty_blocked,
        giuChoLenhKhac: reserved.get(n.material_id) ?? 0,
      })
      return { ...n, ...kq, qty_ok, qty_qc, qty_blocked }
    })
  },

  /** Dữ liệu cho form nhập theo đơn: PO đang mở + dòng còn thiếu (FR-WMS-02). */
  async poOptions(user: User) {
    if (!(await canViewWarehouse(user))) throw Forbidden()
    return supplyRepo.listOpenPos()
  },

  async poLines(user: User, poId: string) {
    if (!(await canViewWarehouse(user))) throw Forbidden()
    return supplyRepo.lineStatus(poId)
  },

  /** PO trả hàng NCC được (⑤): đã có hàng về (partial/received) — form phiếu trả. */
  async poReturnOptions(user: User) {
    if (!(await canViewWarehouse(user))) throw Forbidden()
    return supplyRepo.listReturnablePos()
  },

  /**
   * ĐÃ CẤP còn lại (net) của một LSX — prefill form HOÀN KHO (K2): xưởng trả
   * thừa thì chỉ trả được thứ đã lĩnh, tối đa bằng phần đã lĩnh chưa hoàn.
   */
  async lsxIssuedForReturn(
    user: User,
    productionOrderId: string,
  ): Promise<
    { material_id: string; code: string; name: string; unit: string; issued: number }[]
  > {
    if (!(await canViewWarehouse(user))) throw Forbidden()
    const issued = await issuedByLsx(productionOrderId)
    const out: {
      material_id: string
      code: string
      name: string
      unit: string
      issued: number
    }[] = []
    for (const [matId, qty] of issued) {
      if (qty <= 1e-9) continue // đã hoàn hết / chưa từng lĩnh
      const mat = await materialsRepo.findById(matId)
      out.push({
        material_id: matId,
        code: mat?.code ?? '?',
        name: mat?.name ?? '?',
        unit: mat?.unit ?? '',
        issued: qty,
      })
    }
    return out.sort((a, b) => a.code.localeCompare(b.code, 'vi'))
  },

  /**
   * Lập PHIẾU NHẬP nhiều dòng (PNK — FR-WMS-02/03/04, BR-08/10).
   * Theo PO: gắn po_line_id từng dòng, sau ghi tính lại trạng thái PO
   * (partial/received) từ view sổ cái. Mua ngoài: ref_type 'external'.
   * HOÀN KHO TỪ LSX (K2): xưởng dùng không hết trả về — production_order_id
   * gắn từng movement, ref 'lsx'; issuedByLsx (net) tự trừ "đã cấp".
   */
  async createReceiptDoc(
    user: User,
    input: {
      po_id?: string | null
      /** Nhận cho ĐỢT GIAO nào (0153) — null = không theo đợt (flow cũ). */
      shipment_id?: string | null
      /** HOÀN KHO từ LSX (K2) — loại trừ với po_id. */
      production_order_id?: string | null
      /** HOÀN KHO từ TỔ, không gắn lệnh (05/12/2026) — mã N3, loại trừ với po_id / lệnh. */
      hoan_kho?: boolean
      /** Nơi trả khi hoàn kho (0311). */
      recipient_id?: string | null
      counterparty?: string | null
      /** Vì sao có phiếu này — chỉ ghi cho phiếu MUA NGOÀI (A2). */
      reason?: string | null
      /** Số phiếu giao / hoá đơn NCC (K3) — đối chiếu 3 chiều. */
      supplier_doc_no?: string | null
      /** Ngày chứng từ (K3) — hàng về chiều tối, sáng sau mới nhập máy. */
      doc_date?: string | null
      /** Lý do nhập lùi quá 7 ngày (schema đã bắt) — ghép vào ghi chú phiếu. */
      backdate_reason?: string | null
      /** Phiếu này lập lại phiếu nhập nào (đã đảo) — được giữ ngày cũ. */
      fix_of_doc_id?: string | null
      note?: string | null
      /** Xác nhận vẫn nhập dù vượt số còn thiếu của đơn (kèm lý do). */
      allow_over?: boolean
      over_reason?: string | null
      /** Phần dư NCC không tính tiền → tách dòng giá 0 (lib/kho-nhan-du). */
      over_free?: boolean
      /** Nhận dư theo từng dòng (lib/kho-doi-chieu) — có mục là ngầm allow_over. */
      over_lines?: { po_line_id: string; free: boolean; reason: string }[]
      /**
       * NHẬP HÀNG KHO TỰ MUA theo đề nghị (0238 · Đ3). CHỈ gọi nội bộ từ
       * `deNghiService.nhapKho` — zod của route nhập không có trường này, nên
       * gọi thẳng API không gắn được (và không tự khai được đơn giá).
       */
      purchase_request_id?: string | null
      lines: {
        material_id: string
        qty: number
        /** Đơn giá thật của dòng mua theo đề nghị (0238) — dòng PO lấy giá từ đơn. */
        unit_cost?: number | null
        /** Dòng đề nghị mua dòng sổ này nhập cho (0238). */
        purchase_request_line_id?: string | null
        qty_rejected?: number
        qc_status?: 'pass' | 'partial' | 'fail' | null
        po_line_id?: string | null
        shelf_location?: string | null
        note?: string | null
        /**
         * Trạng thái của lượng (0194). Bỏ trống = 'ok'.
         *
         * 'blocked' BẮT BUỘC kèm `note`: lý do đi theo lô suốt đời nó và là thứ
         * Cung ứng đọc để quyết trả NCC hay nhận giá giảm. "blocked" trần thì
         * không quyết được gì.
         */
        stock_status?: StockStatus
        /**
         * Khu/kệ hàng vào (0193). Bỏ trống thì service tự chọn theo trạng thái:
         * khoá → kệ hàng khoá, còn lại → khu tiếp nhận (rồi đi qua bước Cất).
         * Khai thẳng kệ thật = nhận một bước, bỏ qua bước cất.
         */
        bin_id?: string | null
        /** Kg cân thực — bắt buộc với dòng nhôm / thép trả tiền theo kg. */
        qty2_actual?: number | null
        /** Mã KHÔNG có trong đơn trên phiếu theo đơn (B2) — kèm sự cố cho Cung ứng. */
        ngoai_don?: NgoaiDonLoai | null
      }[]
      /** Lệch ghi trên dòng (B3) — mỗi mục thành một sự cố trên đơn. */
      lech?: { po_line_id: string; loai: LechLoai; qty: number; ghi_chu?: string }[]
    },
  ): Promise<{
    id: string
    code: string
    po_status: string | null
    /** Tồn SAU KHI ghi phiếu, đúng những vật tư vừa nhập. */
    stock_after: {
      material_id: string
      code: string
      name: string
      unit: string
      on_hand: number
      received: number
    }[]
  }> {
    await assertAction(user, 'warehouse.stock.write')
    if (input.po_id && input.production_order_id) {
      throw BadRequest(
        'Một phiếu hoặc nhận từ NCC (theo PO) hoặc hoàn kho từ LSX — không trộn',
      )
    }
    if (input.hoan_kho) {
      if (input.po_id || input.production_order_id)
        throw BadRequest('Hoàn kho từ tổ không gắn đơn đặt / lệnh sản xuất')
      if (!input.counterparty?.trim()) throw BadRequest('Hoàn kho phải ghi tổ trả')
      if (input.lines.some((l) => l.po_line_id))
        throw BadRequest('Phiếu hoàn kho không gắn dòng đơn đặt NCC')
      if (input.lines.some((l) => (l.qty_rejected ?? 0) > 0))
        throw BadRequest('Hoàn kho không có khái niệm QC loại — hàng lỗi xử ở xưởng')
    }
    /*
     * NHẬN NGOÀI ĐƠN PHẢI CÓ GIÁ (30/11/2026, chủ dự án: "phiếu nhập kho cũng phải có
     * điền giá … để biết giá trị tồn của từng vật tư"). Lý do có trả tiền (mua lẻ,
     * khác — `batGia`) thì MỌI dòng phải có đơn giá > 0; chặn cả ở đây vì gọi thẳng
     * API bỏ qua được form. Phiếu lập lại (`fix_of_doc_id`) và nhập theo đề nghị có
     * đường giá riêng nên không xét. Dòng theo đơn mua thì giá lấy từ đơn (dưới).
     */
    const ngoaiDon =
      !input.po_id && !input.production_order_id && !input.purchase_request_id
    if (ngoaiDon && !input.fix_of_doc_id && batGiaTheoNhan(input.reason)) {
      const i = input.lines.findIndex((l) => !(Number(l.unit_cost) > 0))
      if (i >= 0)
        throw BadRequest(
          `Dòng ${i + 1}: lý do "${input.reason}" phải có đơn giá — điền giá rồi ghi sổ`,
        )
    }
    /*
     * LẬP LẠI PHIẾU ĐỂ SỬA (05/10/2026): schema miễn giới hạn lùi ngày khi có
     * `fix_of_doc_id` — cửa đó chỉ mở cho đúng ca phiếu cũ CÓ THẬT, ĐÃ ĐẢO;
     * giữ ĐÚNG ngày của nó thì miễn giới hạn, đổi ngày thì luật thường. Không thì ai cũng gắn một id bất kỳ để
     * ghi lùi ngày tuỳ ý.
     */
    let ngayPhieuCu: string | null = null
    if (input.fix_of_doc_id) {
      const cu = await docsRepo.findById(input.fix_of_doc_id)
      if (!cu || cu.kind !== 'receipt')
        throw BadRequest('Phiếu cần lập lại không phải phiếu nhập')
      if (!(await docsRepo.findReversalOf(cu.id)))
        throw BadRequest(`Phiếu ${cu.code} chưa đảo — đảo trước rồi mới lập lại`)
      ngayPhieuCu = cu.doc_date
      // Giữ ngày cũ → miễn giới hạn; đổi ngày (sửa ngày sai) → luật thường.
      const kq = kiemNgayChungTu({
        docDate: input.doc_date,
        today: todayVn(),
        lyDo: input.backdate_reason,
        ngayPhieuCu: cu.doc_date,
      })
      if (kq.muc !== 'ok') throw BadRequest(kq.message)
    }
    const luiNgay =
      input.doc_date && !giuNgayPhieuCu(input.doc_date, ngayPhieuCu)
        ? soNgayLui(input.doc_date, todayVn())
        : 0
    const ghiChuLui =
      luiNgay > LUI_TU_DO && input.backdate_reason?.trim()
        ? ghiChuLuiNgay(luiNgay, input.backdate_reason)
        : null
    /*
     * HOÀN KHO TỪ LSX (K2): xưởng lĩnh 100 dùng 95 trả 5. Guard: LSX phải đã
     * qua cổng ký (kể cả 'completed' — SX xong mới gom trả thừa là chuyện
     * thường); mỗi vật tư trả ≤ phần ĐÃ CẤP còn lại (net) — trả thứ chưa từng
     * lĩnh là nhập nhầm nguồn, chặn từ cửa.
     */
    if (input.production_order_id) {
      const lsx = await productionRepo.findById(input.production_order_id)
      if (!lsx) throw NotFound('LSX không tồn tại')
      if (!['approved', 'in_progress', 'completed'].includes(lsx.status)) {
        throw BadRequest(`LSX ${lsx.code} chưa qua duyệt / đã huỷ — không có gì để hoàn`)
      }
      if (input.lines.some((l) => l.po_line_id)) {
        throw BadRequest('Phiếu hoàn kho không gắn dòng đơn đặt NCC')
      }
      if (input.lines.some((l) => (l.qty_rejected ?? 0) > 0)) {
        throw BadRequest('Hoàn kho không có khái niệm QC loại — hàng lỗi xử ở xưởng')
      }
      const issued = await issuedByLsx(input.production_order_id)
      const back = new Map<string, number>()
      for (const l of input.lines) {
        back.set(l.material_id, (back.get(l.material_id) ?? 0) + l.qty)
      }
      for (const [matId, qty] of back) {
        const remain = issued.get(matId) ?? 0
        if (qty - remain > 1e-6) {
          const mat = await materialsRepo.findById(matId)
          throw BadRequest(
            `"${mat?.name ?? matId}": hoàn ${qty} nhưng lệnh chỉ còn ghi đã cấp ${remain}`,
          )
        }
      }
    }

    /*
     * ĐỢT GIAO (0153): đợt phải thuộc đúng PO và còn nhận được. Đợt 'received'
     * / 'cancelled' không nhận thêm — nhận bù thì Cung ứng khai đợt mới, để mỗi
     * đợt đối chiếu được trọn vẹn "NCC hứa X, giao Y".
     */
    let shipment: Awaited<ReturnType<typeof poShipmentsRepo.findById>> = null
    if (input.shipment_id) {
      shipment = await poShipmentsRepo.findById(input.shipment_id)
      if (!shipment) throw NotFound('Đợt giao không tồn tại')
      if (shipment.po_id !== input.po_id) {
        throw BadRequest('Đợt giao không thuộc đơn đặt đang chọn')
      }
      if (shipment.status !== 'planned' && shipment.status !== 'arrived') {
        throw BadRequest('Đợt này đã nhận xong / đã huỷ — chọn đợt khác hoặc bỏ chọn đợt')
      }
    }
    const matIds = [...new Set(input.lines.map((l) => l.material_id))]
    /** material_id → tên nhóm, để biết nhóm nào phải qua kiểm (0194 §4.4). */
    const groupOf = new Map<string, string | null>()
    /** Mã · tên · ĐVT — câu sự cố lệch / ngoài đơn nêu đúng hàng nào (B2/B3). */
    const matInfo = new Map<
      string,
      { code: string | null; name: string; unit: string | null }
    >()
    for (const id of matIds) {
      const mat = await materialsRepo.findById(id)
      if (!mat) throw NotFound('Vật tư không tồn tại')
      if (!mat.is_active) throw BadRequest(`Vật tư "${mat.name}" đã ngừng sử dụng`)
      groupOf.set(id, mat.group_name ?? null)
      matInfo.set(id, { code: mat.code ?? null, name: mat.name, unit: mat.unit ?? null })
    }
    if (input.po_id && input.lines.some((l) => !l.po_line_id && !l.ngoai_don)) {
      throw BadRequest('Nhập theo đơn đặt: mỗi dòng phải gắn dòng PO tương ứng')
    }
    /*
     * MÃ NGOÀI ĐƠN (B2 06/12/2026): dòng không gắn dòng đơn nhưng nằm trên phiếu
     * theo đơn — gắn đơn + NCC qua phiếu, Cung ứng thấy qua sự cố đi kèm. Trạng
     * thái do loại quyết, không do người gửi: giao kèm → dùng được; chưa rõ → khoá.
     */
    if (input.lines.some((l) => l.ngoai_don && (l.po_line_id || !input.po_id))) {
      throw BadRequest('Mã ngoài đơn chỉ ghi trên phiếu theo đơn và không gắn dòng đơn')
    }
    for (const l of input.lines) {
      if (l.ngoai_don === 'kem') l.stock_status = 'ok'
      if (l.ngoai_don === 'cho') {
        l.stock_status = 'blocked'
        if (!l.note?.trim()) l.note = MAC_DINH_CHO
      }
    }
    // Mua ngoài mà vẫn kèm po_line_id: view đối chiếu sẽ ghi có cho một PO nào
    // đó, nhưng không ai tính lại trạng thái của PO ấy — sổ lệch trong im lặng.
    // Chặn thẳng thay vì âm thầm bỏ qua.
    if (!input.po_id && input.lines.some((l) => l.po_line_id)) {
      throw BadRequest(
        'Phiếu mua ngoài không được gắn dòng đơn đặt — chọn PO ở ô "Nguồn nhập"',
      )
    }
    // Guard trạng thái PO (vòng đời theo thực tế): UI chỉ liệt kê PO mở, nhưng
    // API phải tự chặn — PO chưa duyệt / đã huỷ / đã về đủ không nhận hàng được.
    let po: Awaited<ReturnType<typeof supplyRepo.poStatus>> = null
    /** Dòng vượt-trong-dung-sai (0156): po_line_id → note "[Vượt x%...]". */
    let toleranceNotes = new Map<string, string>()
    /** Phần dư NCC KHÔNG tính tiền (07/12/2026): dòng đơn → lượng dư, tách dòng giá 0. */
    let duKhongTien = new Map<string, number>()
    /** Nhận dư theo dòng (11/12/2026): dòng đơn → lý do, dán vào dòng sổ + ghi chú phiếu. */
    const duTheoDong = new Map((input.over_lines ?? []).map((o) => [o.po_line_id, o]))
    const choVuot = (input.allow_over ?? false) || duTheoDong.size > 0
    let ghiChuVuot: string | null = null
    if (input.po_id) {
      po = await supplyRepo.poStatus(input.po_id)
      if (!po) throw NotFound('Đơn đặt (PO) không tồn tại')
      if (!(RECEIVABLE as readonly string[]).includes(po.status)) {
        throw BadRequest(
          `PO ${po.code} không ở trạng thái nhận hàng được (chưa duyệt, đã huỷ hoặc đã về đủ)`,
        )
      }
      const doiChieu = await assertReceiptLinesMatchPo(
        input.po_id,
        input.lines.filter((l) => !l.ngoai_don),
        choVuot,
      )
      toleranceNotes = doiChieu.notes
      if (duTheoDong.size > 0) {
        // Mỗi dòng dư ngoài dung sai phải có lựa chọn của Kho — thiếu thì chặn, không đoán.
        const thieu = doiChieu.over.find((o) => !duTheoDong.has(o.po_line_id))
        if (thieu)
          throw Conflict(
            `"${thieu.material_name}" nhận dư nhưng chưa chọn tính tiền / lý do — mở lại hộp Đối chiếu`,
            'OVER_RECEIPT',
          )
        duKhongTien = new Map(
          doiChieu.over
            .filter((o) => duTheoDong.get(o.po_line_id)!.free)
            .map((o) => [o.po_line_id, o.qty_received - Math.max(0, o.qty_missing)]),
        )
        const maCua = new Map(doiChieu.lines.map((l) => [l.id, l.material_code ?? l.material_name])) // prettier-ignore
        ghiChuVuot = ghiChuNhanVuot(
          doiChieu.over.map((o) => {
            const d = duTheoDong.get(o.po_line_id)!
            return { ma: maCua.get(o.po_line_id) ?? o.material_name, reason: d.reason, free: d.free } // prettier-ignore
          }),
        )
      } else if (input.allow_over && input.over_free)
        duKhongTien = new Map(
          doiChieu.over.map((o) => [
            o.po_line_id,
            o.qty_received - Math.max(0, o.qty_missing),
          ]),
        )
      if (input.lech?.length) {
        const cuaDon = new Set(
          (await supplyRepo.lineStatus(input.po_id)).map((l) => l.id),
        )
        if (input.lech.some((x) => !cuaDon.has(x.po_line_id)))
          throw BadRequest('Có dòng lệch không thuộc đơn này — tải lại phiếu rồi ghi lại')
      }
      // Kg cân thực KHÔNG bắt buộc (02/10/2026 — xem lib/can-kg): có thì ghi qty2_actual.
      await chanDonViDon(input.lines)
    }

    /*
     * HÀNG KHOÁ PHẢI CÓ LÝ DO — chặn ở service, không chỉ ở form.
     *
     * Đây là chỗ vá lối mòn ⑤ của `docs/thiet-ke-kho.md`: trước 0194 hàng sai
     * quy cách hoặc bị từ chối ngoài hệ thống (biến mất khỏi sổ trong khi nằm
     * thật ngoài sân), hoặc bị nhận bừa vào tồn dùng được. Nay nó VÀO SỔ ở
     * trạng thái khoá — đếm được, có tuổi, có người phải quyết.
     */
    const noReason = input.lines.filter(
      (l) => l.stock_status === 'blocked' && !l.note?.trim(),
    )
    if (noReason.length > 0) {
      throw BadRequest(
        `Dòng khoá phải ghi lý do: ${noReason.map((l) => l.material_id).join(', ')}`,
      )
    }

    const [code, warehouseId] = await Promise.all([
      docsRepo.nextCode('PNK'),
      warehousesRepo.mainId(),
    ])

    /*
     * KHU MẶC ĐỊNH tra theo LOẠI, không theo mã. Mã khu là nhãn người đọc và
     * đổi được; loại là hợp đồng của hệ thống (xem `binsRepo.byKind`).
     *
     * Thiếu khu ảo thì KHÔNG chặn nhận hàng — `bin_id` để null và dòng sổ vẫn
     * đúng về lượng. Chặn cả luồng nhận hàng vì thiếu một dòng danh mục là đổi
     * một thiếu sót thành một sự cố.
     */
    const needBins =
      input.lines.some((l) => !l.bin_id) &&
      (await Promise.all([
        binsRepo.byKind(warehouseId, 'receiving'),
        binsRepo.byKind(warehouseId, 'blocked'),
      ]))
    const [recvBin, blockedBin] = needBins || [null, null]
    const binFor = (l: { bin_id?: string | null; stock_status?: StockStatus }) =>
      l.bin_id ?? (l.stock_status === 'blocked' ? blockedBin?.id : recvBin?.id) ?? null

    /*
     * TRẠNG THÁI MẶC ĐỊNH theo cờ "cần kiểm" của NHÓM (0194, sổ §4.4).
     *
     * Chỉ áp cho dòng NGƯỜI DÙNG KHÔNG KHAI: khai rồi thì ý người nhận thắng
     * cờ cấu hình — họ đang đứng trước lô hàng, cờ thì không.
     *
     * Không nhóm nào bật (mặc định hôm nay) thì tập rỗng và mọi dòng vào 'ok',
     * y hệt trước. Một truy vấn danh mục nhỏ mỗi phiếu nhập, không theo dòng.
     */
    const needQc = await inspectionGroups()
    const statusFor = (l: { material_id: string; stock_status?: StockStatus }) =>
      l.stock_status ??
      (needQc.size > 0 && needQc.has(groupOf.get(l.material_id) ?? '') ? 'qc' : 'ok')
    // Ghi vết khi cố ý nhận vượt số còn thiếu — để hậu kiểm đối chiếu với NCC.
    // Lùi ngày (05/10/2026) đứng SAU ghi chú người lập: dấu "Sửa lại PNK-…"
    // phải ở đầu để `suaLaiTu` đọc được.
    const noteGoc = [input.note?.trim(), ghiChuLui].filter(Boolean).join(' · ') || null
    const docNote = ghiChuVuot
      ? [noteGoc, ghiChuVuot].filter(Boolean).join(' · ')
      : input.allow_over
        ? `${noteGoc ? `${noteGoc} · ` : ''}[Nhận vượt] ${input.over_reason ?? ''}${input.over_free ? ' · phần dư NCC không tính tiền' : ''}`.trim()
        : noteGoc
    const doc = await docsRepo.insert({
      code,
      kind: 'receipt',
      counterparty: input.counterparty ?? null,
      recipient_id: input.hoan_kho ? (input.recipient_id ?? null) : null,
      // Nhập THEO ĐƠN thì lý do chính là đơn mua — ghi thêm một câu ở đây là
      // dựng hai nguồn cho một sự thật. Chỉ phiếu mua ngoài mới mang lý do.
      reason: input.po_id ? null : input.reason?.trim() || null,
      note: docNote,
      shipment_id: shipment?.id ?? null,
      supplier_doc_no: input.supplier_doc_no?.trim() || null,
      ...(input.doc_date ? { doc_date: input.doc_date } : {}),
      purchase_request_id: input.purchase_request_id ?? null,
      created_by: user.id,
    })
    /*
     * GIÁ VỐN DÒNG NHẬP — lấy từ chính dòng đơn mua.
     *
     * Thiếu chỗ này thì `unit_cost` để NULL, và hậu quả đi rất xa: giá trị tồn
     * kho bằng 0, công nợ tính theo phiếu nhập bằng 0, cột "phiếu chưa có giá"
     * của màn công nợ phình lên. Đo 11/09/2026: 139/142 movement gắn dòng PO
     * đang không có giá — không phải Kho quên nhập, mà là **chưa ai từng ghi**.
     *
     * Giá QUY VỀ ĐVT ĐẶT HÀNG (`tiền dòng ÷ SL đặt`) chứ không lấy thẳng
     * `unit_price`: dòng nhôm tính theo tổng kg (`price_basis: 'unit2'`) có tiền
     * dòng khác hẳn `qty × đơn giá`. Cùng luật với `lib/invoice-draft.ts`, để
     * phiếu nhập và hoá đơn không ra hai con số cho cùng một dòng.
     *
     * (Migration 0045 có sẵn FIFO `stock_cost_layers` + `fifo_receipt`, nhưng
     * CHƯA được áp lên DB và chưa nơi nào gọi — khi áp thì thay chỗ này bằng
     * lời gọi hàm đó, đừng ghi hai nơi.)
     */
    const costByLine = await poLineUnitCosts(
      input.lines.map((l) => l.po_line_id).filter((v): v is string => !!v),
    )

    await insertMovements(
      tachPhanDu(input.lines, duKhongTien).map((l) => {
        // Vết dung sai (0156) dán vào note dòng — mỗi movement của dòng PO vượt
        // trong ngưỡng đều mang vết, hậu kiểm không phải cộng tay.
        const tol = l.po_line_id ? toleranceNotes.get(l.po_line_id) : undefined
        const ghiChuTol = tol ? `${l.note ? `${l.note} · ` : ''}${tol}` : (l.note ?? null)
        // Lý do dư theo dòng (11/12/2026) — phiếu in đọc lại bằng docLyDoDu.
        const du = l.po_line_id ? duTheoDong.get(l.po_line_id) : undefined
        const ghiChu = du ? ghiChuLyDoDu(ghiChuTol, du.reason) : ghiChuTol
        return {
          material_id: l.material_id,
          direction: 'in' as const,
          qty: l.qty,
          // Dòng mua theo đề nghị (0238): giá thật Kho ghi theo hoá đơn.
          // Phần dư NCC không tính tiền: giá 0 (không để trống — xem lib/kho-nhan-du).
          unit_cost: l.du_khong_tien
            ? 0
            : l.po_line_id
              ? (costByLine.get(l.po_line_id) ?? null)
              : l.purchase_request_line_id
                ? (l.unit_cost ?? null)
                : // NCC giao kèm không tính tiền (06/12/2026): giá 0, KHÔNG để trống —
                  // trống thì bình quân bỏ qua lượng này và định giá nó theo giá mua.
                  l.ngoai_don === 'kem'
                  ? 0
                  : // Ngoài đơn (30/11/2026): giá Kho ghi theo hoá đơn lẻ; hoàn kho LSX không giá.
                    ngoaiDon && l.unit_cost != null && l.unit_cost > 0
                    ? l.unit_cost
                    : null,
          purchase_request_line_id: l.purchase_request_line_id ?? null,
          qty_rejected: l.qty_rejected ?? 0,
          qc_status: l.qc_status ?? null,
          // 'lsx' = HOÀN KHO (K2) — issuedByLsx net trừ lại "đã cấp" của lệnh.
          ref_type: l.po_line_id ? 'po' : input.production_order_id ? 'lsx' : 'external',
          /*
           * Mã lý do (0197) suy từ CHÍNH dòng đó, cùng luật với `ref_type`
           * ngay trên. Thực tế hai guard phía trên bắt cả phiếu đồng nhất —
           * có `po_id` thì mọi dòng gắn PO, không thì không dòng nào — nên
           * hôm nay mọi dòng của một phiếu ra cùng một mã. Viết theo dòng vẫn
           * đúng hơn viết theo phiếu: nếu sau này nới guard cho nhận gộp một
           * chuyến xe, chỗ này không phải sửa.
           */
          reason_code: l.po_line_id
            ? 'N1'
            : input.production_order_id || input.hoan_kho
              ? 'N3'
              : 'N2',
          shelf_location: l.shelf_location ?? null,
          note: l.du_khong_tien ? ghiChuDuKhongTien(ghiChu) : ghiChu,
          created_by: user.id,
          doc_id: doc.id,
          warehouse_id: warehouseId,
          stock_status: statusFor(l),
          bin_id: binFor(l),
          po_line_id: l.po_line_id ?? null,
          production_order_id: input.production_order_id ?? null,
          qty2_actual: l.qty2_actual ?? null,
        }
      }),
    )

    let poStatus: string | null = null
    if (input.po_id) {
      poStatus = await supplyRepo.refreshStatusFromReceipts(input.po_id)
      await ghiSuCoLechNhan(user.id, input.po_id, doc.code, input, matInfo)
      await dongSuCoKhiVeDu(user.id, input.po_id, doc.code, input.lines)
    }

    /*
     * CHỐT ĐỢT: tính lại MỌI đợt của đơn từ số nhận CỘNG DỒN (27/09/2026 —
     * po-shipments.sync). Bản 0153 chỉ so riêng phiếu này với đợt nó nối: đợt
     * nhận bằng hai phiếu kẹt 'arrived' mãi, nhận dư đợt 1 không lấp đợt 2, và
     * phiếu KHÔNG nối đợt (hàng gấp) chẳng đóng đợt nào. "Thực nhận" vẫn tính
     * cả QC loại (qty_received của supply_po_line_status). Trạng thái PO vẫn
     * 100% do refreshStatusFromReceipts ở trên — BR-08 không đổi một ly.
     */
    if (input.po_id) await syncShipmentsFromReceipts(input.po_id)

    // Người NHẬN tin hàng về: admin/quản lý + NGƯỜI PHỤ TRÁCH đơn (0128). Trước
    // đây chỉ bắn cho admin/manager — người đang ngồi đợi đúng lô hàng này lại
    // là người duy nhất không được báo.
    const managers = (await usersRepo.list()).filter(
      (u) => (u.role === 'admin' || u.role === 'manager') && u.id !== user.id,
    )
    const notifyIds = new Set(managers.map((m) => m.id))
    const ownerId = po?.assigned_to ?? po?.created_by ?? null
    if (ownerId && ownerId !== user.id) notifyIds.add(ownerId)
    await emit({
      name: 'warehouse.receipt.created',
      doc_id: doc.id,
      code: doc.code,
      po_code: po?.code ?? null,
      created_by: user.id,
      notify_ids: [...notifyIds],
    })
    /*
      ĐỌC LẠI TỒN SAU KHI GHI — để màn lập phiếu TRẢ LỜI ĐƯỢC câu người giữ kho
      hỏi ngay sau khi bấm: "tồn đã cộng vào chưa?".

      Trước đây route chỉ trả mã phiếu, nên giao diện báo "Đã lập PNK-…" rồi
      thôi. Người dùng không có cách nào biết số đã vào sổ trừ khi tự đi mở màn
      Tồn kho tra từng mã — và vì `warehouse_stock` là VIEW cộng từ phiếu, họ
      cũng không có lý do gì để tin là nó tự cộng (chủ dự án hỏi đúng câu này
      ngày 15/09/2026).

      Đọc SAU khi `insertMovements` xong nên con số này là tồn thật, không phải
      số mình tự cộng nhẩm rồi đoán — nếu view có sai thì nó hiện ra ở đây chứ
      không im lặng.
    */
    const idsNhap = [...new Set(input.lines.map((l) => l.material_id))]
    const nhan = new Map<string, number>()
    for (const l of input.lines) {
      nhan.set(l.material_id, (nhan.get(l.material_id) ?? 0) + l.qty)
    }
    const ton = await stockInfoMany(idsNhap)
    const stock_after = ton.map((r) => ({
      material_id: r.material_id,
      code: r.code,
      name: r.name,
      unit: r.unit,
      on_hand: r.on_hand,
      received: nhan.get(r.material_id) ?? 0,
    }))

    return { id: doc.id, code: doc.code, po_status: poStatus, stock_after }
  },

  /**
   * Lập PHIẾU XUẤT nhiều dòng (PXK — FR-WMS-05/06, BR-09).
   * Guard tồn từng vật tư; sau xuất kiểm tồn min → emit cảnh báo (FR-WMS-08).
   */
  async createIssueDoc(
    user: User,
    input: {
      kind: 'lsx' | 'daily'
      production_order_id?: string | null
      counterparty?: string | null
      /** Tổ NHẬN vật tư (0194) — trỏ `departments`, cùng khái niệm với LSX job. */
      team_department_id?: string | null
      /** Nơi nhận (0311) — danh mục . */
      recipient_id?: string | null
      /**
       * MÃ LÝ DO XUẤT. Hai bộ mã đang cùng tồn tại sau lần gộp 16/09/2026 —
       * `lib/ly-do-xuat.ts` (0195) và `lib/kho-ma-ly-do.ts` (0197); zod ở
       * biên nhận cả hai, xem ghi chú đầu `warehouse.schema.ts`. Xuất theo
       * lệnh không cần khai: nó luôn là mã "cấp cho sản xuất".
       */
      reason_code?: string | null
      reason?: string | null
      /** Ngày chứng từ (K3) — xuất chiều tối, sáng sau mới nhập máy. */
      doc_date?: string | null
      note?: string | null
      /** Xác nhận vẫn xuất dù lấn phần đang giữ cho LSX khác (kèm lý do). */
      override_reserved?: boolean
      override_reason?: string | null
      lines: {
        material_id: string
        qty: number
        shelf_location?: string | null
        note?: string | null
        /** Đơn vị người gõ khi khác ĐVT kho (0316) — kèm `so_dv`. */
        dv?: string | null
        so_dv?: number | null
      }[]
    },
  ): Promise<{ id: string; code: string }> {
    await assertAction(user, 'warehouse.stock.write')
    const goTheoDv = await kiemDonViGo(input.lines)
    if (input.kind === 'lsx') {
      if (!input.production_order_id) {
        throw BadRequest('BR-09: xuất theo LSX phải gắn LSX')
      }
      // Guard trạng thái LSX (vòng đời theo thực tế): xuất cho LSX đã duyệt /
      // đang sản xuất / đã xong (ghi bù — `LSX_XUAT_DUOC`); chặn chưa duyệt, bị
      // từ chối, đã huỷ.
      const lsx = await productionRepo.findById(input.production_order_id)
      if (!lsx) throw NotFound('LSX không tồn tại')
      if (!(LSX_XUAT_DUOC as readonly string[]).includes(lsx.status)) {
        throw BadRequest(
          `LSX ${lsx.code} không ở trạng thái xuất vật tư được — chỉ xuất cho LSX đã duyệt, đang sản xuất hoặc đã xong (ghi bù)`,
        )
      }
    }

    const need = new Map<string, number>()
    for (const l of input.lines) {
      need.set(l.material_id, (need.get(l.material_id) ?? 0) + l.qty)
    }
    const onHand = await onHandMany([...need.keys()])
    for (const [matId, qty] of need) {
      const have = onHand.get(matId) ?? 0
      if (qty > have) {
        const mat = await materialsRepo.findById(matId)
        throw BadRequest(
          `Không đủ tồn để xuất "${mat?.name ?? matId}": cần ${qty}, còn ${have}`,
        )
      }
    }

    // ── Guard KHẢ DỤNG (bước 2 Kho) ─────────────────────────────────────────
    // Tồn thực tế có thể đang GIỮ cho LSX khác đã cam kết — lấn vào đó là lấy
    // vật tư của xưởng khác. Mặc định chặn 409 RESERVED_CONFLICT; người dùng
    // xác nhận thì gửi lại kèm lý do (ghi vào ghi chú phiếu để hậu kiểm).
    // Xuất cho LSX X: phần giữ của CHÍNH X không tính là bị chiếm.
    if (!input.override_reserved) {
      const reserved = await reservedByCommittedLsx(
        input.kind === 'lsx' && input.production_order_id
          ? [input.production_order_id]
          : [],
      )
      const clashes: { matId: string; qty: number; avail: number; res: number }[] = []
      for (const [matId, qty] of need) {
        const have = onHand.get(matId) ?? 0
        const res = reserved.get(matId) ?? 0
        const avail = have - res
        if (qty > avail) clashes.push({ matId, qty, avail, res })
      }
      if (clashes.length > 0) {
        const named = await Promise.all(
          clashes.map(async (c) => {
            const mat = await materialsRepo.findById(c.matId)
            return `"${mat?.name ?? c.matId}": cần ${c.qty}, khả dụng ${c.avail} (đang giữ ${c.res})`
          }),
        )
        throw Conflict(
          `Vượt tồn khả dụng — phần này đang giữ cho LSX khác: ${named.join('; ')}`,
          'RESERVED_CONFLICT',
        )
      }
    }

    const [code, warehouseId] = await Promise.all([
      docsRepo.nextCode('PXK'),
      warehousesRepo.mainId(),
    ])
    // Ghi vết khi cố ý xuất lấn phần đang giữ — để hậu kiểm ai lấy của ai.
    const note = input.override_reserved
      ? `${input.note ? `${input.note} · ` : ''}[Vượt khả dụng] ${input.override_reason ?? ''}`.trim()
      : (input.note ?? null)
    const doc = await docsRepo.insert({
      code,
      kind: 'issue',
      counterparty: input.counterparty ?? null,
      team_department_id: input.team_department_id ?? null,
      recipient_id: input.recipient_id ?? null,
      reason_code: input.reason_code ?? null,
      reason: input.reason ?? null,
      note,
      ...(input.doc_date ? { doc_date: input.doc_date } : {}),
      created_by: user.id,
    })
    await insertMovements(
      input.lines.map((l) => ({
        material_id: l.material_id,
        direction: 'out' as const,
        qty: l.qty,
        ref_type: input.kind,
        /*
         * Xuất theo LỆNH suy chắc chắn là X1 — đối ứng lệnh đã có, không đoán
         * gì. Xuất LẺ thì KHÔNG suy: "daily" chỉ nói xuất ngoài lệnh, không nói
         * xuất cho việc gì (sửa máy? làm mẫu? huỷ?), và mỗi mã đi về một đầu
         * chi phí khác nhau. Để null cho tới khi màn soạn phiếu có ô chọn —
         * cùng lối với `suyMaTuLichSu`: thà thiếu còn hơn bịa số cho kế toán.
         */
        reason_code: input.kind === 'lsx' ? 'X1' : (input.reason_code ?? null),
        shelf_location: l.shelf_location ?? null,
        note: l.note ?? null,
        created_by: user.id,
        doc_id: doc.id,
        warehouse_id: warehouseId,
        production_order_id:
          input.kind === 'lsx' ? (input.production_order_id ?? null) : null,
        ...goTheoDv(l),
      })),
    )

    const after = await stockInfoMany([...need.keys()])
    // DƯỚI MỨC đo trên hàng DÙNG ĐƯỢC (0198) — cùng công thức với view và
    // cron quét sáng; ba nơi lệch nhau là ba tập vật tư khác nhau.
    const lows = after.filter((r) => r.qty_ok < r.min_stock && r.min_stock > 0)
    await notifyLowStock(user, lows)
    return { id: doc.id, code: doc.code }
  },

  /**
   * Lập PHIẾU KIỂM KÊ (KK — 0077, vòng duyệt 0157): server đọc lại tồn sổ từng
   * vật tư (không tin client), lưu biên bản đầy đủ ở trạng thái CHỜ DUYỆT —
   * tồn CHƯA đổi một gam nào. Quản lý Kho duyệt (`approveStocktake`) mới sinh
   * movement 'adjust'; từ chối thì biên bản đóng. system_qty trên dòng là
   * snapshot LÚC ĐẾM — để màn duyệt đối chiếu, không phải số sẽ áp.
   */
  async createStocktakeDoc(
    user: User,
    input: {
      reason?: string | null
      note?: string | null
      lines: { material_id: string; counted_qty: number; note?: string | null }[]
    },
  ): Promise<{ id: string; code: string; diff_count: number }> {
    await assertAction(user, 'warehouse.stock.write')
    const matIds = input.lines.map((l) => l.material_id)
    for (const id of matIds) {
      const mat = await materialsRepo.findById(id)
      if (!mat) throw NotFound('Vật tư không tồn tại')
    }
    // Tồn sổ tại thời điểm ĐẾM — vật tư chưa từng có movement thì coi là 0.
    const systemQty = await onHandMany(matIds)

    const code = await docsRepo.nextCode('KK')
    const doc = await docsRepo.insert({
      code,
      kind: 'stocktake',
      reason: input.reason ?? null,
      note: input.note ?? null,
      status: 'pending',
      created_by: user.id,
    })

    const lines = input.lines.map((l) => {
      const system = systemQty.get(l.material_id) ?? 0
      return { ...l, system_qty: system, diff: l.counted_qty - system }
    })
    await stocktakeRepo.insertLines(
      lines.map((l) => ({
        doc_id: doc.id,
        material_id: l.material_id,
        system_qty: l.system_qty,
        counted_qty: l.counted_qty,
        diff: l.diff,
        note: l.note ?? null,
      })),
    )

    // Báo người có quyền duyệt — không notify thì biên bản nằm chờ vô danh.
    await notifyStocktake(user, doc.code, 'created')
    const diffs = lines.filter((l) => l.diff !== 0)
    return { id: doc.id, code: doc.code, diff_count: diffs.length }
  },

  /**
   * DUYỆT KIỂM KÊ (0157): áp số đếm như SỰ THẬT TUYỆT ĐỐI — chênh áp = số đếm −
   * tồn HIỆN TẠI (không phải snapshot lúc đếm: tồn có thể đã trôi vì phiếu
   * nhập/xuất chen giữa; áp theo snapshot là ghi đè các phiếu đó). Chặn TỰ DUYỆT
   * biên bản mình lập (trừ admin) — hai con dấu là nghĩa của vòng duyệt.
   */
  async approveStocktake(
    user: User,
    docId: string,
  ): Promise<{ code: string; applied: number }> {
    await assertAction(user, 'warehouse.stocktake.approve')
    const doc = await docsRepo.findById(docId)
    if (!doc) throw NotFound('Biên bản không tồn tại')
    if (doc.kind !== 'stocktake') throw BadRequest('Chỉ biên bản kiểm kê có vòng duyệt')
    if (doc.status !== 'pending') {
      throw BadRequest(
        doc.status === 'posted' ? 'Biên bản đã áp sổ rồi' : 'Biên bản đã bị từ chối',
      )
    }
    if (user.role !== 'admin' && doc.created_by === user.id) {
      throw Forbidden('Không tự duyệt biên bản mình lập — nhờ quản lý Kho khác')
    }

    const lines = await stocktakeRepo.listByDoc(docId)
    const matIds = [...new Set(lines.map((l) => l.material_id))]
    const [current, warehouseId] = await Promise.all([
      onHandMany(matIds),
      warehousesRepo.mainId(),
    ])
    const adjusts = lines
      .map((l) => {
        const now = current.get(l.material_id) ?? 0
        return { ...l, now, apply: l.counted_qty - now }
      })
      .filter((l) => Math.abs(l.apply) > 1e-9)
    if (adjusts.length > 0) {
      await insertMovements(
        adjusts.map((l) => ({
          material_id: l.material_id,
          direction: l.apply > 0 ? ('in' as const) : ('out' as const),
          qty: Math.abs(l.apply),
          ref_type: 'adjust',
          // N4/X5 — hai mã DUY NHẤT của kiểm kê, và cả hai đều cần duyệt. Đây
          // là chỗ `ref_type='adjust'` gộp nhiều việc: mã lý do tách được
          // "lệch do đếm" khỏi "sửa sổ bằng tay", `adjust` thì không.
          reason_code: l.apply > 0 ? 'N4' : 'X5',
          note: `Kiểm kê ${doc.code}: đếm ${l.counted_qty}, sổ lúc duyệt ${l.now}${
            l.now !== l.system_qty ? ` (lúc đếm ${l.system_qty})` : ''
          }`,
          created_by: user.id,
          doc_id: doc.id,
          warehouse_id: warehouseId,
        })),
      )
    }
    await docsRepo.patchStatus(docId, {
      status: 'posted',
      approved_by: user.id,
      approved_at: new Date().toISOString(),
    })
    // Điều chỉnh GIẢM có thể kéo tồn xuống dưới mức tối thiểu → cảnh báo như xuất kho.
    if (adjusts.length > 0) {
      const after = await stockInfoMany(adjusts.map((l) => l.material_id))
      await notifyLowStock(
        user,
        after.filter((r) => r.qty_ok < r.min_stock && r.min_stock > 0),
      )
    }
    if (doc.created_by && doc.created_by !== user.id) {
      await notifyStocktake(user, doc.code, 'approved', doc.created_by)
    }
    return { code: doc.code, applied: adjusts.length }
  },

  /** Từ chối biên bản kiểm kê (0157) — bắt lý do, tồn không đụng. */
  async rejectStocktake(user: User, docId: string, reason: string): Promise<void> {
    await assertAction(user, 'warehouse.stocktake.approve')
    const doc = await docsRepo.findById(docId)
    if (!doc) throw NotFound('Biên bản không tồn tại')
    if (doc.kind !== 'stocktake' || doc.status !== 'pending') {
      throw BadRequest('Chỉ từ chối được biên bản kiểm kê đang chờ duyệt')
    }
    if (user.role !== 'admin' && doc.created_by === user.id) {
      throw Forbidden('Không tự xử biên bản mình lập — nhờ quản lý Kho khác')
    }
    if (!reason.trim()) throw BadRequest('Từ chối phải kèm lý do')
    await docsRepo.patchStatus(docId, {
      status: 'rejected',
      approved_by: user.id,
      approved_at: new Date().toISOString(),
      reject_reason: reason.trim(),
    })
    if (doc.created_by && doc.created_by !== user.id) {
      await notifyStocktake(user, doc.code, 'rejected', doc.created_by, reason.trim())
    }
  },

  /**
   * PHIẾU ĐẢO (0161 — plan-kho-nhap-xuat-go-live K1): gõ nhầm 1.000 thay vì
   * 100 thì KHÔNG sửa đè, KHÔNG xoá — lập phiếu ghi NGƯỢC toàn bộ movement của
   * phiếu gốc, kèm lý do. Đảo PNK sinh phiếu kind 'issue' (mã PXK) và ngược
   * lại — đúng bản chất sổ, không thêm kind mới. Movement đảo giữ nguyên
   * po_line_id / production_order_id nên mọi view đối chiếu (tồn,
   * supply_po_line_status BR-08, issuedByLsx net K2) tự đúng, không sửa view.
   *
   * Luật:
   *  - Chỉ phiếu receipt/issue đã posted; mỗi phiếu đảo MỘT lần; phiếu đảo
   *    không đảo tiếp (sai nữa thì lập phiếu thường).
   *  - Phiếu có QC LOẠI (qty_rejected > 0) KHÔNG đảo tự động: phần loại nằm
   *    trong đối chiếu "NCC đã giao" (BR-08) nhưng chưa từng vào tồn — đảo máy
   *    móc là lệch một trong hai sổ. Ca hiếm này xử bằng phiếu trả NCC.
   *  - Đảo PNK mà hàng đã xuất đi (tồn không đủ) → 409 nói rõ thiếu bao nhiêu.
   *  - PNK theo PO: refresh trạng thái đơn (received quay partial), đợt 0153
   *    đã 'received' quay 'arrived'. Notify quản lý Kho + owner đơn.
   */
  /**
   * GHI KG CÂN BỔ SUNG vào phiếu nhập đã ghi sổ (01/10/2026, chủ dự án duyệt).
   *
   * Nhôm / thép trả tiền theo kg cân mà lúc nhận quên cân (đo 01/10: PNK-2026-
   * 0054/0057/0058 đều trống kg). Kg là SỐ ĐO, không tham gia tồn hay giá vốn,
   * nên đây là ngoại lệ hẹp của luật "sổ chỉ cộng thêm" — thay vì bắt đảo phiếu
   * rồi nhập lại. Bắt lý do; vết (trước → sau, ai, lý do) vào Trao đổi của đơn
   * qua event `warehouse.kg.recorded`.
   *
   * Chặn: phiếu phải là phiếu NHẬP đã ghi sổ, chưa bị đảo; dòng phải thuộc
   * phiếu và theo đơn mua (nhập ngoài đơn không có kg thanh toán để đối chiếu).
   */
  async ghiKgCanBoSung(
    user: User,
    docId: string,
    input: { lines: { movement_id: string; qty2_actual: number }[]; reason: string },
  ): Promise<{ updated: number }> {
    await assertAction(user, 'warehouse.stock.write')
    const doc = await docsRepo.findById(docId)
    if (!doc) throw NotFound('Phiếu kho không tồn tại')
    if (doc.kind !== 'receipt' || doc.status !== 'posted')
      throw BadRequest('Chỉ ghi kg cân cho phiếu NHẬP đã ghi sổ')
    if (await docsRepo.findReversalOf(docId))
      throw BadRequest(`Phiếu ${doc.code} đã bị đảo — không ghi kg nữa`)
    const lines = new Map((await docsRepo.listLines(docId)).map((l) => [l.id, l]))
    const sai = input.lines.filter((l) => !lines.get(l.movement_id)?.po_line_id)
    if (sai.length > 0)
      throw BadRequest(
        `${sai.length} dòng không thuộc phiếu ${doc.code} hoặc không theo đơn mua`,
      )
    const lineIds = input.lines.map((l) => lines.get(l.movement_id)!.po_line_id!)
    const [poIds, truoc] = await Promise.all([
      supplyRepo.poIdsByLineIds(lineIds),
      qty2ActualByIds(input.lines.map((l) => l.movement_id)),
    ])
    if (poIds.length !== 1) throw BadRequest('Phiếu nhập phải thuộc đúng một đơn mua')
    await setQty2Actual(
      input.lines.map((l) => ({ id: l.movement_id, qty2_actual: l.qty2_actual })),
    )
    await emit({
      name: 'warehouse.kg.recorded',
      doc_id: docId,
      doc_code: doc.code,
      po_id: poIds[0],
      actor_id: user.id,
      actor_name: user.name ?? user.email,
      reason: input.reason.trim(),
      lines: input.lines.map((l) => {
        const d = lines.get(l.movement_id)!
        return {
          code: d.material_code ?? '—',
          unit: d.material_unit ?? '',
          qty: d.qty,
          before: truoc.get(l.movement_id) ?? null,
          after: l.qty2_actual,
        }
      }),
    })
    return { updated: input.lines.length }
  },

  /**
   * SỬA THÔNG TIN PHIẾU NHẬP ĐÃ GHI SỔ (02/10/2026, phương án B): số phiếu giao
   * NCC, người giao, ghi chú — những ô KHÔNG đổi tồn, không đổi công nợ. Sửa tại
   * chỗ (không cần đảo), bắt lý do; vết trước → sau vào Trao đổi của đơn.
   *
   * KHÔNG cho sửa ngày chứng từ ở đây: ngày quyết định phiếu thuộc kỳ nào — sai
   * ngày thì Sửa phiếu (đảo + lập lại). Dấu "Sửa lại PNK-…" trong ghi chú (nối
   * phiếu lập lại với phiếu cũ) được giữ dù người dùng xoá khỏi ô.
   */
  async suaThongTinPhieu(
    user: User,
    docId: string,
    input: {
      supplier_doc_no?: string | null
      counterparty?: string | null
      note?: string | null
      reason: string
    },
  ): Promise<{ changed: number }> {
    await assertAction(user, 'warehouse.stock.write')
    const doc = await docsRepo.findById(docId)
    if (!doc) throw NotFound('Phiếu kho không tồn tại')
    if (doc.kind !== 'receipt' || doc.status !== 'posted' || doc.reversal_of_doc_id)
      throw BadRequest('Chỉ sửa thông tin phiếu NHẬP đã ghi sổ')
    if (await docsRepo.findReversalOf(docId))
      throw BadRequest(`Phiếu ${doc.code} đã bị đảo — hết hiệu lực, không sửa nữa`)
    const sach = (v: string | null | undefined) => (v ?? '').trim() || null
    // Dấu nối phiếu (A "Sửa lại …", C "Điều chỉnh phiếu …") không được mất khi sửa ghi chú.
    const dau =
      doc.note?.match(/Sửa lại PNK-[0-9-]+ \(đã đảo bởi [^)]+\)|Điều chỉnh phiếu PNK-[0-9-]+/)?.[0] ?? null // prettier-ignore
    let note = input.note === undefined ? undefined : sach(input.note)
    if (note !== undefined && dau && !note?.includes(dau))
      note = note ? `${dau} · ${note}` : dau
    const truong = [
      { key: 'supplier_doc_no' as const, label: 'Số phiếu giao NCC', before: doc.supplier_doc_no, after: input.supplier_doc_no === undefined ? undefined : sach(input.supplier_doc_no) }, // prettier-ignore
      { key: 'counterparty' as const, label: 'Người giao', before: doc.counterparty, after: input.counterparty === undefined ? undefined : sach(input.counterparty) }, // prettier-ignore
      { key: 'note' as const, label: 'Ghi chú', before: doc.note, after: note },
    ].filter((t) => t.after !== undefined && sach(t.before) !== t.after)
    if (truong.length === 0) throw BadRequest('Không có thông tin nào thay đổi')
    const poIds = await supplyRepo.poIdsByLineIds(
      (await docsRepo.listLines(docId))
        .map((l) => l.po_line_id)
        .filter((x): x is string => !!x),
    )
    if (poIds.length !== 1) throw BadRequest('Phiếu nhập phải thuộc đúng một đơn mua')
    await docsRepo.patchInfo(
      docId,
      Object.fromEntries(truong.map((t) => [t.key, t.after])),
    )
    await emit({
      name: 'warehouse.doc.info_edited',
      doc_id: docId,
      doc_code: doc.code,
      po_id: poIds[0],
      actor_id: user.id,
      actor_name: user.name ?? user.email,
      reason: input.reason.trim(),
      changes: truong.map((t) => ({
        label: t.label,
        before: t.before,
        after: t.after ?? null,
      })),
    })
    return { changed: truong.length }
  },

  /**
   * ĐIỀU CHỈNH CHÊNH LỆCH PHIẾU NHẬP (C, 02/10/2026 — chủ dự án duyệt A·B·C).
   *
   * Khi hàng của phiếu đã xuất cho sản xuất thì `reverseDoc` chặn (đảo = xuất
   * ngược TOÀN BỘ). Ở đây chỉ ghi PHẦN LỆCH từng dòng đơn: ghi thừa → PXK điều
   * chỉnh (chỉ cần còn tồn đúng phần lệch), ghi thiếu → PNK bổ sung. Phiếu gốc
   * giữ nguyên; phiếu điều chỉnh nối về nó bằng dấu `Điều chỉnh phiếu PNK-…` ở
   * ghi chú (cùng lối dấu "Sửa lại PNK-…" của A).
   *
   * Dòng sổ giữ ĐÚNG mã lý do + giá vốn của dòng gốc và `ref_type 'adjust'` — y
   * như dòng đảo: báo cáo nhập theo mã NET được, công nợ theo phiếu nhập trừ/cộng
   * đúng phần lệch, "đã nhận" của đơn (view cộng mọi dòng sổ gắn dòng đơn) tự đúng.
   * Ngày chứng từ = hôm nay: sửa sai là việc của hôm nay, không viết lại kỳ đã qua.
   */
  async dieuChinhPhieuNhap(
    user: User,
    docId: string,
    input: { lines: { po_line_id: string; qty: number }[]; reason: string },
  ): Promise<{ docs: { id: string; code: string }[]; po_status: string | null }> {
    await assertAction(user, 'warehouse.stock.write')
    const reason = input.reason.trim()
    if (reason.length < 3) throw BadRequest('Ghi lý do điều chỉnh (sai gì)')
    const doc = await docsRepo.findById(docId)
    if (!doc) throw NotFound('Phiếu kho không tồn tại')
    if (doc.kind !== 'receipt' || doc.status !== 'posted' || doc.reversal_of_doc_id)
      throw BadRequest('Chỉ điều chỉnh được phiếu NHẬP đã ghi sổ')
    const goc = dieuChinhCua(doc.note)
    if (goc) throw BadRequest(`Đây là phiếu điều chỉnh — điều chỉnh tiếp trên phiếu gốc ${goc}`) // prettier-ignore
    const rev = await docsRepo.findReversalOf(docId)
    if (rev)
      throw BadRequest(`Phiếu ${doc.code} đã bị đảo bởi ${rev.code} — hết hiệu lực`)

    const [lines, truoc] = await Promise.all([
      docsRepo.listLines(docId),
      docsRepo.adjustmentsOf(doc.code),
    ])
    const dongGoc = lines.flatMap((l) =>
      l.direction === 'in' && l.po_line_id
        ? [{ po_line_id: l.po_line_id, material_id: l.material_id, qty: l.qty, unit_cost: l.unit_cost ?? null, reason_code: l.reason_code, stock_status: l.stock_status, bin_id: l.bin_id }] // prettier-ignore
        : [],
    )
    if (dongGoc.length === 0) throw BadRequest('Phiếu không có dòng nhập theo đơn mua')
    const truocTheoDon = truoc.lines.flatMap((l) =>
      l.po_line_id
        ? [{ po_line_id: l.po_line_id, direction: l.direction, qty: l.qty }]
        : [],
    )
    const { dong, loi } = tinhChenhLech(dongGoc, truocTheoDon, input.lines)
    if (loi.length > 0) throw BadRequest(loi.join(' · '))

    const tenVt = new Map(lines.map((l) => [l.material_id, l]))
    const nhan = (matId: string) => {
      const m = tenVt.get(matId)
      return m?.material_code
        ? `${m.material_code} ${m.material_name ?? ''}`.trim()
        : matId
    }
    // Ghi thừa → trừ lại: tồn phải còn ĐÚNG phần lệch (không phải cả phiếu như đảo).
    const bot = dong.filter((d) => d.chenh < 0)
    if (bot.length > 0) {
      const need = new Map<string, number>()
      for (const d of bot)
        need.set(d.material_id, (need.get(d.material_id) ?? 0) - d.chenh)
      const onHand = await onHandMany([...need.keys()])
      const thieu = [...need].filter(([m, q]) => q > (onHand.get(m) ?? 0) + 1e-9)
      if (thieu.length > 0)
        throw Conflict(
          `Tồn không đủ để trừ phần ghi thừa: ${thieu.map(([m, q]) => `"${nhan(m)}" cần trừ ${q}, tồn còn ${onHand.get(m) ?? 0}`).join('; ')}. Hàng đã xuất hết thì phải thu hồi hoặc điều chỉnh phiếu xuất trước.`, // prettier-ignore
          'ADJUST_STOCK_SHORT',
        )
    }
    const poIds = await supplyRepo.poIdsByLineIds(dong.map((d) => d.po_line_id))
    if (poIds.length !== 1) throw BadRequest('Phiếu nhập phải thuộc đúng một đơn mua')

    const warehouseId = await warehousesRepo.mainId()
    const dau = `${DAU_DIEU_CHINH} ${doc.code}`
    const tao: { id: string; code: string }[] = []
    for (const [huong, nhom] of [
      ['in', dong.filter((d) => d.chenh > 0)],
      ['out', bot],
    ] as const) {
      if (nhom.length === 0) continue
      const code = await docsRepo.nextCode(huong === 'in' ? 'PNK' : 'PXK')
      const moi = await docsRepo.insert({
        code,
        kind: huong === 'in' ? 'receipt' : 'issue',
        reason: `${dau}: ${reason}`,
        note: dau,
        created_by: user.id,
      })
      await insertMovements(
        nhom.map((d) => ({
          material_id: d.material_id,
          direction: huong,
          qty: Math.abs(d.chenh),
          unit_cost: d.unit_cost,
          ref_type: 'adjust',
          reason_code: d.reason_code ?? 'N1',
          bin_id: d.bin_id,
          stock_status: d.stock_status,
          note: `${dau}: ${d.hien} → ${d.moi}`,
          created_by: user.id,
          doc_id: moi.id,
          warehouse_id: warehouseId,
          po_line_id: d.po_line_id,
        })),
      )
      tao.push({ id: moi.id, code: moi.code })
    }

    const poStatus = await supplyRepo.refreshStatusFromReceipts(poIds[0])
    await syncShipmentsFromReceipts(poIds[0])
    await emit({
      name: 'warehouse.doc.adjusted',
      doc_id: docId,
      doc_code: doc.code,
      po_id: poIds[0],
      adjust_codes: tao.map((t) => t.code),
      actor_id: user.id,
      actor_name: user.name ?? user.email,
      reason,
      changes: dong.map((d) => ({
        label: nhan(d.material_id),
        before: d.hien,
        after: d.moi,
      })),
    })
    return { docs: tao, po_status: poStatus }
  },

  /**
   * ĐIỀU CHỈNH CHÊNH LỆCH PHIẾU NHẬP NGOÀI ĐƠN (04/12/2026) — Mua lẻ tiền mặt, Mua
   * phục vụ sản xuất… không có dòng đơn mua nên bản theo đơn không dùng được; phiếu
   * loại này trước đó CHỈ có Đảo phiếu, mà hàng đã xuất thì đảo bị chặn → gõ sai
   * số lượng là hết đường sửa. Cùng cách của `dieuChinhPhieuNhap`: chỉ ghi PHẦN LỆCH
   * (nhập bổ sung / xuất điều chỉnh), phiếu gốc giữ nguyên.
   *
   * Khoá theo VẬT TƯ thay cho dòng đơn: tái dùng `tinhChenhLech` bằng cách đưa
   * `material_id` vào chỗ `po_line_id` (logic thuần chỉ coi nó là khoá dòng). Hai
   * dòng cùng vật tư trong một phiếu được gộp thành một dòng sửa.
   */
  async dieuChinhPhieuNhapNgoai(
    user: User,
    docId: string,
    input: { lines: { material_id: string; qty: number }[]; reason: string },
  ): Promise<{ docs: { id: string; code: string }[] }> {
    await assertAction(user, 'warehouse.stock.write')
    const reason = input.reason.trim()
    if (reason.length < 3) throw BadRequest('Ghi lý do điều chỉnh (sai gì)')
    const doc = await docsRepo.findById(docId)
    if (!doc) throw NotFound('Phiếu kho không tồn tại')
    if (doc.kind !== 'receipt' || doc.status !== 'posted' || doc.reversal_of_doc_id)
      throw BadRequest('Chỉ điều chỉnh được phiếu NHẬP đã ghi sổ')
    const goc = dieuChinhCua(doc.note)
    if (goc) throw BadRequest(`Đây là phiếu điều chỉnh — điều chỉnh tiếp trên phiếu gốc ${goc}`) // prettier-ignore
    const rev = await docsRepo.findReversalOf(docId)
    if (rev)
      throw BadRequest(`Phiếu ${doc.code} đã bị đảo bởi ${rev.code} — hết hiệu lực`)

    const [lines, truoc] = await Promise.all([
      docsRepo.listLines(docId),
      docsRepo.adjustmentsOf(doc.code),
    ])
    const vao = lines.filter((l) => l.direction === 'in')
    if (vao.length === 0) throw BadRequest('Phiếu không có dòng nhập')
    if (vao.some((l) => l.po_line_id))
      throw BadRequest('Phiếu nhập theo đơn mua — điều chỉnh bằng dòng đơn, không theo vật tư') // prettier-ignore
    if (vao.some((l) => (l.qty_rejected ?? 0) > 0))
      throw BadRequest('Phiếu có hàng QC loại — xử bằng phiếu trả NCC, không điều chỉnh số lượng') // prettier-ignore

    const { dong, loi } = tinhChenhLech(
      vao.map((l) => ({
        po_line_id: l.material_id,
        material_id: l.material_id,
        qty: l.qty,
        unit_cost: l.unit_cost ?? null,
        reason_code: l.reason_code,
        stock_status: l.stock_status,
        bin_id: l.bin_id,
      })),
      truoc.lines.map((l) => ({
        po_line_id: l.material_id,
        direction: l.direction,
        qty: l.qty,
      })),
      input.lines.map((l) => ({ po_line_id: l.material_id, qty: l.qty })),
    )
    if (loi.length > 0) throw BadRequest(loi.join(' · '))

    const tenVt = new Map(lines.map((l) => [l.material_id, l]))
    const nhan = (matId: string) => {
      const m = tenVt.get(matId)
      return m?.material_code
        ? `${m.material_code} ${m.material_name ?? ''}`.trim()
        : matId
    }
    const bot = dong.filter((d) => d.chenh < 0)
    if (bot.length > 0) {
      const onHand = await onHandMany(bot.map((d) => d.material_id))
      const thieu = bot.filter((d) => -d.chenh > (onHand.get(d.material_id) ?? 0) + 1e-9)
      if (thieu.length > 0)
        throw Conflict(
          `Tồn không đủ để trừ phần ghi thừa: ${thieu.map((d) => `"${nhan(d.material_id)}" cần trừ ${-d.chenh}, tồn còn ${onHand.get(d.material_id) ?? 0}`).join('; ')}. Hàng đã xuất hết thì phải thu hồi hoặc điều chỉnh phiếu xuất trước.`, // prettier-ignore
          'ADJUST_STOCK_SHORT',
        )
    }

    const warehouseId = await warehousesRepo.mainId()
    const dau = `${DAU_DIEU_CHINH} ${doc.code}`
    const tao: { id: string; code: string }[] = []
    for (const [huong, nhom] of [
      ['in', dong.filter((d) => d.chenh > 0)],
      ['out', bot],
    ] as const) {
      if (nhom.length === 0) continue
      const code = await docsRepo.nextCode(huong === 'in' ? 'PNK' : 'PXK')
      const moi = await docsRepo.insert({
        code,
        kind: huong === 'in' ? 'receipt' : 'issue',
        reason: `${dau}: ${reason}`,
        note: dau,
        created_by: user.id,
      })
      await insertMovements(
        nhom.map((d) => ({
          material_id: d.material_id,
          direction: huong,
          qty: Math.abs(d.chenh),
          unit_cost: d.unit_cost,
          ref_type: 'adjust',
          reason_code: d.reason_code ?? 'N2',
          bin_id: d.bin_id,
          stock_status: d.stock_status,
          note: `${dau}: ${nhan(d.material_id)} ${d.hien} → ${d.moi}`,
          created_by: user.id,
          doc_id: moi.id,
          warehouse_id: warehouseId,
        })),
      )
      tao.push({ id: moi.id, code: moi.code })
    }
    return { docs: tao }
  },

  async reverseDoc(
    user: User,
    docId: string,
    reason: string,
  ): Promise<{ id: string; code: string }> {
    await assertAction(user, 'warehouse.stock.write')
    if (!reason.trim()) throw BadRequest('Đảo phiếu phải kèm lý do')
    const doc = await docsRepo.findById(docId)
    if (!doc) throw NotFound('Phiếu không tồn tại')
    if (doc.kind !== 'receipt' && doc.kind !== 'issue') {
      throw BadRequest(
        'Chỉ đảo được phiếu nhập / phiếu xuất — kiểm kê có vòng duyệt riêng',
      )
    }
    if (doc.status !== 'posted') throw BadRequest('Phiếu chưa áp sổ — không có gì để đảo')
    if (doc.reversal_of_doc_id) {
      throw BadRequest('Đây là phiếu đảo — sai nữa thì lập phiếu nhập/xuất thường')
    }
    const existing = await docsRepo.findReversalOf(docId)
    if (existing) {
      throw BadRequest(`Phiếu đã được đảo bởi ${existing.code} — không đảo lần hai`)
    }
    // Đảo phiếu gốc khi còn phiếu điều chỉnh (C) sống là để lại phần lệch mồ côi
    // trên sổ — số "đã nhận" của đơn sai ngay. Đảo phiếu điều chỉnh trước.
    if (doc.kind === 'receipt') {
      const adj = (await docsRepo.adjustmentsOf(doc.code)).docs.filter((d) => !d.reversed)
      if (adj.length > 0)
        throw BadRequest(
          `Phiếu ${doc.code} đã có phiếu điều chỉnh ${adj.map((d) => d.code).join(', ')} — đảo phiếu điều chỉnh trước, hoặc điều chỉnh tiếp trên phiếu này`,
        )
    }
    const lines = await docsRepo.listLines(docId)
    if (lines.length === 0) throw BadRequest('Phiếu không có dòng nào')
    if (lines.some((l) => (l.qty_rejected ?? 0) > 0)) {
      throw BadRequest(
        'Phiếu có hàng QC loại — không đảo tự động được (phần loại đã vào đối chiếu NCC nhưng chưa vào tồn). Xử bằng phiếu trả NCC.',
      )
    }

    // Đảo PNK = xuất hàng ra — hàng phải còn trong kho.
    if (doc.kind === 'receipt') {
      const need = new Map<string, number>()
      for (const l of lines)
        need.set(l.material_id, (need.get(l.material_id) ?? 0) + l.qty)
      const onHand = await onHandMany([...need.keys()])
      const misses: string[] = []
      for (const [matId, qty] of need) {
        const have = onHand.get(matId) ?? 0
        if (qty > have) {
          const mat = await materialsRepo.findById(matId)
          misses.push(`"${mat?.name ?? matId}": cần đảo ${qty}, tồn còn ${have}`)
        }
      }
      if (misses.length > 0) {
        throw Conflict(
          `Hàng của phiếu này đã xuất đi — thu hồi trước rồi mới đảo được: ${misses.join('; ')}`,
          'REVERSAL_STOCK_SHORT',
        )
      }
      /*
       * Dòng KHOÁ (khu chờ) đảo ra từ khu chờ — nên khu chờ phải còn đủ. Lô đã mở
       * khoá / trả NCC (màn Hàng chờ, 06/12/2026) thì tổng tồn vẫn đủ nhưng khu
       * chờ hết: đảo máy móc là khu chờ âm, tồn dùng được thừa ra.
       */
      const khoa = lines.filter((l) => l.stock_status === 'blocked')
      if (khoa.length > 0) {
        const o = await stockByBin({ material_ids: [...new Set(khoa.map((l) => l.material_id))] }) // prettier-ignore
        const thieu = khoa.filter((l) => {
          const co = o.find((r) => r.material_id === l.material_id && (r.bin_id ?? null) === (l.bin_id ?? null) && r.stock_status === 'blocked')?.qty ?? 0 // prettier-ignore
          return l.qty > co + 1e-6
        })
        if (thieu.length > 0) {
          throw Conflict(
            `Hàng khu chờ của phiếu này đã được mở khoá hoặc trả NCC (${thieu.map((l) => l.material_code ?? l.material_id).join(', ')}) — đảo sẽ làm khu chờ âm. Lập phiếu xuất / điều chỉnh thường thay vì đảo.`,
            'REVERSAL_BLOCKED_SHORT',
          )
        }
      }
    }

    const reverseKind = doc.kind === 'receipt' ? ('issue' as const) : ('receipt' as const)
    const [code, warehouseId] = await Promise.all([
      docsRepo.nextCode(reverseKind === 'receipt' ? 'PNK' : 'PXK'),
      warehousesRepo.mainId(),
    ])
    const rev = await docsRepo.insert({
      code,
      kind: reverseKind,
      reason: `Đảo ${doc.code}: ${reason.trim()}`,
      reversal_of_doc_id: doc.id,
      created_by: user.id,
    })
    await insertMovements(
      lines.map((l) => ({
        material_id: l.material_id,
        direction: (l.direction === 'in' ? 'out' : 'in') as 'in' | 'out',
        qty: l.qty,
        /*
         * Giá vốn CHÉP từ dòng gốc (vá 02/10/2026). Thiếu nó thì công nợ theo phiếu
         * nhập (`payablesRepo.receiptValues` chỉ lấy dòng CÓ giá) vẫn cộng phiếu
         * đã đảo mà không trừ lại — đo được ở PXK-2026-0029: 0/15 dòng có giá.
         */
        unit_cost: l.unit_cost ?? null,
        // ref 'adjust': đây là bút toán sửa sổ, không phải nghiệp vụ nhận/cấp mới.
        ref_type: 'adjust',
        /*
         * Dòng đảo mang ĐÚNG MÃ CỦA DÒNG GỐC, không một mã "đảo" riêng.
         *
         * Vì báo cáo phải NET được: huỷ 100 rồi đảo là con số huỷ của tháng
         * bằng 0. Cho dòng đảo một mã khác thì báo cáo vẫn thấy 100 đã huỷ và
         * thêm 100 ở một rổ nào đó — sai cả hai đầu. `direction` đã lật nên
         * dấu tự đúng. SAP cũng vậy: mã đảo là mã đối ứng của cùng nhóm
         * (201/202, 261/262), không phải một mã "reversal" dùng chung.
         */
        reason_code: l.reason_code ?? null,
        shelf_location: l.shelf_location ?? null,
        // Đảo đúng CHỖ và đúng TRẠNG THÁI của lượng gốc (lô khoá đảo ra từ khoá).
        bin_id: l.bin_id ?? null,
        stock_status: l.stock_status ?? 'ok',
        note: `Đảo ${doc.code}`,
        created_by: user.id,
        doc_id: rev.id,
        warehouse_id: warehouseId,
        po_line_id: l.po_line_id ?? null,
        production_order_id: l.production_order_id ?? null,
        purchase_request_line_id: l.purchase_request_line_id ?? null,
      })),
    )

    // Sự cố Kho ghi kèm phiếu nhập này (lệch / ngoài đơn) không còn hàng để quyết.
    // Nuốt lỗi: phiếu đảo đã ghi, đừng để người dùng tưởng lượt đảo hỏng rồi bấm lại.
    if (doc.kind === 'receipt') {
      try {
        await poTrackingRepo.closeIssuesOfReversedDoc(doc.code, code, user.id)
      } catch (e) {
        console.error('[reverseDoc] đóng sự cố của phiếu đảo', e)
      }
    }

    // Phiếu gốc nhập theo đề nghị mua (0238) → "đã nhập" lùi → trạng thái phiếu lùi theo.
    const dnmLineIds = gopMa(lines.map((l) => l.purchase_request_line_id))
    if (dnmLineIds.length > 0) await capNhatTheoSoKho(await deNghiRepo.requestIdsOfLines(dnmLineIds)) // prettier-ignore

    // Phiếu gốc dính PO → trạng thái đơn + đợt giao phải lùi theo sự thật mới.
    const poLineIds = [
      ...new Set(lines.map((l) => l.po_line_id).filter((x): x is string => x != null)),
    ]
    let poOwnerId: string | null = null
    if (poLineIds.length > 0) {
      const poIds = await supplyRepo.poIdsByLineIds(poLineIds)
      for (const poId of poIds) {
        await supplyRepo.refreshStatusFromReceipts(poId)
        // Đợt giao tính lại từ số nhận cộng dồn sau khi đảo (thay cho bản cũ chỉ
        // lùi đúng đợt của phiếu gốc từ 'received' về 'arrived').
        await syncShipmentsFromReceipts(poId)
        const po = await supplyRepo.poStatus(poId)
        poOwnerId = po?.assigned_to ?? po?.created_by ?? poOwnerId
      }
    }

    const [users, editIds] = await Promise.all([
      usersRepo.list(),
      rbacRepo.userIdsWithPermission('warehouse.edit'),
    ])
    const notifyIds = new Set(editIds)
    for (const u of users) {
      if (u.role === 'admin' || u.role === 'manager') notifyIds.add(u.id)
    }
    if (poOwnerId) notifyIds.add(poOwnerId)
    notifyIds.delete(user.id)
    await emit({
      name: 'warehouse.doc.reversed',
      original_code: doc.code,
      reversal_code: rev.code,
      reason: reason.trim(),
      reversed_by: user.id,
      notify_ids: [...notifyIds],
    })
    return rev
  },
}

/**
 * Đối chiếu dòng phiếu nhập với dòng PO — logic thuần + test ở
 * `@/lib/po-receipt`, ở đây chỉ dịch kết quả ra lỗi HTTP.
 *
 * Vượt số còn thiếu là 409 chứ không phải 400: NCC giao dư vài cây là chuyện có
 * thật, người nhận xác nhận kèm lý do thì vẫn ghi được — cùng lối với
 * RESERVED_CONFLICT của phiếu xuất, không bắt người dùng đi cửa sau.
 */
/**
 * SỰ CỐ ĐI KÈM PHIẾU NHẬN THEO ĐƠN (B2 + B3, 06/12/2026 — `lib/kho-lech-nhan`).
 * Mỗi lệch ghi trên dòng và mỗi mã ngoài đơn thành MỘT sự cố trên đơn, câu mô tả
 * mở đầu `[mã phiếu]`. Hàng NCC giao kèm không tính tiền đã vào tồn nên ghi sẵn
 * "đã xử lý" — Cung ứng vẫn thấy trong sổ, không phải quyết.
 *
 * Chạy SAU khi phiếu đã ghi sổ và NUỐT LỖI (log): phiếu đã thành, ném lỗi ở đây thì
 * người nhận tưởng hỏng và bấm lại → phiếu trùng. Không phát thông báo — chủ dự án
 * 06/12: "không cần báo, chỉ cần Cung ứng xem được".
 */
async function dongSuCoKhiVeDu(
  userId: string,
  poId: string,
  docCode: string,
  lines: { po_line_id?: string | null }[],
): Promise<void> {
  // Chỉ dòng phiếu này CHẠM tới mới có thể vừa đủ. Nuốt lỗi như ghiSuCoLechNhan.
  const cham = new Set(lines.map((l) => l.po_line_id).filter((x): x is string => !!x))
  if (cham.size === 0) return
  try {
    const du = (await supplyRepo.lineStatus(poId))
      .filter((l) => cham.has(l.id) && !l.closed_short_at && l.qty_open <= 1e-6)
      .map((l) => l.id)
    await poTrackingRepo.closeIssuesWhenLineFull({ poId, lineIds: du, docCode, userId })
  } catch (e) {
    console.error('[createReceiptDoc] đóng sự cố khi dòng về đủ', e)
  }
}

async function ghiSuCoLechNhan(
  userId: string,
  poId: string,
  docCode: string,
  input: {
    lines: {
      material_id: string
      qty: number
      note?: string | null
      ngoai_don?: NgoaiDonLoai | null
    }[]
    lech?: { po_line_id: string; loai: LechLoai; qty: number; ghi_chu?: string }[]
  },
  matInfo: Map<string, { code: string | null; name: string; unit: string | null }>,
): Promise<void> {
  try {
    const lech = input.lech ?? []
    const ngoai = input.lines.filter((l) => l.ngoai_don)
    if (lech.length === 0 && ngoai.length === 0) return
    const dongDon = lech.length ? await supplyRepo.lineStatus(poId) : []
    const matCuaDong = new Map(dongDon.map((d) => [d.id, d.material_id]))
    for (const x of lech) {
      const m = matInfo.get(matCuaDong.get(x.po_line_id) ?? '') ?? null
      await poTrackingRepo.insertIssue({
        po_id: poId,
        po_line_id: x.po_line_id,
        kind: loaiSuCo(x.loai),
        qty: x.qty,
        description: moTaLech({
          docCode,
          loai: x.loai,
          qty: x.qty,
          unit: m?.unit ?? null,
          code: m?.code ?? null,
          name: m?.name ?? 'vật tư',
          ghiChu: x.ghi_chu ?? '',
        }),
        created_by: userId,
      })
    }
    for (const l of ngoai) {
      const m = matInfo.get(l.material_id)
      const loai = l.ngoai_don as NgoaiDonLoai
      const ghiChu = loai === 'cho' && l.note === MAC_DINH_CHO ? '' : (l.note ?? '')
      const id = await poTrackingRepo.insertIssue({
        po_id: poId,
        po_line_id: null,
        kind: 'du_so_luong',
        qty: l.qty,
        description: moTaNgoaiDon({
          docCode,
          loai,
          qty: l.qty,
          unit: m?.unit ?? null,
          code: m?.code ?? null,
          name: m?.name ?? 'vật tư',
          ghiChu,
        }),
        created_by: userId,
      })
      if (loai === 'kem')
        await poTrackingRepo.resolveIssue(id, userId, NGOAI_DON_NHAN.kem)
    }
  } catch (e) {
    console.error('[ghiSuCoLechNhan]', docCode, e instanceof Error ? e.message : e)
  }
}

/** Ghi chú mặc định của dòng ngoài đơn chờ quyết khi Kho không ghi gì. */
const MAC_DINH_CHO = 'Mã ngoài đơn — chờ Cung ứng quyết'

async function assertReceiptLinesMatchPo(
  poId: string,
  lines: {
    material_id: string
    qty: number
    qty_rejected?: number
    po_line_id?: string | null
  }[],
  allowOver: boolean,
): Promise<{
  notes: Map<string, string>
  over: OverReceipt[]
  lines: { id: string; material_code: string | null; material_name: string }[]
}> {
  const poLines = await supplyRepo.lineStatus(poId)
  /*
   * Chỉ đối chiếu với DÒNG VẬT TƯ KHO. Dòng tự do (material_id null — 0134)
   * nghiệm thu ngoài sổ, không nhận qua PNK: phiếu trỏ vào dòng tự do sẽ rơi
   * vào 'unknown_line' — đúng ý, chặn từ cửa.
   */
  const stockLines = poLines.filter(
    (l): l is (typeof poLines)[number] & { material_id: string } => l.material_id != null,
  )
  const check = checkReceiptAgainstPo(lines, stockLines)
  if (!check.ok) {
    throw BadRequest(
      check.reason === 'unknown_line'
        ? 'Có dòng không thuộc đơn đặt này — chọn lại nguồn nhập rồi lấy lại dòng hàng'
        : `Dòng nhập không khớp vật tư của dòng PO ("${check.po_line.material_name}")`,
    )
  }
  if (!allowOver && check.over.length > 0) {
    throw Conflict(
      `Nhận vượt số còn thiếu của đơn — ${describeOverReceipt(check.over)}`,
      'OVER_RECEIPT',
    )
  }
  // Vượt TRONG DUNG SAI (0156): cho qua nhưng ghi vết vào note từng dòng —
  // caller dán vào movement để hậu kiểm biết lệch bao nhiêu mà không cần hỏi ai.
  return {
    notes: new Map(check.within.map((w) => [w.po_line_id, withinToleranceNote(w)])),
    over: check.over,
    lines: stockLines,
  }
}

/**
 * Vòng duyệt kiểm kê (0157): lập → báo người có quyền duyệt (admin/quản lý +
 * người Kho có quyền edit — cùng tập với rule của action approve); duyệt/từ
 * chối → báo đích danh người lập.
 */
async function notifyStocktake(
  actor: User,
  code: string,
  event: 'created' | 'approved' | 'rejected',
  recipientId?: string,
  reason?: string,
): Promise<void> {
  if (event === 'created') {
    const [users, editIds] = await Promise.all([
      usersRepo.list(),
      rbacRepo.userIdsWithPermission('warehouse.edit'),
    ])
    const ids = new Set(editIds)
    for (const u of users) {
      if (u.role === 'admin' || u.role === 'manager') ids.add(u.id)
    }
    ids.delete(actor.id) // người lập không cần được báo về chính mình
    if (ids.size === 0) return
    await emit({
      name: 'warehouse.stocktake.pending',
      code,
      created_by: actor.id,
      notify_ids: [...ids],
    })
    return
  }
  if (!recipientId) return
  await emit({
    name: 'warehouse.stocktake.decided',
    code,
    decision: event,
    decided_by: actor.id,
    recipient_id: recipientId,
    reason,
  })
}

/**
 * FR-WMS-08: cảnh báo tồn dưới mức tối thiểu + đề xuất mua gửi Cung ứng.
 * Người nhận = admin/manager + nhân viên phòng Cung ứng (nhận diện theo
 * department, không có role riêng). KHÔNG loại người gây ra — cứ báo cho tất cả.
 * Dùng chung cho xuất kho và điều chỉnh giảm sau kiểm kê.
 */
async function notifyLowStock(
  user: User,
  lows: {
    material_id: string
    code: string
    name: string
    /** DÙNG ĐƯỢC — nền tính "dưới mức" từ 0198. */
    qty_ok: number
    min_stock: number
  }[],
): Promise<void> {
  if (lows.length === 0) return
  const [depts, users] = await Promise.all([departmentsRepo.list(), usersRepo.list()])
  const supplyDeptIds = new Set(
    depts.filter((d) => SUPPLY_DEPT_NAMES.has(d.name)).map((d) => d.id),
  )
  const recipientIds = users
    .filter(
      (u) =>
        u.role === 'admin' ||
        u.role === 'manager' ||
        (u.department_id != null && supplyDeptIds.has(u.department_id)),
    )
    .map((u) => u.id)
  for (const low of lows) {
    await emit({
      name: 'warehouse.stock.low',
      material_id: low.material_id,
      material_code: low.code,
      material_name: low.name,
      qty_ok: low.qty_ok,
      min_stock: low.min_stock,
      caused_by: user.id,
      notify_ids: recipientIds,
    })
  }
}

/**
 * KHU/KỆ — danh mục nền của Kho (0193).
 *
 * Đây là DANH MỤC, không phải chứng từ: sửa tại chỗ, có vết, không có vòng đời
 * duyệt. Quyền ghi bám `warehouse.stock.write` — ai được lập phiếu kho thì được
 * khai chỗ để hàng; tách thêm một quyền nữa cho một bảng 12 dòng là phình ma
 * trận quyền để đổi lấy không gì.
 */
export const binsService = {
  async list(user: User): Promise<(Bin & { material_count: number })[]> {
    if (!(await canViewWarehouse(user))) throw Forbidden('Chỉ phòng Kho truy cập được')
    const warehouseId = await warehousesRepo.mainId()
    const [bins, counts] = await Promise.all([
      binsRepo.list(warehouseId),
      binsRepo.materialCountByBin(),
    ])
    return bins.map((b) => ({ ...b, material_count: counts.get(b.id) ?? 0 }))
  },

  async create(
    user: User,
    input: { code: string; name?: string | null; kind: BinKind },
  ): Promise<Bin> {
    await assertAction(user, 'warehouse.stock.write')
    const warehouseId = await warehousesRepo.mainId()
    const code = input.code.trim().toUpperCase()
    if (!code) throw BadRequest('Mã khu không được để trống')

    /*
     * MỖI LOẠI KHU ẢO CHỈ ĐƯỢC MỘT. `binsRepo.byKind` tra theo loại và lấy mã
     * đầu bảng chữ cái — có hai khu `receiving` thì hàng nhận vào rơi vào cái
     * nào là chuyện của thứ tự chữ cái, tức là không ai đoán được. Kệ thật thì
     * bao nhiêu cũng được.
     */
    if (input.kind !== 'store') {
      const existing = await binsRepo.byKind(warehouseId, input.kind)
      if (existing) {
        throw Conflict(
          `Đã có khu ${BIN_KIND_LABEL[input.kind]} rồi (${existing.code}) — mỗi kho chỉ một. Sửa khu đang có thay vì thêm khu mới.`,
        )
      }
    }

    try {
      return await binsRepo.insert({
        warehouse_id: warehouseId,
        code,
        name: input.name?.trim() || null,
        kind: input.kind,
      })
    } catch (e) {
      // 23505 = unique (warehouse_id, code). Dịch sang câu người đọc được thay
      // vì để lộ thông báo Postgres ra màn hình.
      if (e instanceof Error && /duplicate key|23505/.test(e.message)) {
        throw Conflict(`Mã khu "${code}" đã có trong kho này`)
      }
      throw e
    }
  },

  async update(
    user: User,
    id: string,
    patch: { name?: string | null; is_active?: boolean },
  ): Promise<void> {
    await assertAction(user, 'warehouse.stock.write')
    const bin = await binsRepo.findById(id)
    if (!bin) throw NotFound('Khu không tồn tại')

    /*
     * KHÔNG CHO NGỪNG DÙNG KHU ĐANG CÓ HÀNG, và không cho ngừng khu ẢO.
     *
     * Ngừng khu còn hàng thì lượng đó biến khỏi mọi ô chọn nhưng vẫn nằm trong
     * sổ — đúng hạng lỗi "hàng nằm ngoài hệ thống" mà cả Đợt 2 sinh ra để vá.
     * Khu ảo thì luồng nhận hàng đang tra theo loại, ngừng nó là gãy im lặng.
     */
    if (patch.is_active === false) {
      if (bin.kind !== 'store') {
        throw BadRequest(
          `Khu ${BIN_KIND_LABEL[bin.kind]} là khu hệ thống — luồng nhận hàng đang tra theo loại này, không ngừng được.`,
        )
      }
      const counts = await binsRepo.materialCountByBin()
      const n = counts.get(id) ?? 0
      if (n > 0) {
        throw BadRequest(
          `Khu ${bin.code} đang giữ ${n} mã — chuyển hết sang khu khác rồi mới ngừng dùng được.`,
        )
      }
    }
    await binsRepo.patch(id, patch)
  },
}

export const BIN_KIND_LABEL: Record<BinKind, string> = {
  store: 'Kệ thật',
  receiving: 'Khu tiếp nhận',
  blocked: 'Kệ hàng khoá',
  scrap: 'Khu phế liệu',
}

/** Một chân của lệnh chuyển: lượng này, đang ở đâu, đi đâu. */
export type TransferLine = {
  material_id: string
  qty: number
  from_bin_id: string
  to_bin_id: string
  /** Trạng thái lượng đang mang. Chuyển kệ KHÔNG đổi trạng thái. */
  stock_status: StockStatus
  note?: string | null
}

/**
 * ĐIỀU CHUYỂN — chuyển kệ (cất hàng) và đổi trạng thái đi chung một đường.
 *
 * MỘT LẦN CHUYỂN = HAI DÒNG SỔ nối bằng `transfer_group`: ra khỏi chỗ cũ, vào
 * chỗ mới. Không có cột nào bị UPDATE tại chỗ — sổ chỉ cộng thêm, không sửa
 * lùi, nên tổng sổ luôn cộng lại đúng bằng những gì đã xảy ra.
 *
 * CẤT HÀNG CHÍNH LÀ MỘT LẦN CHUYỂN từ khu tiếp nhận sang kệ thật. Nhờ vậy
 * "chờ cất" không cần một cờ trạng thái nào để nuôi — nó là câu truy vấn "còn
 * gì đang nằm ở khu `receiving`", và dòng tự rời hàng đợi khi được chuyển đi.
 */
export async function createTransferDoc(
  user: User,
  input: { lines: TransferLine[]; reason?: string | null; note?: string | null },
): Promise<{ id: string; code: string }> {
  await assertAction(user, 'warehouse.stock.write')
  if (input.lines.length === 0) throw BadRequest('Phiếu chuyển phải có ít nhất 1 dòng')

  const bad = input.lines.find((l) => l.from_bin_id === l.to_bin_id)
  if (bad) throw BadRequest('Kệ đi và kệ đến trùng nhau — không có gì để chuyển')

  /*
   * KIỂM TỒN THEO ĐÚNG Ô (vật tư × kệ × trạng thái), không theo tổng của mã.
   *
   * Kiểm trên tổng thì chuyển được 500 cây ra khỏi một kệ chỉ có 200 — sổ vẫn
   * cân ở mức mã nhưng kệ đó thành ÂM, và "hàng để đâu" hết là câu trả lời
   * được. Đây đúng là thứ mà việc đưa nơi chốn xuống lượng sinh ra để tránh.
   */
  const rows = await stockByBin({
    material_ids: [...new Set(input.lines.map((l) => l.material_id))],
  })
  const key = (m: string, b: string | null, st: StockStatus) => `${m}|${b ?? ''}|${st}`
  const have = new Map<string, number>()
  for (const r of rows) have.set(key(r.material_id, r.bin_id, r.stock_status), r.qty)

  // Cộng dồn theo Ô trước khi so: hai dòng cùng lấy từ một kệ thì tổng mới là
  // thứ phải đủ, so từng dòng riêng là lọt.
  const want = new Map<string, number>()
  for (const l of input.lines) {
    const k = key(l.material_id, l.from_bin_id, l.stock_status)
    want.set(k, (want.get(k) ?? 0) + l.qty)
  }
  const short: string[] = []
  for (const [k, need] of want) {
    const [materialId] = k.split('|')
    const avail = have.get(k) ?? 0
    if (need > avail + 1e-6) {
      short.push(`${materialId}: cần ${need}, ô đó chỉ có ${avail}`)
    }
  }
  if (short.length > 0) {
    throw BadRequest(`Không đủ hàng ở kệ nguồn — ${short.join(' · ')}`)
  }

  const [code, warehouseId] = await Promise.all([
    docsRepo.nextCode('DCK'),
    warehousesRepo.mainId(),
  ])
  const doc = await docsRepo.insert({
    code,
    kind: 'transfer',
    reason: input.reason ?? null,
    note: input.note ?? null,
    created_by: user.id,
  })

  await insertMovements(
    input.lines.flatMap((l) => {
      // Một uuid cho mỗi CẶP — ràng buộc DB bắt `ref_type='transfer'` phải có
      // nó, và nó là thứ duy nhất nối hai chân lại khi tra ngược sau này.
      const group = crypto.randomUUID()
      const common = {
        material_id: l.material_id,
        qty: l.qty,
        ref_type: 'transfer' as const,
        // C1 — chuyển kệ. C2/C3 (đổi TRẠNG THÁI) chưa có đường ghi nào: chúng
        // thuộc màn Hàng mắc, sổ §2.3, chưa dựng.
        reason_code: 'C1',
        stock_status: l.stock_status,
        transfer_group: group,
        note: l.note ?? null,
        created_by: user.id,
        doc_id: doc.id,
        warehouse_id: warehouseId,
      }
      return [
        { ...common, direction: 'out' as const, bin_id: l.from_bin_id },
        { ...common, direction: 'in' as const, bin_id: l.to_bin_id },
      ]
    }),
  )
  return { id: doc.id, code: doc.code }
}

/**
 * HÀNG ĐỢI "CHỜ CẤT" — còn gì đang nằm ở khu tiếp nhận.
 *
 * Không đọc một bảng trạng thái nào: đây là một CÂU TRUY VẤN trên chính sổ.
 * Cất xong là dòng rời khu tiếp nhận và tự biến khỏi hàng đợi — không có cờ
 * nào phải nhớ bật/tắt, nên cũng không có cờ nào lệch được với sự thật.
 */
export const putawayService = {
  async list(user: User): Promise<{
    rows: {
      material_id: string
      code: string
      name: string
      unit: string
      qty: number
      stock_status: StockStatus
      /** Kệ gợi ý theo `shelf_location` của danh mục — điền sẵn, sửa được. */
      suggest_bin_code: string | null
    }[]
    fromBinId: string | null
    bins: Bin[]
  }> {
    if (!(await canViewWarehouse(user))) throw Forbidden('Chỉ phòng Kho truy cập được')
    const warehouseId = await warehousesRepo.mainId()
    const [recv, bins] = await Promise.all([
      binsRepo.byKind(warehouseId, 'receiving'),
      binsRepo.list(warehouseId, { active_only: true }),
    ])
    if (!recv) return { rows: [], fromBinId: null, bins }

    const inRecv = (await stockByBin({ bin_kind: 'receiving' })).filter((r) => r.qty > 0)
    if (inRecv.length === 0) return { rows: [], fromBinId: recv.id, bins }

    const info = await materialLabels([...new Set(inRecv.map((r) => r.material_id))])
    return {
      rows: inRecv.map((r) => {
        const m = info.get(r.material_id)
        return {
          material_id: r.material_id,
          code: m?.code ?? r.material_id,
          name: m?.name ?? '',
          unit: m?.unit ?? '',
          qty: r.qty,
          stock_status: r.stock_status,
          suggest_bin_code: m?.shelf ?? null,
        }
      }),
      fromBinId: recv.id,
      bins,
    }
  },
}
