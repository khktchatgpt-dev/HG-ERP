import { chiaLenhDong, splitProblem, type LsxSplit } from '@/lib/po-lsx-split'
import { projectsRepo } from './projects.repo'
import { loiHangMuc, thieuViec } from '@/lib/hang-muc'
import { posRepo, TEMPLATE_LINE_COLS, type Po, type PoLineInput } from './pos.repo'
import { poFormsService } from './po-forms.service'
import { PoAdjustDbError, poAdjustmentsRepo } from './po-adjustments.repo'
import {
  canAdjust,
  giaPhieuNhap,
  locChiGia,
  loiChiGia,
  O_CHU_VE_DU,
  planAdjustment,
} from '@/lib/po-adjust'
import {
  cauDoiDauDon,
  chanDoi,
  chiaTheoLenhMoi,
  heSoTien,
  KHONG_VUONG,
  type RangBuocDon,
} from '@/lib/po-doi-dau-don'
import {
  dongKhongMaLaPhi,
  FREE_LINE_TEMPLATES,
  deriveLine,
  poTemplateMeta,
  type PoTemplate,
} from '@/lib/po-template'
import { suppliersRepo, supplyRepo } from './supply.repo'
import { cancelBlock, supplierOrderBlock } from '@/lib/po-guards'
import { poTrackingRepo } from './po-tracking.repo'
import { todayVn } from '@/lib/date-vn'
import { fxRatesRepo } from '@/modules/dept/accounting/fx-rates.repo'
import { assertAction, canAction } from '@/modules/core/rbac/rbac.service'
import { rbacRepo } from '@/modules/core/rbac/rbac.repo'
import { productionRepo } from '@/modules/dept/production/production.repo'
import { departmentsRepo } from '@/modules/core/departments/departments.repo'
import { usersRepo, type User } from '@/modules/core/users/users.repo'
import { emit } from '@/events/bus'
import { materialsService } from '@/modules/dept/warehouse/warehouse.service'
import '@/events/register' // Đăng ký handler event ở lần import đầu (notif PO + audit).
import {
  buildCatalogSuggestions,
  lastPriceUpdates,
  linesByMaterial,
  specFromLine,
  type CatalogSuggestion,
} from '@/lib/po-catalog-backfill'
import { materialsRepo } from '@/modules/dept/warehouse/warehouse.repo'
import { BadRequest, Conflict, Forbidden, NotFound } from '@/server/http'
import { canReschedule, rescheduleNote, shiftPlannedShipments } from '@/lib/po-reschedule'
import { canReopenForEdit, reopenNote } from '@/lib/po-reopen'
import { reasonLine } from '@/lib/po-note'
import { DUYET_KHI_CHUA_XEM, reviewMark } from '@/lib/po-review'
import { approvalEventsRepo } from '@/modules/core/approvals/approvals.repo'
import { docNotesRepo } from '@/modules/core/doc-notes/doc-notes.repo'
import type { PoDoiDau, PoLsxSplitPatch } from './pos.schema'
import { poShipmentsRepo, type PoShipment } from './po-shipments.repo'
import { syncPoExpectedAt } from './po-shipments.sync'
import { SPLIT_REASON_PREFIX } from '@/lib/po-tracking'
import {
  earliestExpectedDate,
  mapDraftShipments,
  nextSeq,
  validateShipments,
  type ShipmentInput,
  confirmReplacePlan,
  splitShipmentLines,
} from '@/lib/po-shipments'
import { datTrenSanLoi, guiDuyetSanLoi, truongSan, type DatTrenSan } from '@/lib/mua-san'
import { payablesRepo } from '@/modules/dept/accounting/payables.repo'

/** Ô client KHÔNG gửi (undefined) thì giữ giá trị cũ; gửi null/chuỗi thì ghi theo. */
const keep = <T>(next: T | undefined, before: T | null | undefined): T | null =>
  next !== undefined ? next : (before ?? null)

/**
 * Trạng thái ĐƠN cho phép thao tác trên đợt giao (27/09/2026): từ lúc đã duyệt
 * — không phải chờ NCC xác nhận. Thực tế NV cung ứng chốt/sửa lịch giao ngay khi
 * gọi NCC; nháp thì sửa đợt trong form soạn đơn.
 */
const SHIPMENT_PO_STATUSES = ['approved', 'ordered', 'confirmed', 'in_transit', 'partial']

/**
 * HẠNG MỤC CỦA ĐƠN NGOÀI LỆNH (0230, thay ô chữ "Mục đích" của 0229). Đơn có
 * lệnh luôn ghi null; đơn ngoài lệnh trỏ tới một hạng mục CÓ THẬT và ĐANG MỞ —
 * trừ khi giữ nguyên hạng mục cũ của đơn (đóng hạng mục không làm hỏng nháp cũ).
 */
async function hangMucCua(
  lsxId: string | null,
  projectId: string | null | undefined,
  hienCo?: string | null,
): Promise<{ project_id: string | null }> {
  if (lsxId || !projectId) return { project_id: null }
  const loi = loiHangMuc(await projectsRepo.findById(projectId), projectId, hienCo)
  if (loi) throw BadRequest(loi)
  return { project_id: projectId }
}

/**
 * Đơn ngoài lệnh lên bàn Giám đốc / đi NCC phải nói mua cho việc gì — tức thuộc
 * một hạng mục. Chặn ở cửa gửi (không phải lúc lưu nháp) — cùng chỗ với luật
 * bắt hẹn giao.
 */
export function assertCoViec(po: {
  production_order_id: string | null
  project_id?: string | null
}): void {
  if (thieuViec(po)) {
    throw BadRequest(
      'Đơn ngoài lệnh chưa chọn hạng mục — bấm Sửa, chọn ở ô "Cho việc" (vd. Dự trữ kho, Xây dựng văn phòng) rồi mới gửi được',
    )
  }
}

/**
 * HÀNG RÀO GỬI DUYỆT — một nguồn cho "Gửi duyệt" (`submit`) và "Gửi trưởng phòng
 * xem" (`poReviewService.requestReview`, 0294): nháp phải đủ để trưởng phòng
 * bấm trình là lên được bàn GĐ, không để anh ấy gặp lỗi thay người soạn.
 */
export async function assertGuiDuyetDuoc(before: Po): Promise<void> {
  if (before.status !== 'draft') {
    throw BadRequest('Chỉ đơn nháp mới gửi duyệt được')
  }
  const lines = await posRepo.listLines(before.id)
  if (lines.length === 0) {
    throw BadRequest('Đơn chưa có dòng vật tư nào — thêm hàng rồi hãy gửi duyệt')
  }
  // Nháp lưu được khi chưa có giá (27/12/2026) nên cửa này phải chặn: Giám đốc ký theo tiền.
  const thieuGia = lines.filter((l) => l.unit_price == null).length
  if (thieuGia > 0) {
    throw BadRequest(`${thieuGia} dòng chưa có đơn giá — nhập giá rồi mới gửi duyệt được`)
  }
  // NCC bị khoá SAU khi đơn đã soạn: chặn ở cửa gửi duyệt, không để lên bàn GĐ.
  const sup = await assertSupplierCanOrder(before.supplier_id)
  // Đơn sàn (0279): GĐ phải biết mua của shop nào.
  if (sup.is_marketplace) {
    const why = guiDuyetSanLoi(before)
    if (why) throw BadRequest(why)
  }
  assertCoViec(before)
  /**
   * BẮT BUỘC HẸN GIAO. Không có `expected_at` thì `assessPoLate` và
   * `assessPoFit` đều trả null: đơn không bao giờ đỏ "quá hẹn", không lên đèn
   * "Trễ SX", không vào ô đếm nào — im lặng tuyệt đối đúng lúc cần kêu nhất.
   * Chặn ở cửa gửi duyệt (không phải lúc lưu nháp) để người soạn vẫn ghi dở
   * được, nhưng thứ đặt lên bàn Giám đốc thì luôn có mốc để đối chiếu.
   */
  if (!before.expected_at) {
    throw BadRequest(
      'Đơn chưa có hẹn giao — điền "Thời gian giao hàng" rồi mới gửi duyệt được (thiếu mốc thì cảnh báo trễ hàng bỏ qua đơn này)',
    )
  }
}

type PoInput = {
  /** Đơn bổ sung cho phần giao thiếu của đơn này (0213) — chỉ đọc lúc tạo. */
  source_po_id?: string | null
  /** LSX gắn với đơn; null/bỏ trống = PO ngoài LSX (0076). */
  production_order_id?: string | null
  /** LSX PHỤ gộp thêm (0125) — "LSX 01+2+3/26-27". Chỉ khi có LSX chính. */
  extra_lsx_ids?: string[]
  supplier_id: string
  template?: PoTemplate
  /** Mẫu phòng tự đặt (0333) — xem poCreateSchema. */
  form_id?: string | null
  currency: string
  fx_rate?: number | null
  vat_rate?: number | null
  price_includes_vat: boolean
  discount_amount?: number | null
  discount_percent?: number | null
  discount_after_vat?: boolean
  discount_note?: string | null
  contract_no?: string | null
  expected_at?: string | null
  terms?: string | null
  terms_quality?: string | null
  terms_delivery_place?: string | null
  terms_payment?: string | null
  terms_invoice?: string | null
  terms_lead_time?: string | null
  signer_role?: string | null
  note?: string | null
  /** Đơn ngoài lệnh (0229) — bỏ qua khi đơn có lệnh. */
  /** Hạng mục của đơn ngoài lệnh (0230) — bỏ qua khi đơn có lệnh. */
  project_id?: string | null
  /** Mua trên sàn (0279) — chỉ ghi khi NCC là sàn (`truongSan`). */
  marketplace_shop?: string | null
  marketplace_tracking_no?: string | null
  /** Có chữ = đơn không có hoá đơn GTGT (0279). */
  invoice_waived_reason?: string | null
  lines: PoLineInput[]
  /** Kế hoạch chia đợt khai ngay lúc soạn (28/08) — trỏ dòng theo line_index. */
  shipments?: {
    expected_date: string
    note?: string | null
    lines: { line_index: number; qty: number }[]
  }[]
}

/**
 * Chốt (qty2, unit2, price_basis) của từng dòng theo MẪU ĐƠN — server tính, không
 * tin số client gửi. Client vẫn tính y hệt để hiển thị (cùng `deriveLine`), nhưng
 * con số vào DB phải là con số server dẫn ra từ chính thông số của dòng; nếu
 * không, một request thủ công có thể ghi tổng kg không khớp kg/m × dài × cây rồi
 * đi thẳng qua bàn duyệt của Giám đốc.
 */
function withDerived(template: PoTemplate, lines: PoLineInput[]): PoLineInput[] {
  return lines.map((l) => ({ ...l, ...deriveLine(template, l) }))
}

/**
 * DÒNG TỰ GÕ → CẤP MÃ VẬT TƯ (19/10/2026, chủ dự án: "dòng tự do vẫn phải nhập
 * kho; chưa có vật tư thì tự tạo khi lên đơn"). Dòng hàng không mã (gỗ / gia
 * công theo mã SP, 0134) được tìm-hoặc-tạo mã trong nhóm gỗ rồi gắn vào dòng —
 * từ đó dòng có mặt trên phiếu nhập, tồn kho và trạng thái về đủ như mọi dòng.
 *
 * GIỮ TIỀN: mẫu gỗ tính dòng KHÔNG mã theo m³, dòng CÓ mã theo ĐVT mua
 * (`deriveByTemplate` case 'wood'). Gắn mã mà không chốt `price_per` là lặng lẽ
 * đổi thành tiền của dòng — nên chốt cơ sở đang dùng TRƯỚC khi gắn mã, đúng như
 * form chốt `price_per` = `price_basis` đã lưu khi mở lại đơn.
 */
async function ganMaDongTuGo(
  user: User,
  template: PoTemplate,
  lines: PoLineInput[],
  poCode?: string,
): Promise<PoLineInput[]> {
  const daCap = new Map<string, string>()
  const out: PoLineInput[] = []
  // Tuần tự, không Promise.all: hai dòng cùng tên phải ra CÙNG một mã, và mã
  // kế tiếp đọc từ số lớn nhất đang dùng.
  for (const l of lines) {
    const name = l.line_name?.trim()
    if (l.material_id || l.line_kind === 'phi' || !name) {
      out.push(l)
      continue
    }
    const k = `${name.toLowerCase()}|${(l.line_unit ?? '').toLowerCase()}`
    const id =
      daCap.get(k) ??
      (await materialsService.ensureForFreeLine(user, { name, unit: l.line_unit ?? null }, poCode)) // prettier-ignore
    daCap.set(k, id)
    const giaTheo = l.price_per ?? deriveLine(template, l).price_basis
    out.push({ ...l, material_id: id, price_per: giaTheo })
  }
  return out
}

/**
 * TỔNG PHẦN CHIA PHẢI BẰNG SL ĐẶT (0185) — kiểm ở đây chứ không ở DB.
 *
 * Ràng buộc cứng ở DB sẽ chặn ngay giữa chừng một thao tác bình thường: người
 * soạn sửa SL đặt trước rồi mới sửa phần chia (hoặc ngược lại). Nhưng cũng
 * không được thả: chia lệch nghĩa là lệnh này hay lệnh kia nhận sai số, và cái
 * sai đó chỉ lộ ra ở bảng kê nhiều tuần sau.
 *
 * Kèm chặn lệnh lạ: chỉ được chia cho LSX chính hoặc LSX phụ CỦA CHÍNH ĐƠN NÀY.
 */
function assertSplits(lines: PoLineInput[], lsxIds: (string | null | undefined)[]): void {
  const hopLe = new Set(lsxIds.filter(Boolean) as string[])
  lines.forEach((l, i) => {
    const sp = l.lsx_split ?? []
    if (sp.length === 0) return
    const loi = splitProblem(l.qty_ordered, sp)
    if (loi) throw BadRequest(`Dòng ${i + 1}: ${loi}`)
    for (const s of sp) {
      if (!hopLe.has(s.production_order_id)) {
        throw BadRequest(`Dòng ${i + 1}: chia cho một lệnh không thuộc đơn này`)
      }
    }
  })
}

/** Trường mô tả của dòng đơn có thể chảy về danh mục (13/08/2026). */
function catalogLines(lines: PoLineInput[]) {
  return lines.map((l) => ({
    material_id: l.material_id ?? null,
    // Quy cách SUY từ dòng khi mẫu không có ô "Quy cách" (carton gõ lọt lòng,
    // kính/xốp gõ dimension_text) — xem specFromLine.
    spec: specFromLine(l),
    material_grade: l.material_grade ?? null,
    finish: l.finish ?? null,
    open_style: l.open_style ?? null,
    pcs_per_ctn: l.pcs_per_ctn ?? null,
    // Barem + đóng gói (29/08): gõ trên dòng thì cũng chảy về danh mục qua
    // CHÍNH hộp xác nhận, thay vì mỗi thứ một đường như trước.
    kg_per_m: l.weight_per_m ?? null,
    kg_per_unit: l.weight_per_unit ?? null,
    pack_size: l.pack_size ?? null,
    pack_unit: l.pack_unit ?? null,
    // m³/SP + Bảo hành — danh mục có cột từ 0178.
    m3_per_unit: l.m3_per_unit ?? null,
    warranty_text: l.warranty_text ?? null,
  }))
}

/**
 * DÒNG TỰ DO (0134) chỉ dành cho mẫu gỗ — các mẫu khác bắt buộc gắn vật tư
 * danh mục để tồn kho, giá mua gần nhất và sổ nhận hàng có chỗ bám.
 * Schema đã bắt "null thì phải có tên"; đây là lớp chặn THEO MẪU (schema không
 * biết template sau khi update fallback về mẫu cũ của đơn).
 */
function assertFreeLinesAllowed(template: PoTemplate, lines: PoLineInput[]): void {
  // Dòng PHÍ / DỊCH VỤ (0234) không bao giờ gắn vật tư — DB check cũng chặn.
  if (lines.some((l) => l.line_kind === 'phi' && l.material_id)) {
    throw BadRequest(
      'Dòng phí / dịch vụ không gắn mã vật tư — bỏ mã hoặc đổi thành dòng hàng',
    )
  }
  if (FREE_LINE_TEMPLATES.includes(template)) return
  // Mẫu khác: dòng HÀNG phải gắn vật tư; dòng phí / dịch vụ thì được mọi mẫu (0234).
  if (lines.some((l) => !l.material_id && l.line_kind !== 'phi')) {
    throw BadRequest(
      'Dòng hàng không gắn vật tư chỉ dùng được ở mẫu "Gỗ chi tiết theo m³" — khoản phí / dịch vụ thì thêm bằng "+ Phí / dịch vụ"',
    )
  }
}

/**
 * Chuẩn hoá + kiểm tra bộ LSX PHỤ (0125): bỏ trùng, bỏ trùng với LSX chính,
 * từng lệnh phải tồn tại và đã qua duyệt (cùng luật với LSX chính). Đơn ngoài
 * LSX mà gửi LSX phụ là dữ liệu mâu thuẫn — chặn thẳng.
 */
async function checkedExtraLsxIds(
  primaryLsxId: string | null,
  ids: string[] | undefined,
): Promise<string[]> {
  const list = [...new Set(ids ?? [])].filter((id) => id !== primaryLsxId)
  if (list.length === 0) return []
  if (!primaryLsxId) {
    throw BadRequest('Đơn ngoài LSX không gộp thêm LSX phụ được — chọn LSX chính trước')
  }
  for (const id of list) {
    const lsx = await productionRepo.findById(id)
    if (!lsx) throw NotFound('LSX phụ không tồn tại')
    if (lsx.status === 'pending_approval' || lsx.status === 'rejected') {
      throw BadRequest(`LSX ${lsx.code} chưa được Giám đốc duyệt — chưa đặt vật tư được`)
    }
  }
  return list
}

type DoiDau = {
  /** Gửi hàm DB — khoá vắng là giữ nguyên. */
  doi: Record<string, unknown>
  /** [cũ, mới] bằng chữ cho sổ điều chỉnh, tên ô ở `TEN_DOI`. */
  nhan: Record<string, [unknown, unknown]>
  template: PoTemplate
  currency: string
  heSo: number | null
  /** Lệnh chính + lệnh gộp SAU khi đổi. */
  lenh: string[]
}

/**
 * ĐỔI ĐẦU ĐƠN CỦA ĐƠN ĐÃ DUYỆT (0335) — kiểm từng ô theo `lib/po-doi-dau-don`, chỉ giữ lại
 * ô khác bản đang chạy. Hàm DB kiểm lại các ràng buộc cứng dưới khoá.
 */
async function tinhDoiDau(
  before: Po,
  lenhCu: string[],
  dau: PoDoiDau,
  rb: RangBuocDon,
): Promise<DoiDau> {
  const doi: DoiDau['doi'] = {}
  const nhan: DoiDau['nhan'] = {}
  const kq: DoiDau = {
    doi,
    nhan,
    template: (before.template ?? 'simple') as PoTemplate,
    currency: before.currency ?? 'VND',
    heSo: 1,
    lenh: lenhCu,
  }
  const chan = (o: 'ncc' | 'mau' | 'tien') => {
    const vi = chanDoi(o, rb)
    if (vi) throw BadRequest(vi, 'PO_ADJUST_INVALID')
  }

  if (dau.production_order_id !== undefined) {
    const lsxId = dau.production_order_id
    if (lsxId && lsxId !== before.production_order_id) {
      const lsx = await productionRepo.findById(lsxId)
      if (!lsx) throw NotFound('LSX không tồn tại')
      if (lsx.status === 'pending_approval' || lsx.status === 'rejected')
        throw BadRequest('LSX chưa được Giám đốc duyệt — chưa đặt vật tư được')
    }
    const phu = await checkedExtraLsxIds(lsxId, dau.extra_lsx_ids)
    const { project_id } = await hangMucCua(lsxId, dau.project_id, before.project_id)
    if (!lsxId && !project_id)
      throw BadRequest('Chọn lệnh sản xuất hoặc hạng mục ở ô "Cho việc"')
    const moi = [lsxId, ...phu].filter((x): x is string => !!x)
    const khac =
      lsxId !== before.production_order_id ||
      project_id !== (before.project_id ?? null) ||
      [...moi].sort().join() !== [...lenhCu].sort().join()
    if (khac) {
      const ten = async (lenh: string[], hm: string | null | undefined) => {
        if (lenh.length > 0) {
          const ds = await Promise.all(lenh.map((x) => productionRepo.findById(x)))
          return ds.map((x) => x?.code ?? '?').join(' + ')
        }
        const p = hm ? await projectsRepo.findById(hm) : null
        return p ? `${p.code} · ${p.name}` : (before.standalone_purpose ?? null)
      }
      Object.assign(doi, { production_order_id: lsxId, project_id, extra_lsx_ids: phu })
      nhan.cho_viec = await Promise.all([
        ten(lenhCu, before.project_id),
        ten(moi, project_id),
      ])
      kq.lenh = moi
    }
  }

  const nccMoi = dau.supplier_id && dau.supplier_id !== before.supplier_id ? dau.supplier_id : null // prettier-ignore
  if (nccMoi) {
    chan('ncc')
    const [cu, moi] = await Promise.all([
      suppliersRepo.findById(before.supplier_id),
      assertSupplierCanOrder(nccMoi),
    ])
    doi.supplier_id = nccMoi
    nhan.nha_cung_cap = [cu?.name ?? null, moi.name]
  }
  if (nccMoi || dau.marketplace_shop !== undefined) {
    const ncc = await suppliersRepo.findById(nccMoi ?? before.supplier_id)
    const san = truongSan(!!ncc?.is_marketplace, {
      marketplace_shop: keep(dau.marketplace_shop, before.marketplace_shop),
      marketplace_tracking_no: nccMoi ? null : before.marketplace_tracking_no,
    })
    if (ncc?.is_marketplace && !san.marketplace_shop)
      throw BadRequest('Mua trên sàn thì phải có tên shop')
    if (nccMoi || san.marketplace_shop !== (before.marketplace_shop ?? null)) {
      Object.assign(doi, san)
      if (san.marketplace_shop !== (before.marketplace_shop ?? null))
        nhan.ten_shop = [before.marketplace_shop ?? null, san.marketplace_shop]
    }
  }

  if (dau.template) {
    const [cu, moi] = await Promise.all([
      poFormsService.cuaDon(before.id),
      poFormsService.chup(dau.template, dau.form_id),
    ])
    const formCu = cu?.form_id ?? null
    if (dau.template !== kq.template || (dau.form_id ?? null) !== formCu) {
      chan('mau')
      nhan.mau_don = [
        cu?.form_name ?? poTemplateMeta(kq.template).label,
        moi?.form_name ?? poTemplateMeta(dau.template).label,
      ]
      kq.template = dau.template
      Object.assign(doi, { template: dau.template, mau: moi })
    }
  }

  const tyCu = before.fx_rate == null ? null : Number(before.fx_rate)
  const tien = dau.currency ?? kq.currency
  const doiTien = tien !== kq.currency
  const ty = tien === 'VND' ? null : keep(dau.fx_rate, doiTien ? null : tyCu)
  if (doiTien) {
    chan('tien')
    kq.heSo = heSoTien(
      { currency: kq.currency, fx_rate: tyCu },
      { currency: tien, fx_rate: ty },
    )
    nhan.tien_te = [kq.currency, tien]
    kq.currency = tien
    doi.currency = tien
  }
  if (ty !== tyCu) {
    if (ty == null && tien !== 'VND') throw BadRequest('Nhập tỷ giá của đơn')
    doi.fx_rate = ty
    nhan.ty_gia = [tyCu, ty]
  }
  return kq
}

/** Thuế và chiết khấu ghi xuống đơn sau một lần điều chỉnh. */
function thueCk(
  plan: ReturnType<typeof planAdjustment>,
  ghiChuCk: string | null | undefined,
): Record<string, unknown> {
  const h: Record<string, unknown> = {}
  const c = plan.headerChanges
  if (c?.vat_rate) h.vat_rate = c.vat_rate[1]
  if (c?.discount_amount) h.discount_amount = c.discount_amount[1]
  if (c?.discount_percent) h.discount_percent = c.discount_percent[1]
  if (c?.discount_after_vat) h.discount_after_vat = c.discount_after_vat[1]
  // Số tiền đã trừ luôn đi theo phép tính (% đổi theo dòng) — công nợ đọc thẳng cột này.
  if (plan.money.after.discountAmount !== plan.money.before.discountAmount)
    h.discount_amount = plan.money.after.discountAmount || null
  if (ghiChuCk !== undefined) h.discount_note = ghiChuCk?.trim() || null
  return h
}

/** Tiền trước / sau và danh sách đổi — phần vào sổ điều chỉnh. */
const banGhi = (plan: ReturnType<typeof planAdjustment>, currency: string) => ({
  currency,
  subtotal_before: plan.money.before.subtotal,
  subtotal_after: plan.money.after.subtotal,
  discount_before: plan.money.before.discountAmount,
  discount_after: plan.money.after.discountAmount,
  vat_before: plan.money.before.vatAmount,
  vat_after: plan.money.after.vatAmount,
  total_before: plan.money.before.grandTotal,
  total_after: plan.money.after.grandTotal,
  delta_by_price: plan.delta.byPrice,
  delta_by_qty: plan.delta.byQty,
  lines: plan.changes as unknown[],
  header_changes: plan.headerChanges,
})

const doiLoiDb = (e: unknown) =>
  e instanceof PoAdjustDbError
    ? e.stale
      ? Conflict(e.message, 'PO_ADJUST_STALE')
      : BadRequest(e.message, 'PO_ADJUST_INVALID')
    : e

/**
 * ROW-LEVEL (0128): thao tác GHI trên đơn chỉ dành cho NGƯỜI PHỤ TRÁCH
 * (`assigned_to`, đơn cũ chưa backfill thì rơi về `created_by`) — trừ trưởng
 * phòng Cung ứng (`supply.po.manage_any` ← permission `supply.lead`) và admin.
 * Gọi SAU `assertAction('supply.po.manage')` — cổng "là nhân sự cung ứng" vẫn
 * đứng trước, đây là lớp "đúng người" bên trong phòng.
 */
export async function assertPoOwner(
  user: User,
  po: { assigned_to: string | null; created_by: string | null },
): Promise<void> {
  if (user.role === 'admin') return
  if (await canAction(user, 'supply.po.manage_any')) return
  const ownerId = po.assigned_to ?? po.created_by
  if (ownerId === user.id) return
  const owner = ownerId ? await usersRepo.findById(ownerId) : null
  const label = owner?.name ?? owner?.email ?? 'người khác'
  throw Forbidden(
    `Đơn do ${label} phụ trách — chỉ người phụ trách hoặc trưởng phòng Cung ứng thao tác được`,
  )
}

/**
 * Người NHẬN thông báo duyệt PO: ai có quyền `supply.po.approve` thật (vai
 * director/…) ∪ admin (bypass không nằm trong role_permissions) — thay cho lọc
 * `role ∈ {admin, manager}` cũ vốn bắn cho mọi manager toàn công ty (G3).
 */
export async function approverIds(excludeUserId: string): Promise<string[]> {
  const [withPerm, users] = await Promise.all([
    rbacRepo.userIdsWithPermission('supply.po.approve'),
    usersRepo.list(),
  ])
  const ids = new Set(withPerm)
  for (const u of users) if (u.role === 'admin') ids.add(u.id)
  ids.delete(excludeUserId)
  return [...ids]
}

/**
 * TRƯỞNG PHÒNG CUNG ỨNG (05/11/2026 — bước "đã xem" trước Giám đốc): người có
 * permission `supply.lead` THẬT. Loại admin (vai admin được seed đủ mọi quyền —
 * không lọc là IT / Giám đốc lọt vào) và tài khoản đã xoá / khoá.
 */
export async function leadIds(): Promise<string[]> {
  const [withPerm, users] = await Promise.all([
    rbacRepo.userIdsWithPermission('supply.lead'),
    usersRepo.list(),
  ])
  const ok = new Set(
    users.filter((u) => u.role !== 'admin' && u.is_active !== false).map((u) => u.id),
  )
  return withPerm.filter((id) => ok.has(id))
}

/** Điều khoản/chữ ký bỏ trống → lấy mặc định của mẫu, để phiếu in không rỗng. */
function withTemplateDefaults(input: PoInput, template: PoTemplate) {
  const meta = poTemplateMeta(template)
  // Không gửi ô (client cũ) → câu của mẫu. Gửi ô TRỐNG = người soạn đã xoá câu đó: giữ
  // trống (27/12/2026) — trước đó xoá câu thanh toán rồi Lưu là câu mẫu tự hiện lại.
  const pick = (v: string | null | undefined, fallback: string) =>
    v === undefined ? fallback || null : v?.trim() || null
  return {
    terms_quality: pick(input.terms_quality, meta.terms.quality),
    terms_delivery_place: pick(input.terms_delivery_place, meta.terms.delivery_place),
    terms_payment: pick(input.terms_payment, meta.terms.payment),
    terms_invoice: pick(input.terms_invoice, meta.terms.invoice),
    terms_lead_time: pick(input.terms_lead_time, meta.terms.lead_time),
    signer_role: pick(input.signer_role, meta.signerRole),
  }
}

/**
 * GHI LẠI TOÀN BỘ ĐỢT GIAO của đơn từ kế hoạch khai trong form (28/08).
 *
 * Ghi ĐÈ cả bộ chứ không diff: sửa đơn nháp đi qua replaceLines (xoá rồi chèn)
 * nên po_line_id đổi hết — giữ đợt cũ là giữ con trỏ tới dòng đã biến mất.
 * Chạy SAU khi dòng đã nằm trong DB, và đọc lại chính bộ dòng ấy để ánh xạ.
 *
 * Đợt khai lúc soạn mang trạng thái 'planned' — bước "NCC xác nhận" sau đó vẫn
 * là nơi chốt cam kết thật, chỉ khác là nay nó SỬA một kế hoạch có sẵn thay vì
 * khai từ đầu.
 */
async function saveDraftShipments(
  poId: string,
  drafts: NonNullable<PoInput['shipments']>,
  userId: string,
): Promise<string | null> {
  await poShipmentsRepo.deleteByPo(poId)
  if (drafts.length === 0) return null
  const lines = await posRepo.listLines(poId)
  const mapped = mapDraftShipments(
    drafts,
    lines.map((l) => l.id),
  )
  if (mapped.length === 0) return null
  const v = validateShipments(
    mapped,
    lines.map((l) => ({
      id: l.id,
      qty_ordered: l.qty_ordered,
      name: l.material_name ?? l.line_name ?? '?',
    })),
  )
  if (v.errors.length > 0) throw BadRequest(v.errors.join(' · '))
  await poShipmentsRepo.insertMany(
    poId,
    mapped.map((sh, i) => ({
      seq: i + 1,
      expected_date: sh.expected_date,
      method: null,
      place: null,
      note: sh.note ?? null,
      lines: sh.lines,
    })),
    userId,
  )
  return earliestExpectedDate(
    mapped.map((sh) => ({ expected_date: sh.expected_date, status: 'planned' })),
  )
}

/**
 * VẾT LÝ DO (trả lại · dời hẹn · hạ về nháp · huỷ) → ghi chú Trao đổi NỘI BỘ.
 *
 * Trước 27/09/2026 vết này đóng lên `note` của đơn — mà `note` in NGUYÊN VĂN lên
 * phiếu gửi NCC, nên "[Trả lại để sửa] Giá cao hơn NCC khác" tới tay chính NCC
 * đó. Ghi thẳng repo (không qua docNotesService): đây là một phần của thao tác,
 * người làm thao tác là tác giả, không phát thông báo riêng — sự kiện của chính
 * thao tác đã báo người cần biết. Không nuốt lỗi: với huỷ đơn, đây là nơi DUY
 * NHẤT còn giữ lý do.
 */
export async function traceReason(
  user: User,
  poId: string,
  body: string | null,
): Promise<void> {
  if (!body) return
  await docNotesRepo.create(
    { doc_type: 'po', doc_id: poId, author_id: user.id, audience: 'internal', body },
    user.name ?? null,
  )
}

/**
 * ĐƠN ĐÃ RA KHỎI CỬA = giá đã chốt thật → cập nhật "giá mua gần nhất" của danh
 * mục (handler po.catalog — chỉ đơn VND, xem po-catalog-backfill). Bắn ở bước
 * gửi NCC, hoặc ở bước NCC xác nhận khi đơn đi thẳng từ "Đã duyệt".
 */
async function emitOrdered(user: User, before: Po) {
  const lines = await posRepo.listLines(before.id)
  await emit({
    name: 'po.ordered',
    po_id: before.id,
    code: before.code,
    currency: before.currency ?? 'VND',
    ordered_by: user.id,
    lines: lines.map((l) => ({ material_id: l.material_id, unit_price: l.unit_price })),
  })
}

/**
 * DUYỆT XONG TỰ SANG "CHỜ GIAO" (04/12/2026, chủ dự án: "bỏ qua một thao tác xác nhận
 * với nhà cung cấp, giảm thao tác khi hoàn thành một đơn hàng").
 *
 * Người mua gửi đơn qua Zalo/điện thoại ngoài hệ thống; bấm "NCC xác nhận" chỉ để ghi
 * lại một lời NCC đã nói. Nay Giám đốc duyệt là đơn đi thẳng approved → confirmed,
 * cùng hàng rào và dấu mốc như `confirm` (ordered_at = confirmed_at, sự kiện
 * po.ordered / po.confirmed, sổ hẹn giao).
 *
 * KHÔNG tự chuyển khi một hàng rào còn vướng — đơn ở lại "Đã duyệt" và nút tay vẫn
 * còn để gỡ: NCC bị khoá đặt, chưa có hẹn giao (không có ngày thì không đo được
 * trễ), đơn sàn (phải ghi mã đơn sàn + tiền đã trả). Lỗi ở bước này không được làm
 * hỏng lượt duyệt — duyệt đã ghi xong, nên nuốt lỗi và để đơn ở "Đã duyệt".
 */
async function tuChuyenChoGiao(user: User, po: Po): Promise<Po | null> {
  try {
    if (!po.expected_at) return null
    const supplier = await suppliersRepo.findById(po.supplier_id)
    if (!supplier || supplier.is_marketplace || supplierOrderBlock(supplier)) return null
    const now = new Date().toISOString()
    const next = await posRepo.patch(po.id, {
      status: 'confirmed',
      confirmed_at: now,
      ordered_at: now,
    })
    await poTrackingRepo.logCommits([
      {
        po_id: po.id,
        kind: 'ncc_xac_nhan' as const,
        date_after: po.expected_at.slice(0, 10),
        reason: 'Tự sang Chờ giao khi duyệt — chưa ghi cam kết riêng của NCC',
        created_by: user.id,
      },
    ])
    await emitOrdered(user, po)
    await emit({
      name: 'po.confirmed',
      po_id: po.id,
      code: po.code,
      supplier_name: supplier.name,
      expected: po.expected_at.slice(0, 10),
      confirmed_by: user.id,
    })
    return next
  } catch (e) {
    console.error(`[po] tự sang Chờ giao thất bại ${po.code}:`, e)
    return null
  }
}

export const posService = {
  /** Đọc: mọi NV đã đăng nhập (Kho nhận hàng, Kế toán xem phải trả…). */
  async list(_user: User, opts: Parameters<typeof posRepo.list>[0]) {
    return posRepo.list(opts)
  },

  /**
   * ĐỀ XUẤT cập nhật danh mục từ dòng đơn vừa lưu (13/08/2026): người soạn đã
   * gõ quy cách/vật liệu/cách mở… mà danh mục đang TRỐNG → route trả danh sách
   * này kèm response, form hiện hộp XÁC NHẬN — user chốt "không tự ghi ngầm";
   * bấm đồng ý mới ghi (qua /materials/enrich, nơi kiểm fill-empty lần nữa).
   */
  async catalogSuggestions(
    lines: PoLineInput[],
    /**
     * Tiền tệ đơn — có thì hộp hỏi luôn phần GIÁ MUA GẦN NHẤT (user chốt
     * 29/08: giá cũng phải xác nhận, không tự đè). Trước đây giá do handler
     * `po.ordered` tự ghi lúc gửi NCC, không hỏi ai.
     */
    currency?: string,
  ): Promise<CatalogSuggestion[]> {
    // MỘT lượt đọc cho cả đơn: hỏi từng mã nối đuôi nhau là 11 dòng mất thêm 2 giây (đo 27/12/2026).
    const materials = await materialsRepo.findByIds([
      ...linesByMaterial(catalogLines(lines)).keys(),
    ])
    return buildCatalogSuggestions(
      catalogLines(lines),
      materials,
      currency ? { currency, byMaterial: lastPriceUpdates(currency, lines) } : undefined,
    )
  },

  /**
   * LỊCH SỬ GIÁ MUA của một vật tư — đọc cùng mức với danh mục vật tư (mọi NV
   * đã đăng nhập; Kho đã thấy "giá mua gần nhất" trên lưới thì giấu lịch sử
   * chẳng để làm gì, mà lại là thứ duy nhất giải thích con số ấy ở đâu ra).
   */
  async materialPriceHistory(_user: User, materialId: string) {
    return posRepo.priceHistoryByMaterial(materialId)
  },

  /**
   * Đã về CÓ CHỨNG TỪ theo đợt (0153) — object thuần {đợt: {dòng: SL}} vì Map
   * không sống qua ranh giới server→client component.
   */
  async shipmentReceipts(_user: User, poId: string) {
    const m = await supplyRepo.receiptsByShipment(poId)
    const out: Record<string, Record<string, number>> = {}
    for (const [sid, per] of m) out[sid] = Object.fromEntries(per)
    return out
  },

  async detail(_user: User, id: string) {
    // Bốn truy vấn dưới chỉ cần MÃ đơn, không cần đầu đơn — chạy CÙNG LÚC với
    // findById thay vì chờ nó (bớt một lượt đi–về Supabase, ~150 ms, 28/09/2026).
    // Đơn không tồn tại thì chúng trả rỗng, vô hại.
    const [po, lines, rawStatus, extra_lsx, warehouse_docs, chup] = await Promise.all([
      posRepo.findById(id),
      posRepo.listLines(id),
      supplyRepo.lineStatus(id), // đặt / đã nhận / còn thiếu (BR-08, FR-SUP-05)
      posRepo.listExtraLsx(id), // LSX phụ gộp vào đơn (0125)
      supplyRepo.docsByPo(id), // PNK/phiếu trả — mốc timeline (GĐ3)
      poFormsService.cuaDon(id), // bộ cột chụp trên đơn (0333)
    ])
    if (!po) throw NotFound('Đơn đặt không tồn tại')
    // Lý do chốt thiếu (0154) — view đối chiếu không mang cột này; chỉ trang
    // chi tiết cần (tooltip trên badge) nên tra thêm một lượt, đúng các dòng chốt.
    const reasons = rawStatus.some((l) => l.closed_short_at != null)
      ? await posRepo.closedShortReasons(id)
      : new Map<string, string | null>()
    const status_lines = rawStatus.map((l) => ({
      ...l,
      closed_short_reason: reasons.get(l.id) ?? null,
    }))
    const mau = chup && { id: chup.form_id, name: chup.form_name, cols: chup.columns }
    return { po: { ...po, mau }, lines, status_lines, extra_lsx, warehouse_docs }
  },

  /**
   * Tạo PO (FR-SUP-02, BR-06): đúng 1 NCC; LSX gắn hoặc không (0076) —
   * gắn LSX = PO theo lệnh SX (LSX phải đã được GĐ duyệt), null = PO ngoài LSX
   * (tiêu hao/dùng chung). Sinh mã PO-YYYY-NNNN, vào trạng thái NHÁP (0116 —
   * chủ dự án chốt 05/08/2026, thay đặc tả 4.3 cũ "vào thẳng pending"): người
   * soạn xem lại / sửa / xoá tự do, bấm `submit` mới tới bàn duyệt của GĐ và
   * lúc đó mới notify — không làm phiền sếp bằng đơn còn đang gõ dở.
   */
  async create(user: User, input: PoInput): Promise<Po> {
    await assertAction(user, 'supply.po.manage')
    const supplier = await assertSupplierCanOrder(input.supplier_id)
    const lsxId = input.production_order_id ?? null
    let lsx: Awaited<ReturnType<typeof productionRepo.findById>> = null
    if (lsxId) {
      lsx = await productionRepo.findById(lsxId)
      if (!lsx) throw NotFound('LSX không tồn tại')
      if (lsx.status === 'pending_approval' || lsx.status === 'rejected') {
        throw BadRequest('LSX chưa được Giám đốc duyệt — chưa đặt vật tư được')
      }
    }

    const extraLsxIds = await checkedExtraLsxIds(lsxId, input.extra_lsx_ids)
    if (input.source_po_id && !(await posRepo.findById(input.source_po_id))) {
      throw BadRequest('Đơn gốc của đơn bổ sung không tồn tại')
    }

    const template = input.template ?? 'simple'
    const mau = await poFormsService.chup(template, input.form_id)
    // Dòng không mã ngoài mẫu gỗ = dòng phí — tab / nháp cũ gửi thiếu cờ (13/10/2026).
    input.lines = dongKhongMaLaPhi(template, input.lines)
    assertFreeLinesAllowed(template, input.lines)
    assertSplits(input.lines, [lsxId, ...extraLsxIds])
    const code = await posRepo.nextCode()
    input.lines = await ganMaDongTuGo(user, template, input.lines, code)
    const po = await posRepo.insert(
      {
        code,
        production_order_id: lsxId,
        supplier_id: input.supplier_id,
        status: 'draft',
        template,
        currency: input.currency,
        fx_rate: input.currency === 'VND' ? null : (input.fx_rate ?? null),
        vat_rate: input.vat_rate ?? null,
        price_includes_vat: input.price_includes_vat,
        discount_amount: input.discount_amount ?? null,
        discount_percent: input.discount_percent ?? null,
        discount_after_vat: !!input.discount_after_vat,
        discount_note: input.discount_note?.trim() || null,
        contract_no: input.contract_no ?? null,
        expected_at: input.expected_at ?? null,
        terms: input.terms ?? null,
        ...withTemplateDefaults(input, template),
        note: input.note ?? null,
        created_by: user.id,
        assigned_to: user.id,
        source_po_id: input.source_po_id ?? null,
        ...(await hangMucCua(lsxId, input.project_id)),
        ...truongSan(supplier.is_marketplace, input),
        invoice_waived_reason: input.invoice_waived_reason ?? null,
      },
      withDerived(template, input.lines),
    )
    if (extraLsxIds.length > 0) await posRepo.replaceExtraLsx(po.id, extraLsxIds)
    if (mau) await poFormsService.luuChup(po.id, mau)
    /*
     * KẾ HOẠCH CHIA ĐỢT khai ngay trong form (28/08). Ngày sớm nhất của bộ đợt
     * ghi đè "Hẹn giao" của đơn — có lịch đợt thì đó mới là ngày thật; để hai
     * chỗ nói hai ngày khác nhau là mời người đọc chọn nhầm.
     */
    if (input.shipments && input.shipments.length > 0) {
      const minDate = await saveDraftShipments(po.id, input.shipments, user.id)
      if (minDate && minDate !== po.expected_at) {
        return posRepo.patch(po.id, { expected_at: minDate })
      }
    }
    return po
  },

  /**
   * GỬI GĐ DUYỆT (0116): draft → pending_approval, và CHỈ lúc này mới notify
   * người duyệt — emit `po.submitted` chuyển từ create() sang đây.
   */
  async submit(user: User, id: string, opts: { note?: string | null } = {}): Promise<Po> {
    await assertAction(user, 'supply.po.manage')
    const before = await posRepo.findById(id)
    if (!before) throw NotFound('Đơn đặt không tồn tại')
    await assertPoOwner(user, before)
    await assertGuiDuyetDuoc(before)
    const [supplier, lsx, leads, approvers] = await Promise.all([
      suppliersRepo.findById(before.supplier_id),
      before.production_order_id
        ? productionRepo.findById(before.production_order_id)
        : Promise.resolve(null),
      leadIds(),
      approverIds(user.id),
    ])
    const po = await posRepo.patch(id, { status: 'pending_approval' })

    /*
     * TRƯỞNG PHÒNG XEM TRÊN NHÁP (luồng chốt 05/11/2026 chiều, 0294): đường
     * thường là NV "Gửi trưởng phòng xem" (`poReviewService.requestReview`) rồi
     * trưởng phòng "Đã xem — trình GĐ" — tức chính hàm này do trưởng phòng gọi,
     * kèm ghi chú. Trưởng phòng / quản trị gửi thì tính luôn là đã xem.
     * NV gọi thẳng hàm này = "Gửi thẳng GĐ" (khi cần, không bắt lý do): Giám đốc
     * được báo ngay, trưởng phòng được báo để biết (`po_sent_direct`).
     */
    const tuXem = user.role === 'admin' || leads.includes(user.id)
    await emit({
      name: 'po.submitted',
      po_id: po.id,
      code: po.code,
      supplier_name: supplier?.name ?? '—',
      lsx_code: lsx?.code ?? null,
      submitted_by: user.id,
      approver_ids: approvers,
      lead_ids: tuXem ? [] : leads,
    })
    // Ghi SAU emit: handler audit vừa ghi dòng `submitted`, dấu "đã xem" phải
    // đứng sau nó mới có hiệu lực (lib/po-review `reviewMark`).
    if (tuXem) {
      await approvalEventsRepo.log({
        entity_type: 'po',
        entity_id: po.id,
        entity_code: po.code,
        action: 'reviewed',
        actor_id: user.id,
        reason: opts.note?.trim() || null,
      })
    }
    return po
  },

  /**
   * RÚT VỀ NHÁP (0128 — 6.2b): đơn CHỜ DUYỆT không sửa trực tiếp nữa; muốn sửa
   * phải rút về nháp rồi gửi duyệt lại — con số Giám đốc thấy trong thông báo
   * luôn là con số cuối. Notify người duyệt để họ bỏ qua bản đã rút.
   */
  async withdraw(user: User, id: string): Promise<Po> {
    await assertAction(user, 'supply.po.manage')
    const before = await posRepo.findById(id)
    if (!before) throw NotFound('Đơn đặt không tồn tại')
    await assertPoOwner(user, before)
    if (before.status !== 'pending_approval') {
      throw BadRequest('Chỉ đơn đang chờ duyệt mới rút về nháp được')
    }
    const po = await posRepo.patch(id, { status: 'draft' })
    // 05/11/2026: báo cả trưởng phòng — đơn có thể đang nằm trong "Chờ tôi xem".
    const [approvers, leads] = await Promise.all([approverIds(user.id), leadIds()])
    await emit({
      name: 'po.withdrawn',
      po_id: po.id,
      code: po.code,
      withdrawn_by: user.id,
      approver_ids: [...new Set([...approvers, ...leads])].filter((x) => x !== user.id),
    })
    return po
  },

  /**
   * Sửa — CHỈ đơn NHÁP (0128 siết từ "nháp hoặc chờ duyệt"): đơn đã gửi duyệt
   * muốn sửa phải `withdraw` về nháp trước, để nội dung trên bàn GĐ không đổi
   * sau lưng thông báo. Sau duyệt là cam kết với GĐ/NCC — không sửa.
   */
  /**
   * SỬA ĐIỀU KHOẢN & GHI CHÚ — mở cho MỌI trạng thái trừ đã huỷ (kể cả đã về
   * đủ: ghi chú đối chiếu vẫn cần sửa được). Chỉ chữ trên phiếu, không đụng
   * dòng hàng/giá — thứ đó đi đường update() và bị khoá ngoài nháp.
   */
  async updateTerms(
    user: User,
    id: string,
    input: {
      contract_no?: string | null
      terms_quality?: string | null
      terms_delivery_place?: string | null
      terms_payment?: string | null
      terms_invoice?: string | null
      terms_lead_time?: string | null
      signer_role?: string | null
      note?: string | null
      marketplace_tracking_no?: string | null
      invoice_waived_reason?: string | null
    },
  ): Promise<Po> {
    await assertAction(user, 'supply.po.manage')
    const before = await posRepo.findById(id)
    if (!before) throw NotFound('Đơn đặt không tồn tại')
    await assertPoOwner(user, before)
    if (before.status === 'cancelled') {
      throw BadRequest('Đơn đã huỷ — hồ sơ đóng, không sửa nữa')
    }
    return posRepo.patch(id, {
      contract_no: input.contract_no ?? null,
      terms_quality: input.terms_quality ?? null,
      terms_delivery_place: input.terms_delivery_place ?? null,
      terms_payment: input.terms_payment ?? null,
      terms_invoice: input.terms_invoice ?? null,
      terms_lead_time: input.terms_lead_time ?? null,
      signer_role: input.signer_role ?? null,
      note: input.note ?? null,
      // 0279: không gửi = giữ; mã vận đơn chỉ sống trên đơn sàn (`truongSan`).
      invoice_waived_reason: keep(
        input.invoice_waived_reason,
        before.invoice_waived_reason,
      ),
      ...(input.marketplace_tracking_no !== undefined
        ? {
            marketplace_tracking_no: truongSan(
              !!(await suppliersRepo.findById(before.supplier_id))?.is_marketplace,
              { marketplace_tracking_no: input.marketplace_tracking_no },
            ).marketplace_tracking_no,
          }
        : {}),
    })
  },

  /**
   * SỬA CHIA LỆNH (10/10/2026, bản vẽ Chia lệnh Q5) — đơn ở MỌI trạng thái trừ
   * huỷ: chỉ thay phần chia SL theo lệnh của dòng. Không đổi SL, giá, tiền hay
   * thứ NCC cam kết (ngoài cột "Chia lệnh" trên phiếu), nên không qua điều chỉnh
   * đơn và không phải ký lại. Vết: một ghi chú NỘI BỘ "[Sửa chia lệnh] …" ở Trao
   * đổi của đơn — ai sửa, lúc nào, dòng nào đổi từ gì sang gì.
   */
  async updateLsxSplits(user: User, id: string, input: PoLsxSplitPatch) {
    await assertAction(user, 'supply.po.manage')
    const po = await posRepo.findById(id)
    if (!po) throw NotFound('Đơn đặt không tồn tại')
    await assertPoOwner(user, po)
    if (po.status === 'cancelled')
      throw BadRequest('Đơn đã huỷ — hồ sơ đóng, không sửa nữa')
    const [lines, extras] = await Promise.all([
      posRepo.listLines(id),
      posRepo.listExtraLsx(id),
    ])
    const { lsx_set: lsxSet } = await posRepo.printRefsByIds(
      po.production_order_id,
      extras,
    )
    if (lsxSet.length < 2)
      throw BadRequest('Đơn chỉ thuộc một lệnh — không có gì để chia')
    const hopLe = new Set(lsxSet.map((x) => x.id))
    const byId = new Map(lines.map((l, i) => [l.id, { l, i }]))
    const doi: string[] = []
    for (const it of input.lines) {
      const hit = byId.get(it.line_id)
      if (!hit) throw BadRequest('Có dòng không thuộc đơn này')
      const ten = hit.l.material_code || hit.l.material_name
      for (const sp of it.lsx_split) {
        if (!hopLe.has(sp.production_order_id))
          throw BadRequest(
            `Dòng ${hit.i + 1} (${ten}): chia cho một lệnh không thuộc đơn này`,
          )
      }
      const loi = splitProblem(Number(hit.l.qty_ordered), it.lsx_split)
      if (loi) throw BadRequest(`Dòng ${hit.i + 1} (${ten}): ${loi}`)
      const truoc = chiaLenhDong({ qty_ordered: Number(hit.l.qty_ordered), lsx_split: (hit.l as { lsx_split?: LsxSplit[] | null }).lsx_split ?? null }, lsxSet).join(' · ') // prettier-ignore
      const sau = chiaLenhDong({ qty_ordered: Number(hit.l.qty_ordered), lsx_split: it.lsx_split }, lsxSet).join(' · ') // prettier-ignore
      const chuaChiaTruoc = !(
        (hit.l as { lsx_split?: LsxSplit[] | null }).lsx_split ?? []
      ).length
      if (truoc !== sau || chuaChiaTruoc !== (it.lsx_split.length === 0))
        doi.push(
          `${ten}: ${chuaChiaTruoc ? 'chưa chia' : truoc} → ${it.lsx_split.length ? sau : 'chưa chia'}`,
        )
    }
    await posRepo.replaceLineSplits(input.lines)
    if (doi.length > 0) {
      await traceReason(user, id, `[Sửa chia lệnh] ${doi.join('; ')}`.slice(0, 4000))
    }
    return { changed: doi.length }
  },

  async update(user: User, id: string, input: PoInput): Promise<Po> {
    await assertAction(user, 'supply.po.manage')
    const [before, ncc] = await Promise.all([
      posRepo.findById(id),
      suppliersRepo.findById(input.supplier_id),
    ])
    if (!before) throw NotFound('Đơn đặt không tồn tại')
    await assertPoOwner(user, before)
    if (before.status !== 'draft') {
      throw BadRequest(
        before.status === 'pending_approval'
          ? 'Đơn đang chờ duyệt — bấm "Rút về nháp để sửa" rồi mới sửa được'
          : 'Chỉ đơn nháp mới sửa được',
      )
    }
    // Nháp đổi được "cho việc" (16/11/2026): lệnh SX ↔ hạng mục, hoặc sang lệnh khác.
    // Client luôn gửi production_order_id (null = ngoài lệnh); form cũ không gửi
    // (undefined) thì giữ nguyên lệnh đang có.
    const lsxId =
      input.production_order_id === undefined
        ? before.production_order_id
        : input.production_order_id
    if (lsxId && lsxId !== before.production_order_id) {
      const lsx = await productionRepo.findById(lsxId)
      if (!lsx) throw NotFound('LSX không tồn tại')
      if (lsx.status === 'pending_approval' || lsx.status === 'rejected') {
        throw BadRequest('LSX chưa được Giám đốc duyệt — chưa đặt vật tư được')
      }
    }
    // LSX phụ kiểm tra theo LSX chính MỚI của đơn.
    const extraLsxIds = await checkedExtraLsxIds(lsxId, input.extra_lsx_ids)
    // Đổi mẫu khi sửa đơn là hợp lệ (chọn nhầm mẫu lúc tạo) — dòng được dẫn xuất
    // lại theo mẫu mới, ô của mẫu cũ bị repo ghi null nên không sót số lạc.
    const template = input.template ?? before.template ?? 'simple'
    // Bộ cột (0333): chỉ chụp lại khi người soạn chọn mẫu, hoặc đổi cách tính tiền.
    const doiMau = input.form_id !== undefined || template !== before.template
    const mau = doiMau ? await poFormsService.chup(template, input.form_id) : null
    // Dòng không mã ngoài mẫu gỗ = dòng phí — tab / nháp cũ gửi thiếu cờ (13/10/2026).
    input.lines = dongKhongMaLaPhi(template, input.lines)
    assertFreeLinesAllowed(template, input.lines)
    input.lines = await ganMaDongTuGo(user, template, input.lines, before.code)
    // Đổi sang NCC khác lúc sửa nháp — NCC mới cũng phải đặt được.
    const supplier =
      input.supplier_id !== before.supplier_id
        ? await assertSupplierCanOrder(input.supplier_id)
        : ncc
    // Kiểm hết rồi mới ghi — phần chia sai mà đầu đơn đã ghi là lưu nửa chừng.
    assertSplits(input.lines, [lsxId, ...extraLsxIds])
    const po = await posRepo.patch(id, {
      supplier_id: input.supplier_id,
      template,
      currency: input.currency,
      // Đổi tiền tệ mà không gửi tỷ giá (tab cũ) thì bỏ: tỷ giá cũ là của ngoại tệ khác.
      fx_rate:
        input.currency === 'VND'
          ? null
          : keep(
              input.fx_rate,
              input.currency === before.currency ? before.fx_rate : null,
            ),
      vat_rate: input.vat_rate ?? null,
      price_includes_vat: input.price_includes_vat,
      discount_amount: input.discount_amount ?? null,
      discount_percent: input.discount_percent ?? null,
      discount_after_vat: !!input.discount_after_vat,
      discount_note: input.discount_note?.trim() || null,
      contract_no: input.contract_no ?? null,
      expected_at: input.expected_at ?? null,
      terms: input.terms ?? null,
      ...withTemplateDefaults(input, template),
      note: input.note ?? null,
      production_order_id: lsxId,
      ...(await hangMucCua(lsxId, input.project_id, before.project_id)),
      // Đổi NCC từ sàn sang NCC thường lúc sửa nháp → tên shop/mã vận đơn về null.
      // Client không GỬI ô nào (form cũ chưa có ô) thì giữ giá trị đang có.
      ...truongSan(!!supplier?.is_marketplace, {
        marketplace_shop: keep(input.marketplace_shop, before.marketplace_shop),
        marketplace_tracking_no: keep(input.marketplace_tracking_no, before.marketplace_tracking_no), // prettier-ignore
      }),
      invoice_waived_reason: keep(
        input.invoice_waived_reason,
        before.invoice_waived_reason,
      ),
    })
    // Ba bảng riêng, không cái nào chờ cái nào; đợt giao bên dưới thì phải chờ dòng mới.
    await Promise.all([
      posRepo.replaceLines(id, withDerived(template, input.lines)),
      doiMau ? poFormsService.luuChup(id, mau) : null,
      posRepo.replaceExtraLsx(id, extraLsxIds),
    ])
    /*
     * Đợt giao ghi lại CẢ BỘ mỗi lần sửa — replaceLines vừa xoá/chèn lại dòng
     * nên po_line_id đổi hết, đợt cũ trỏ vào dòng không còn tồn tại. Mảng RỖNG
     * nghĩa là người dùng bỏ chia đợt, cũng phải dọn sạch — nên điều kiện chỉ
     * hỏi "có gửi trường này không", không hỏi độ dài như lúc tạo.
     */
    if (input.shipments) {
      const minDate = await saveDraftShipments(id, input.shipments, user.id)
      if (minDate && minDate !== po.expected_at) {
        return posRepo.patch(id, { expected_at: minDate })
      }
    }
    return po
  },

  /**
   * GĐ duyệt / từ chối (BR-05 nửa đầu): pending_approval → approved | draft.
   * Từ chối TRẢ VỀ NHÁP (0128 — 6.3b, trước là cancelled): người soạn sửa theo
   * lý do rồi gửi lại, giữ số PO + lịch sử; người/lý do từ chối nằm ở
   * approval_events, note chỉ nhắc nhanh trên đơn.
   */
  async decide(
    user: User,
    id: string,
    decision: 'approve' | 'reject',
    reason?: string,
  ): Promise<Po> {
    await assertAction(user, 'supply.po.approve')
    const before = await posRepo.findById(id)
    if (!before) throw NotFound('Đơn đặt không tồn tại')
    if (before.status !== 'pending_approval') {
      throw BadRequest('Chỉ duyệt được đơn đang chờ duyệt')
    }
    /*
     * TỶ GIÁ CHỐT LÚC DUYỆT (0219): đơn ngoại tệ lấy dòng tỷ giá mới nhất ≤ hôm
     * nay và ghi cứng lên đơn. Bảng chưa có dòng nào thì vẫn duyệt — cột để
     * null, màn Tỷ giá của Kế toán bày đơn này ở "thiếu tỷ giá" + nút gán lại.
     * Chặn duyệt vì Kế toán chưa nhập tỷ giá là bắt Cung ứng chờ một việc
     * không phải của họ.
     *
     * Người soạn ĐÃ NHẬP tỷ giá cho đơn này (25/12/2026) thì giữ số đó.
     */
    /*
     * DUYỆT KHI TRƯỞNG PHÒNG CHƯA XEM (05/11/2026, chủ dự án chốt): vẫn duyệt
     * được, nhưng dòng vết ký mang dấu tường minh và trưởng phòng được báo. Phòng
     * không có trưởng phòng nào thì không có bước xem — không đánh dấu.
     */
    const leads = decision === 'approve' ? await leadIds() : []
    const chuaXem =
      leads.length > 0 && !reviewMark(await approvalEventsRepo.listByEntity('po', id))
    const fxDate = todayVn()
    const fxRate = decision === 'approve' ? (before.fx_rate ?? (await fxRatesRepo.rateAt(before.currency, fxDate))) : null // prettier-ignore
    const po = await posRepo.patch(
      id,
      decision === 'approve'
        ? {
            status: 'approved',
            approved_by: user.id,
            approved_at: new Date().toISOString(),
            fx_rate: fxRate,
            fx_date: fxRate == null ? null : fxDate,
          }
        : // KHÔNG đụng `note`: ô đó in lên phiếu gửi NCC. Lý do trả lại vào
          // Trao đổi nội bộ (traceReason) — ghi chú người soạn giữ nguyên.
          { status: 'draft' },
    )
    if (decision === 'reject')
      await traceReason(user, id, reasonLine('Trả lại để sửa', reason))
    // 0218 — đơn đã được quyết: câu hỏi của Giám đốc trên nó hết đối tượng.
    await docNotesRepo.resolveQuestions('po', id, user.id, 'decided')
    await emit({
      name: 'po.decided',
      po_id: id,
      code: before.code,
      decision: decision === 'approve' ? 'approved' : 'rejected',
      decided_by: user.id,
      owner_id: before.assigned_to ?? before.created_by,
      reason: chuaXem ? [DUYET_KHI_CHUA_XEM, reason?.trim()].filter(Boolean).join(' · ') : reason, // prettier-ignore
      unreviewed_lead_ids: chuaXem ? leads.filter((x) => x !== user.id) : [],
    })
    if (decision === 'approve') return (await tuChuyenChoGiao(user, po)) ?? po
    return po
  },

  /**
   * ⭐ BR-05 nửa sau: CHƯA DUYỆT THÌ KHÔNG GỬI ĐƯỢC CHO NCC.
   * approved → confirmed (NCC xác nhận, 06/10/2026 — bỏ qua bước gửi) → in_transit.
   * approved → ordered (gửi NCC) vẫn còn cho đường gửi gấp và đơn cũ.
   * partial/received do Kho tự cập nhật khi nhập hàng (BR-08).
   */
  async advance(
    user: User,
    id: string,
    to: 'ordered' | 'confirmed' | 'in_transit' | 'received',
  ): Promise<Po> {
    await assertAction(user, 'supply.po.manage')
    const before = await posRepo.findById(id)
    if (!before) throw NotFound('Đơn đặt không tồn tại')
    await assertPoOwner(user, before)

    const allowed: Record<string, string[]> = {
      ordered: ['approved'], // ⭐ BR-05: chỉ từ approved
      // Từ 06/10/2026 xác nhận được thẳng từ "Đã duyệt" — xem `confirm`.
      confirmed: ['approved', 'ordered'],
      in_transit: ['confirmed', 'ordered'],
      received: ['ordered', 'confirmed', 'in_transit', 'partial'],
    }
    if (!allowed[to].includes(before.status)) {
      throw BadRequest(
        to === 'ordered'
          ? 'BR-05: đơn phải được Giám đốc duyệt mới gửi được cho NCC'
          : `Không chuyển được từ "${before.status}" sang "${to}"`,
      )
    }
    // NCC XÁC NHẬN đi một cửa duy nhất (`confirm`): mốc confirmed_at, sổ hẹn
    // giao và — khi bỏ qua bước gửi — các hàng rào + sự kiện của bước gửi.
    if (to === 'confirmed') return posService.confirm(user, id, { shipments: [] })
    /*
      GỬI NCC PHẢI CÓ HẸN GIAO (17/09/2026).

      Hàng rào ở đây chứ không chỉ ở nút: màn cũ, file nạp liệu và mọi đường
      gọi API khác đều đi qua hàm này. Đo được 44/63 đơn trống `expected_at` —
      số đó tích lại vì không tầng nào hỏi.

      Chỉ chặn ở bước GỬI: nháp chưa cần ngày. Sửa bằng nút "Sửa" (mở hẹn
      giao tại chỗ, gọi `/reschedule`) rồi gửi lại — một bước, không phải
      làm lại đơn.
    */
    if (to === 'ordered') {
      const sup = await assertSupplierCanOrder(before.supplier_id)
      // Đơn sàn (0279) không có bước "gửi NCC" — đặt trong app là trả tiền luôn,
      // nên phải qua `confirm` để ghi mã đơn sàn + phiếu chi trả trước.
      if (sup.is_marketplace)
        throw BadRequest(
          'Đơn mua trên sàn: dùng nút "Đặt trên sàn" để ghi mã đơn và số tiền đã trả',
        )
    }
    if (to === 'ordered' && !before.expected_at) {
      throw BadRequest(
        'Đơn chưa có hẹn giao — bấm "Sửa" khai ngày dự kiến trước khi gửi NCC. Không có ngày thì không đo được trễ, và đơn không lên được lịch hàng về.',
      )
    }
    /**
     * "ĐÃ VỀ ĐỦ" bằng tay — cho đơn có DÒNG TỰ DO (gỗ/gia công 0134): dòng này
     * nghiệm thu ngoài sổ kho, không có phiếu nhập nào tự chốt, thiếu lối này
     * đơn treo "đang giao" vĩnh viễn. Luật: mọi DÒNG VẬT TƯ KHO (nếu có) phải
     * đã về đủ theo sổ — BR-08 giữ nguyên quyền quyết phần kho, con người chỉ
     * xác nhận phần tự do. Bản cũ chặn tuyệt đối khi "còn dòng vật tư kho" nên
     * đơn HỖN HỢP kẹt cả hai đường: sổ kho không bao giờ chốt (vì dòng tự do
     * không có movement), nút tay thì bị cấm.
     */
    if (to === 'received') {
      // qty_open (0154): dòng đã CHỐT THIẾU coi như xong — đơn hỗn hợp chốt
      // phần kho rồi thì nghiệm thu phần tự do được.
      const status = await supplyRepo.lineStatus(id)
      const missing = status.filter((l) => l.material_id != null && l.qty_open > 1e-6)
      if (missing.length > 0) {
        throw BadRequest(
          `Còn ${missing.length} dòng vật tư kho chưa về đủ — phần đó do phiếu nhập của Kho quyết định (BR-08), hoặc Chốt phần thiếu nếu NCC không giao nữa`,
        )
      }
    }
    const po = await posRepo.patch(id, {
      status: to,
      ...(to === 'ordered' ? { ordered_at: new Date().toISOString() } : {}),
    })
    if (to === 'ordered') await emitOrdered(user, before)
    return po
  },

  /**
   * NCC XÁC NHẬN ĐƠN (0152 — plan-po-giao-nhan GĐ1). NCC không đăng nhập: đây
   * là NV cung ứng ghi lại cam kết (ai hứa, kênh nào, giao mấy đợt, ngày nào).
   *
   * Chỉ từ `ordered` — chưa gửi thì chưa có gì để NCC xác nhận. `shipments`
   * RỖNG được phép (NCC ừ nhưng chưa chốt lịch, hoặc đơn toàn dòng tự do);
   * có đợt thì validate cứng: dòng phải thuộc đơn, Σ các đợt không vượt SL đặt
   * (hụt thì CẢNH BÁO ở UI, không chặn — NCC xác nhận thiếu là chuyện thật).
   *
   * `expected_at` của đơn đồng bộ = ngày đợt sớm nhất, để toàn bộ cảnh báo trễ
   * hiện có (assessPoLate, badge, Hàng sắp về) chạy nguyên không sửa dòng nào.
   */
  async confirm(
    user: User,
    id: string,
    input: {
      confirmed_note?: string | null
      method?: string | null
      place?: string | null
      shipments: ShipmentInput[]
      /** Đặt trên sàn (0279) — bắt buộc khi NCC là sàn. */
      san?: DatTrenSan
    },
  ): Promise<Po> {
    await assertAction(user, 'supply.po.manage')
    const before = await posRepo.findById(id)
    if (!before) throw NotFound('Đơn đặt không tồn tại')
    await assertPoOwner(user, before)
    /*
      BỎ BƯỚC "GỬI NCC" (06/10/2026, chủ dự án chốt): sau khi Giám đốc duyệt,
      nút chính là "NCC xác nhận" — đơn đi thẳng approved → confirmed ("Chờ
      giao"). Ngoài đời người mua gửi đơn qua Zalo/điện thoại rồi chờ NCC ừ; bấm
      "Gửi NCC" chỉ để rồi lại phải bấm "NCC xác nhận" là một bước không ai làm
      đúng lúc (đo 05/10: 23 đơn nằm "Đã gửi NCC" quá 2 ngày).

      Bỏ bước KHÔNG bỏ hàng rào của nó: NCC khoá đặt hàng thì chặn, chưa có hẹn
      giao (và cũng không khai đợt nào) thì chặn, `ordered_at` vẫn đóng dấu (mọi
      báo cáo "ngày đặt" đọc cột này) và sự kiện `po.ordered` vẫn bắn để danh
      mục cập nhật giá mua gần nhất. `ordered` vẫn sống cho đơn gửi gấp ký bù
      và đơn cũ đã gửi — xác nhận chúng như trước.
    */
    if (before.status !== 'ordered' && before.status !== 'approved') {
      throw BadRequest('Chỉ ghi NCC xác nhận cho đơn đã được Giám đốc duyệt')
    }
    const skipSend = before.status === 'approved'
    /*
     * ĐƠN SÀN (0279): bước này = bấm đặt trong app Shopee/Lazada. Sàn trừ tiền
     * ngay, nên ghi luôn mã đơn sàn + phiếu chi trả trước (trừ COD). Kiểm TRƯỚC
     * mọi thao tác ghi để thiếu thông tin thì không để lại gì dở dang.
     */
    const supplier = await suppliersRepo.findById(before.supplier_id)
    const san = supplier?.is_marketplace ? input.san : undefined
    if (supplier?.is_marketplace) {
      const why = datTrenSanLoi(input.san)
      if (why) throw BadRequest(why)
    }
    if (skipSend) {
      await assertSupplierCanOrder(before.supplier_id)
      if (!before.expected_at && input.shipments.length === 0) {
        throw BadRequest(
          'Đơn chưa có hẹn giao — bấm "Sửa" khai ngày NCC hứa giao trước khi ghi xác nhận. Không có ngày thì không đo được trễ, và đơn không lên được lịch hàng về.',
        )
      }
    }

    /*
     * GHI ĐÈ CẢ BỘ, không nối thêm (sửa 29/08/2026).
     *
     * Từ 28/08 người soạn chia đợt được ngay trong form — lịch ĐỀ NGHỊ in lên
     * phiếu gửi NCC. Bước này ghi lại CAM KẾT của NCC, tức bản chốt thay cho đề
     * nghị đó. Code cũ `insertMany` thẳng và đánh `seq: i + 1`: đơn đã có 2 đợt
     * đề nghị mà NCC xác nhận 2 đợt là thành BỐN bản ghi, seq trùng 1-2-1-2, và
     * `validateShipments` gọi không kèm `existing` nên tổng vượt SL đặt cũng
     * không ai chặn. Con số đó chảy thẳng vào "Hàng sắp về" và sổ nhận hàng.
     *
     * Xoá trước rồi chèn — cùng cách `saveDraftShipments` làm khi sửa đơn nháp.
     */
    if (input.shipments.length > 0) {
      const [lines, current] = await Promise.all([posRepo.listLines(id), poShipmentsRepo.listByPo(id)]) // prettier-ignore
      // KHÔNG xoá lịch cũ (P1, 27/09/2026) — xem `confirmReplacePlan`: đợt đề nghị
      // thành "đã thay" (giữ vết ngày mình cần), đợt đã có hàng giữ nguyên.
      const plan = confirmReplacePlan(current)
      const v = validateShipments(
        input.shipments,
        lines.map((l) => ({
          id: l.id,
          qty_ordered: l.qty_ordered,
          name: l.material_name,
        })),
        plan.keptQty,
      )
      if (v.errors.length > 0) throw BadRequest(v.errors.join(' · '))
      const stamp = `[Thay bằng cam kết NCC ${todayVn().split('-').reverse().join('/')}]`
      // SỔ HẸN GIAO (0213): lịch mình đề nghị bị thay — giữ ngày mình cần hàng.
      await poTrackingRepo.logCommits(
        plan.cancelIds.flatMap((sid) => {
          const old = current.find((x) => x.id === sid)
          return old ? [{ po_id: id, shipment_id: sid, kind: 'de_nghi' as const, date_before: old.expected_date, lines: old.lines, reason: 'Lịch đề nghị lúc soạn — thay bằng cam kết NCC', created_by: user.id }] : [] // prettier-ignore
        }),
      )
      for (const sid of plan.cancelIds) {
        const old = current.find((x) => x.id === sid)
        await poShipmentsRepo.patch(sid, { status: 'cancelled', note: [stamp, old?.note].filter(Boolean).join(' ') }) // prettier-ignore
      }
      await poShipmentsRepo.insertMany(
        id,
        input.shipments.map((s, i) => ({
          seq: plan.startSeq + i,
          expected_date: s.expected_date,
          method: input.method ?? null,
          place: input.place ?? null,
          note: s.note ?? null,
          lines: s.lines,
        })),
        user.id,
      )
    }
    await poTrackingRepo.logCommits(
      input.shipments.length > 0
        ? input.shipments.map((s) => ({ po_id: id, kind: 'ncc_xac_nhan' as const, date_after: s.expected_date, lines: s.lines, reason: input.confirmed_note ?? null, created_by: user.id })) // prettier-ignore
        : [{ po_id: id, kind: 'ncc_xac_nhan' as const, date_after: before.expected_at?.slice(0, 10) ?? null, reason: input.confirmed_note ?? 'NCC xác nhận cả đơn, không chia đợt', created_by: user.id }], // prettier-ignore
    )

    const minDate = earliestExpectedDate(
      input.shipments.map((s) => ({ expected_date: s.expected_date, status: 'planned' })),
    )
    const now = new Date().toISOString()
    const po = await posRepo.patch(id, {
      status: 'confirmed',
      confirmed_at: now,
      confirmed_note: input.confirmed_note ?? null,
      // Bỏ qua bước gửi: ordered_at = CÙNG mốc với confirmed_at — dòng thời gian
      // nhận ra dấu này để không bày thêm bước "Gửi NCC" chưa từng xảy ra.
      ...(skipSend ? { ordered_at: now } : {}),
      // Không có đợt thì giữ nguyên hẹn giao cũ — đừng xoá mốc của đơn.
      ...(minDate ? { expected_at: minDate } : {}),
      // Đơn sàn: mã đơn sàn vào ô số tờ NCC — mọi màn đang đọc cột này.
      ...(san
        ? {
            supplier_doc_no: san.order_no.trim(),
            marketplace_tracking_no: san.tracking_no?.trim() || before.marketplace_tracking_no || null, // prettier-ignore
          }
        : {}),
    })
    if (san && san.method !== 'cod') {
      await payablesRepo.insertPayment({
        supplier_id: before.supplier_id,
        po_id: id,
        amount: Number(san.amount),
        currency: before.currency ?? 'VND',
        paid_on: todayVn(),
        method: san.method,
        ref_no: san.order_no.trim(),
        note: `Trả trước khi đặt trên sàn${before.marketplace_shop ? ` — ${before.marketplace_shop}` : ''}`,
        kind: 'payment',
        // Nhân viên ứng: mặc định chính người bấm — họ là người cầm điện thoại đặt.
        paid_by_user_id: san.method === 'ung' ? (san.paid_by_user_id ?? user.id) : null,
        created_by: user.id,
      })
    }
    if (skipSend) await emitOrdered(user, before)
    // B8b: Kho được báo khi hẹn giao gần (handler lọc ≤ 3 ngày) — 0251.
    await emit({
      name: 'po.confirmed',
      po_id: id,
      code: before.code,
      supplier_name: before.supplier_name,
      expected: (minDate ?? before.expected_at)?.slice(0, 10) ?? null,
      confirmed_by: user.id,
    })
    return po
  },

  /** Kế hoạch giao của đơn — cho trang chi tiết + form nhập kho (GĐ2). */
  async listShipments(user: User, poId: string): Promise<PoShipment[]> {
    // Cùng mức lộ với chi tiết đơn: ai đăng nhập cũng xem được (chỉ đọc).
    void user
    return poShipmentsRepo.listByPo(poId)
  },

  /**
   * THÊM ĐỢT bổ sung sau khi đã xác nhận (NCC hẹn giao bù phần thiếu). Validate
   * cộng dồn với các đợt còn sống — tổng mọi đợt không vượt SL đặt.
   */
  async addShipments(
    user: User,
    poId: string,
    shipments: ShipmentInput[],
  ): Promise<void> {
    await assertAction(user, 'supply.po.manage')
    const before = await posRepo.findById(poId)
    if (!before) throw NotFound('Đơn đặt không tồn tại')
    await assertPoOwner(user, before)
    // Mở từ 'approved' (27/09/2026): lịch giao chốt với NCC qua điện thoại ngay
    // khi đơn duyệt xong, không phải đợi bước "NCC xác nhận" mới được ghi.
    if (!SHIPMENT_PO_STATUSES.includes(before.status)) {
      throw BadRequest('Chỉ thêm đợt cho đơn đã duyệt và chưa về đủ')
    }
    const [lines, existing, current] = await Promise.all([
      posRepo.listLines(poId),
      poShipmentsRepo.qtyByLine(poId),
      poShipmentsRepo.listByPo(poId),
    ])
    const v = validateShipments(
      shipments,
      lines.map((l) => ({ id: l.id, qty_ordered: l.qty_ordered, name: l.material_name })),
      existing,
    )
    if (v.errors.length > 0) throw BadRequest(v.errors.join(' · '))
    const start = nextSeq(current)
    await poShipmentsRepo.insertMany(
      poId,
      shipments.map((s, i) => ({
        seq: start + i,
        expected_date: s.expected_date,
        note: s.note ?? null,
        lines: s.lines,
      })),
      user.id,
    )
    await poTrackingRepo.logCommits(
      shipments.map((s) => ({ po_id: poId, kind: 'them_dot' as const, date_after: s.expected_date, lines: s.lines, reason: s.note ?? null, created_by: user.id })), // prettier-ignore
    )
    await this.syncExpectedAt(poId)
  },

  /**
   * Thao tác trên MỘT đợt: dời ngày (bắt lý do — đổi cam kết đã ghi), đánh dấu
   * xe tới cổng, huỷ đợt (bắt lý do). Sau mỗi thao tác động tới lịch thì đồng
   * bộ lại `expected_at` của đơn.
   */
  async shipmentAction(
    user: User,
    shipmentId: string,
    input: {
      action: 'reschedule' | 'arrived' | 'cancel' | 'edit' | 'split'
      expected_date?: string
      reason?: string
      lines?: { po_line_id: string; qty: number }[]
    },
  ): Promise<void> {
    await assertAction(user, 'supply.po.manage')
    const shipment = await poShipmentsRepo.findById(shipmentId)
    if (!shipment) throw NotFound('Đợt giao không tồn tại')
    const po = await posRepo.findById(shipment.po_id)
    if (!po) throw NotFound('Đơn đặt không tồn tại')
    await assertPoOwner(user, po)
    // Đơn đã về đủ / huỷ / còn nháp-chờ duyệt thì lịch giao không còn gì để sửa
    // (nháp sửa đợt ngay trong form soạn đơn).
    if (!SHIPMENT_PO_STATUSES.includes(po.status)) {
      throw BadRequest('Chỉ sửa đợt giao của đơn đã duyệt và chưa về đủ')
    }

    if (input.action === 'edit' || input.action === 'split') {
      if (shipment.status !== 'planned') {
        throw BadRequest('Chỉ sửa / lấy trước được đợt đang hẹn (chưa có xe tới)')
      }
      const lines = await posRepo.listLines(po.id)
      const names = new Map(
        lines.map((l) => [l.id, l.material_name ?? l.line_name ?? 'Dòng']),
      )
      const dmy = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
      const want = (input.lines ?? []).filter((l) => l.qty > 0)
      if (input.action === 'edit') {
        // Tổng các đợt SỐNG khác + bản mới của đợt này không vượt SL đặt.
        const others = await poShipmentsRepo.qtyByLine(po.id, shipmentId)
        const v = validateShipments(
          [{ expected_date: input.expected_date!, lines: want }],
          lines.map((l) => ({
            id: l.id,
            qty_ordered: l.qty_ordered,
            name: names.get(l.id)!,
          })),
          others,
        )
        if (v.errors.length > 0) throw BadRequest(v.errors.join(' · '))
        await poShipmentsRepo.replaceLines(shipmentId, want)
        await poShipmentsRepo.patch(shipmentId, {
          expected_date: input.expected_date!,
          note: `[Sửa đợt ${dmy(input.expected_date!)}] ${input.reason}${shipment.note ? ` · ${shipment.note}` : ''}`, // prettier-ignore
        })
        await poTrackingRepo.logCommits([{ po_id: po.id, shipment_id: shipmentId, kind: 'doi_hen', date_before: shipment.expected_date, date_after: input.expected_date!, lines: want, reason: `Sửa đợt: ${input.reason}`, created_by: user.id }]) // prettier-ignore
        if (input.expected_date!.slice(0, 10) !== shipment.expected_date.slice(0, 10)) {
          await emit({ name: 'po.rescheduled', po_id: po.id, code: po.code, supplier_name: po.supplier_name, from: shipment.expected_date.slice(0, 10), to: input.expected_date!.slice(0, 10), dot: `đợt ${shipment.seq}`, reason: input.reason ?? null, moved_by: user.id }) // prettier-ignore
        }
      } else {
        const s = splitShipmentLines(shipment.lines, want, names)
        if (s.errors.length > 0) throw BadRequest(s.errors.join(' · '))
        const seq = nextSeq(await poShipmentsRepo.listByPo(po.id))
        await poShipmentsRepo.replaceLines(shipmentId, s.remain)
        await poShipmentsRepo.insertMany(
          po.id,
          [{ seq, expected_date: input.expected_date!, note: `[Lấy trước từ đợt ${shipment.seq}] ${input.reason}`, lines: s.pulled }], // prettier-ignore
          user.id,
        )
        await poTrackingRepo.logCommits([{ po_id: po.id, kind: 'them_dot', date_after: input.expected_date!, lines: s.pulled, reason: `${SPLIT_REASON_PREFIX} ${shipment.seq}: ${input.reason}`, created_by: user.id }]) // prettier-ignore
      }
      await this.syncExpectedAt(po.id)
      return
    }

    if (input.action === 'arrived') {
      if (shipment.status !== 'planned') {
        throw BadRequest('Chỉ đánh dấu "xe tới" cho đợt đang hẹn')
      }
      await poShipmentsRepo.patch(shipmentId, { status: 'arrived' })
      return
    }
    if (shipment.status !== 'planned' && shipment.status !== 'arrived') {
      throw BadRequest('Đợt đã nhận xong / đã huỷ — không sửa được')
    }
    await poTrackingRepo.logCommits([
      input.action === 'reschedule'
        ? { po_id: po.id, shipment_id: shipmentId, kind: 'doi_hen', date_before: shipment.expected_date, date_after: input.expected_date ?? null, lines: shipment.lines, reason: input.reason ?? null, created_by: user.id } // prettier-ignore
        : { po_id: po.id, shipment_id: shipmentId, kind: 'huy_dot', date_before: shipment.expected_date, lines: shipment.lines, reason: input.reason ?? null, created_by: user.id }, // prettier-ignore
    ])
    if (input.action === 'reschedule') {
      const dmy = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
      await poShipmentsRepo.patch(shipmentId, {
        expected_date: input.expected_date!,
        note: `[Dời ${dmy(shipment.expected_date)}→${dmy(input.expected_date!)}] ${input.reason}${
          shipment.note ? ` · ${shipment.note}` : ''
        }`,
      })
      await emit({ name: 'po.rescheduled', po_id: po.id, code: po.code, supplier_name: po.supplier_name, from: shipment.expected_date.slice(0, 10), to: input.expected_date!.slice(0, 10), dot: `đợt ${shipment.seq}`, reason: input.reason ?? null, moved_by: user.id }) // prettier-ignore
    } else {
      await poShipmentsRepo.patch(shipmentId, {
        status: 'cancelled',
        note: `[Huỷ đợt] ${input.reason}${shipment.note ? ` · ${shipment.note}` : ''}`,
      })
    }
    await this.syncExpectedAt(shipment.po_id)
  },

  /** `expected_at` của đơn = ngày đợt CÒN SỐNG sớm nhất; hết đợt sống thì giữ mốc cũ. */
  async syncExpectedAt(poId: string): Promise<void> {
    await syncPoExpectedAt(poId)
  },

  /**
   * CHỐT PHẦN THIẾU (0154 — plan-cung-ung-kho-hoan-thien GĐ A). NCC giao 98/100
   * rồi báo "hết hàng, không giao nữa": Cung ứng (người phụ trách — luật 0128)
   * tuyên bố phần còn lại KHÔNG VỀ NỮA trên từng dòng (line_id) hoặc mọi dòng
   * còn thiếu (line_id bỏ trống), bắt buộc lý do.
   *
   * KHÔNG sửa số đã nhận — BR-08 giữ nguyên chủ quyền sổ kho; chỉ ghi
   * closed_short_* để view tính qty_open = 0. Hệ quả dây chuyền tự chạy:
   * refreshStatusFromReceipts đọc qty_open → đơn thoát 'partial'; đề xuất mua
   * hết bị "đã đặt" ảo đè (tự giục mua chỗ khác — đúng ý); đơn rời "Hàng sắp
   * về" + màn Nhập kho; đợt planned chỉ còn dòng đã chốt tự huỷ.
   *
   * `reopen`: mở lại dòng đã chốt (NCC đổi ý giao bù) — đơn 'received' tự quay
   * 'partial' qua refresh. Đơn chưa nhận được GÌ mà chốt hết phần thiếu = huỷ
   * đơn trá hình → chặn, chỉ đường sang "Huỷ đơn" (giữ ngữ nghĩa trạng thái:
   * received nghĩa là CÓ hàng về).
   */
  async closeShort(
    user: User,
    poId: string,
    input: { action: 'close' | 'reopen'; line_id?: string | null; reason?: string },
  ): Promise<void> {
    await assertAction(user, 'supply.po.manage')
    const before = await posRepo.findById(poId)
    if (!before) throw NotFound('Đơn đặt không tồn tại')
    await assertPoOwner(user, before)

    const EPS = 1e-6
    // View đã lọc dòng tự do (0134) — status chỉ gồm dòng vật tư kho.
    const status = await supplyRepo.lineStatus(poId)
    const anyReceived = status.some((l) => l.qty_received + (l.qty_khu_cho ?? 0) > EPS)

    if (input.action === 'reopen') {
      if (before.status === 'cancelled') {
        throw BadRequest('Đơn đã huỷ — không mở lại dòng được')
      }
      const line = status.find((l) => l.id === input.line_id)
      if (!line) throw NotFound('Dòng không tồn tại trong đơn')
      if (!line.closed_short_at) throw BadRequest('Dòng này chưa chốt thiếu')
      await posRepo.patchLineClosedShort(line.id, {
        closed_short_at: null,
        closed_short_by: null,
        closed_short_reason: null,
      })
      // Mở lại phần thiếu → đơn 'received' phải quay 'partial'. Chưa có phiếu
      // nhập nào thì đừng gọi refresh — nó sẽ dựng 'partial' cho đơn chưa về gì.
      if (anyReceived) await supplyRepo.refreshStatusFromReceipts(poId)
      return
    }

    if (!['ordered', 'confirmed', 'in_transit', 'partial'].includes(before.status)) {
      throw BadRequest(
        'Chỉ chốt thiếu cho đơn ĐÃ GỬI NCC và chưa kết thúc (đã gửi / NCC xác nhận / đang giao / về một phần)',
      )
    }
    const reason = input.reason?.trim()
    if (!reason) throw BadRequest('Chốt phần thiếu phải kèm lý do')

    const targets = input.line_id
      ? status.filter((l) => l.id === input.line_id)
      : status.filter((l) => l.qty_open > EPS)
    if (input.line_id) {
      const line = targets[0]
      if (!line) throw NotFound('Dòng không tồn tại trong đơn')
      if (line.closed_short_at) throw BadRequest('Dòng này đã chốt thiếu rồi')
      if (line.qty_open <= EPS) {
        throw BadRequest('Dòng này không còn thiếu — không có gì để chốt')
      }
    }
    if (targets.length === 0) {
      throw BadRequest('Đơn không còn dòng nào thiếu để chốt')
    }
    // Chưa nhận được gì + chốt nốt phần thiếu cuối = đơn "về đủ" với 0 hàng.
    const targetIds = new Set(targets.map((t) => t.id))
    const stillOpen = status.some((l) => l.qty_open > EPS && !targetIds.has(l.id))
    if (!anyReceived && !stillOpen) {
      throw BadRequest(
        'Đơn chưa nhận được hàng nào — NCC không giao gì nữa thì dùng "Huỷ đơn" (kèm lý do), không chốt thiếu',
      )
    }

    const now = new Date().toISOString()
    for (const t of targets) {
      await posRepo.patchLineClosedShort(t.id, {
        closed_short_at: now,
        closed_short_by: user.id,
        closed_short_reason: reason,
      })
    }

    // Đợt PLANNED chỉ gồm dòng đã chốt → tự huỷ (không còn gì để chờ). Đợt lẫn
    // dòng còn mở giữ nguyên; đợt 'arrived' (xe đã tới) không tự động đụng.
    const closedIds = new Set([
      ...targetIds,
      ...status.filter((l) => l.closed_short_at != null).map((l) => l.id),
    ])
    const shipments = await poShipmentsRepo.listByPo(poId)
    for (const s of shipments) {
      if (s.status !== 'planned' || s.lines.length === 0) continue
      if (s.lines.every((l) => closedIds.has(l.po_line_id))) {
        await poShipmentsRepo.patch(s.id, {
          status: 'cancelled',
          note: `[Chốt thiếu] ${reason}${s.note ? ` · ${s.note}` : ''}`,
        })
      }
    }
    await this.syncExpectedAt(poId)

    if (anyReceived) await supplyRepo.refreshStatusFromReceipts(poId)

    // Báo Kho (ngừng chờ lô này) + GĐ/QL. Người phụ trách là người bấm — khỏi báo.
    const [depts, users] = await Promise.all([departmentsRepo.list(), usersRepo.list()])
    const whDeptIds = new Set(
      depts.filter((d) => d.workspace_id === 'warehouse').map((d) => d.id),
    )
    const notifyIds = users
      .filter(
        (u) =>
          u.id !== user.id &&
          (u.role === 'admin' ||
            u.role === 'manager' ||
            (u.department_id != null && whDeptIds.has(u.department_id))),
      )
      .map((u) => u.id)
    const summary = targets
      .map((t) =>
        `${t.material_name}: thiếu ${t.qty_open.toLocaleString('vi-VN')} ${t.material_unit}`.trim(),
      )
      .join(' · ')
    await emit({
      name: 'po.closed_short',
      po_id: poId,
      code: before.code,
      closed_by: user.id,
      reason,
      summary,
      notify_ids: notifyIds,
    })
  },

  /**
   * DỜI HẸN GIAO của đơn đã duyệt/đã gửi — thao tác HẸP, chỉ đụng `expected_at`.
   *
   * Vì sao không mở lại `update`: sau khi duyệt, giá và dòng hàng là cam kết với
   * Giám đốc và bản NCC đang cầm. Nhưng ngày giao thì đổi thật và đổi thường
   * xuyên; không có đường ghi lại thì người dùng phải chọn giữa để ngày sai trên
   * hệ thống (cảnh báo "quá hẹn" kêu oan) hoặc huỷ đơn tạo lại (mất số PO đã gửi
   * NCC). Cả hai đều tệ hơn là cho dời ngày kèm lý do và ghi vết.
   */
  async reschedule(
    user: User,
    id: string,
    input: { expected_at: string; reason: string },
  ): Promise<Po> {
    await assertAction(user, 'supply.po.manage')
    const before = await posRepo.findById(id)
    if (!before) throw NotFound('Đơn đặt không tồn tại')
    await assertPoOwner(user, before)
    const guard = canReschedule(before.status)
    if (!guard.ok) throw BadRequest(guard.reason)

    const reason = input.reason.trim()
    await poTrackingRepo.logCommits([{ po_id: id, kind: 'doi_hen_don', date_before: before.expected_at?.slice(0, 10) ?? null, date_after: input.expected_at.slice(0, 10), reason: reason || null, created_by: user.id }]) // prettier-ignore
    const po = await posRepo.patch(id, { expected_at: input.expected_at })
    // Đợt chưa giao trượt theo cùng số ngày — không thì thao tác đợt kế tiếp
    // (syncExpectedAt) kéo mốc về ngày cũ, lần dời mất im lặng.
    const moves = shiftPlannedShipments(await poShipmentsRepo.listByPo(id), before.expected_at?.slice(0, 10) ?? null, input.expected_at.slice(0, 10)) // prettier-ignore
    for (const m of moves) await poShipmentsRepo.patch(m.id, { expected_date: m.to })
    if (moves.length)
      await poTrackingRepo.logCommits(moves.map((m) => ({ po_id: id, shipment_id: m.id, kind: 'doi_hen' as const, date_before: m.from, date_after: m.to, reason: reason ? `Dời theo cả đơn: ${reason}` : 'Dời theo cả đơn', created_by: user.id }))) // prettier-ignore
    await traceReason(user, id, rescheduleNote(before.expected_at, input.expected_at, reason)) // prettier-ignore
    await emit({ name: 'po.rescheduled', po_id: id, code: before.code, supplier_name: before.supplier_name, from: before.expected_at?.slice(0, 10) ?? null, to: input.expected_at.slice(0, 10), dot: null, reason: reason || null, moved_by: user.id }) // prettier-ignore
    return po
  },

  /**
   * HẠ ĐƠN ĐÃ GỬI VỀ NHÁP ĐỂ SỬA — đường sửa sai dữ liệu, không phải đường tắt.
   *
   * Luật gốc (`update` chỉ mở ở nháp) giả định mọi đơn sinh ra trong hệ thống và
   * đi tuần tự từ nháp. Đợt nhập lại dữ liệu 09/2026 phá giả định đó: 19 đơn của
   * tháng 6–9 vào thẳng trạng thái "đã gửi" vì ngoài đời đã gửi rồi, và khi đối
   * chiếu tìm ra số gõ sai thì không còn đường nào sửa ngoài huỷ đơn tạo lại —
   * mất số PO thật đã gửi NCC.
   *
   * Bốn hàng rào ở `lib/po-reopen.ts` (thuần, 14 test). Cứng nhất: ĐÃ CÓ PHIẾU
   * NHẬP KHO THÌ KHÔNG, vì `update` xoá rồi ghi lại dòng nên phiếu nhập trỏ
   * `po_line_id` sẽ mồ côi.
   *
   * Dùng lại event `po.withdrawn`: với người duyệt thì hai việc này giống nhau —
   * bản họ đã gật không còn hiệu lực, đừng xử lý thông báo cũ nữa.
   */
  async reopenForEdit(user: User, id: string, reason: string): Promise<Po> {
    await assertAction(user, 'supply.po.manage')
    const before = await posRepo.findById(id)
    if (!before) throw NotFound('Đơn đặt không tồn tại')
    if (!reason.trim()) throw BadRequest('Phải ghi lý do hạ đơn về nháp')

    const privileged =
      user.role === 'admin' ||
      (await canAction(user, 'supply.po.manage_any')) ||
      (await canAction(user, 'supply.po.approve'))
    const [status, docs] = await Promise.all([
      supplyRepo.lineStatus(id),
      supplyRepo.docsByPo(id),
    ])
    const guard = canReopenForEdit({
      status: before.status,
      receivedQty: status.reduce((a, l) => a + Number(l.qty_received ?? 0), 0),
      warehouseDocs: docs.length,
      privileged,
    })
    if (!guard.ok) throw BadRequest(guard.reason)

    // Tỷ giá lấy từ bảng Kế toán thì duyệt lại là chốt lại theo ngày mới (0219); số
    // người soạn tự nhập cho đơn (khác bảng) thì giữ — xoá là mất công họ gõ.
    const tuNhap =
      before.fx_rate != null &&
      before.fx_date != null &&
      Number(before.fx_rate) !==
        (await fxRatesRepo.rateAt(before.currency, before.fx_date))

    const po = await posRepo.patch(id, {
      status: 'draft',
      approved_by: null,
      approved_at: null,
      fx_rate: tuNhap ? before.fx_rate : null,
      fx_date: null,
      ordered_at: null,
      confirmed_at: null,
      /*
        XOÁ LUÔN GHI CHÚ XÁC NHẬN của NCC (bổ sung 16/09/2026): đơn hạ về nháp
        rồi sẽ phải đi lại cửa "NCC xác nhận", mà lượt xác nhận cũ nói về một
        bản dòng hàng sắp bị sửa. Để lại là đơn nháp vẫn đeo câu "NCC đã xác
        nhận ngày …" của bản không còn tồn tại.
      */
      confirmed_note: null,
    })
    await traceReason(user, id, reopenNote(before.status, reason))
    /*
      SỰ KIỆN RIÊNG, không mượn `po.withdrawn` (sửa 16/09/2026).

      Hai việc khác nghĩa: rút về nháp là người soạn tự rút bản CHƯA ai duyệt;
      hạ về nháp là gỡ chữ ký của một bản ĐÃ duyệt. Mượn chung một sự kiện thì
      dòng thời gian của đơn ghi "Rút về nháp" cho cả hai, và người duyệt đọc
      thông báo tưởng mình chưa từng ký. 0201 nới hai check constraint để vết
      `reopened` và thông báo `po_reopened` ghi được — thiếu nó thì handler
      nuốt lỗi IM LẶNG và dòng thời gian trống trơn.
    */
    await emit({
      name: 'po.reopened',
      po_id: po.id,
      code: po.code,
      from_status: before.status,
      reopened_by: user.id,
      reason: reason.trim(),
      approver_ids: await approverIds(user.id),
    })
    return po
  },

  /**
   * ĐIỀU CHỈNH ĐƠN ĐÃ GỬI (0210, chốt 25/09/2026) — sửa tại chỗ, không hạ về
   * nháp, không duyệt lại. Phần chênh vào sổ phát sinh (lần N, tách vì giá /
   * vì lượng) cho kế toán; người duyệt nhận thông báo.
   *
   * Khác `update` (đơn nháp) ở chỗ sống còn: dòng giữ nguyên id. `update` xoá
   * rồi chèn lại dòng — trên đơn đang chạy nó xoá đợt giao, phần chia lệnh và
   * làm phiếu nhập / hoá đơn NCC mồ côi. Ghi qua hàm DB một giao dịch, hàm đó
   * kiểm lại ràng buộc cứng dưới khoá (Kho có thể vừa nhập thêm).
   */
  async adjust(
    user: User,
    id: string,
    input: {
      base_seq: number
      reason: string
      cause: string
      lsx_ids?: string[]
      vat_rate?: number | null
      discount_amount?: number | null
      discount_percent?: number | null
      discount_after_vat?: boolean | null
      discount_note?: string | null
      /** Đầu đơn đổi (0335) — vắng ô nào giữ ô đó. */
      dau?: PoDoiDau
      lines: (PoLineInput & { id?: string | null })[]
    },
  ): Promise<{ po: Po; seq: number; delta_total: number }> {
    await assertAction(user, 'supply.po.manage')
    const before = await posRepo.findById(id)
    if (!before) throw NotFound('Đơn đặt không tồn tại')
    await assertPoOwner(user, before)
    const gate = canAdjust(before.status)
    if (!gate.ok) throw BadRequest(gate.reason)
    // Về đủ (0280): chỉ đổi giá, phiếu nhập kho định giá lại theo.
    const chiGia = gate.chiGia
    /*
      Bản client đang cầm đã cũ (có người vừa điều chỉnh) → báo tải lại TRƯỚC:
      lỗi theo dòng tính trên bản cũ là lỗi ma. Hàm DB vẫn kiểm lại dưới khoá.
    */
    const last = await poAdjustmentsRepo.lastSeq(id)
    if (last !== input.base_seq) {
      throw Conflict(
        `Đơn vừa được điều chỉnh (lần ${last}) trong lúc bạn đang sửa — tải lại đơn rồi sửa tiếp`,
        'PO_ADJUST_STALE',
      )
    }

    const [extra, lines] = await Promise.all([
      posRepo.listExtraLsx(id),
      posRepo.listLines(id),
    ])
    const doiVatTu = input.lines.some((l) => l.id && (lines.find((x) => x.id === l.id)?.material_id ?? null) !== (l.material_id ?? null)) // prettier-ignore
    const rb =
      input.dau || doiVatTu
        ? await poAdjustmentsRepo.rangBuoc(
            id,
            lines.map((l) => l.id),
          )
        : KHONG_VUONG
    const lenhCu = [before.production_order_id, ...extra.map((x) => x.id)].filter((x): x is string => !!x) // prettier-ignore
    const dau = await tinhDoiDau(before, lenhCu, input.dau ?? {}, rb)
    const template = dau.template
    // Dòng không mã ngoài mẫu gỗ = dòng phí — tab / nháp cũ gửi thiếu cờ (13/10/2026).
    input.lines = dongKhongMaLaPhi(template, input.lines)
    assertFreeLinesAllowed(template, input.lines)
    // Đơn về đủ không bày bảng chia lệnh: phần chia cũ tự theo lệnh mới.
    if (chiGia)
      input.lines = input.lines.map((l) => ({
        ...l,
        lsx_split: chiaTheoLenhMoi(
          lines.find((x) => x.id === l.id)?.lsx_split ?? [],
          lenhCu,
          dau.lenh,
        ),
      }))
    assertSplits(input.lines, dau.lenh)
    // Chỉ dòng MỚI: dòng cũ còn trống mã do script gắn bù, đổi vật tư của dòng
    // đã có là việc của luật điều chỉnh, không phải của bước cấp mã.
    const moi = await ganMaDongTuGo(user, template, input.lines.filter((l) => !l.id), before.code) // prettier-ignore
    let iMoi = 0
    input.lines = input.lines.map((l) => (l.id ? l : moi[iMoi++]))

    const [status, shipments] = await Promise.all([
      supplyRepo.lineStatus(id),
      poShipmentsRepo.listByPo(id),
    ])
    const receivedBy = new Map(status.map((s) => [s.id, Number(s.qty_received ?? 0)]))
    const plannedBy = new Map<string, number>()
    for (const s of shipments) {
      if (s.status !== 'planned' && s.status !== 'arrived') continue
      for (const l of s.lines)
        plannedBy.set(l.po_line_id, (plannedBy.get(l.po_line_id) ?? 0) + l.qty)
    }
    const invoiced = await poAdjustmentsRepo.invoicedLineIds(lines.map((l) => l.id))
    const beforeById = new Map(lines.map((l) => [l.id, l]))
    const derived = input.lines.map((l) => {
      const x = { ...l, ...deriveLine(template, l) }
      const cu = chiGia && l.id ? beforeById.get(l.id) : undefined
      // Đơn về đủ: SL quy đổi đã chốt theo phiếu nhập, không dẫn xuất lại.
      return cu && cu.price_basis === x.price_basis && Number(cu.qty_ordered) === Number(l.qty_ordered) // prettier-ignore
        ? { ...x, qty2: cu.qty2, unit2: cu.unit2 }
        : x
    })
    const newMatIds = derived
      .filter(
        (l) => l.material_id && beforeById.get(l.id ?? '')?.material_id !== l.material_id,
      ) // prettier-ignore
      .map((l) => l.material_id!)
    const labels = await poAdjustmentsRepo.materialLabels(newMatIds)

    const beforeLines = lines.map((l) => ({
      ...l,
      code: l.material_id ? l.material_code : null,
      name: l.material_name ?? l.line_name ?? '?',
      unit: l.material_unit ?? l.line_unit ?? null,
      received: receivedBy.get(l.id) ?? 0,
      planned: plannedBy.get(l.id) ?? 0,
      invoiced: invoiced.has(l.id),
      coPhieu: rb.dongCoHang.includes(l.id),
    }))
    const plan = planAdjustment({
      currency: dau.currency,
      heSo: dau.heSo,
      doiDau: dau.nhan,
      priceIncludesVat: !!before.price_includes_vat,
      before: {
        header: {
          vatRate: before.vat_rate,
          discount: before.discount_amount,
          discountPercent: before.discount_percent,
          discountAfterVat: before.discount_after_vat,
        },
        lines: beforeLines,
      },
      after: {
        header: {
          vatRate: input.vat_rate === undefined ? before.vat_rate : input.vat_rate,
          discount:
            input.discount_amount === undefined
              ? before.discount_amount
              : input.discount_amount,
          discountPercent:
            input.discount_percent === undefined
              ? before.discount_percent
              : input.discount_percent,
          discountAfterVat:
            input.discount_after_vat == null
              ? before.discount_after_vat
              : input.discount_after_vat,
        },
        lines: derived.map((l) => {
          const dong = l.id ? beforeById.get(l.id) : undefined
          const cu = dong && (dong.material_id ?? null) === (l.material_id ?? null) ? dong : undefined // prettier-ignore
          const m = l.material_id ? labels.get(l.material_id) : undefined
          return {
            ...l,
            price_basis: l.price_basis ?? 'unit',
            qty2: l.qty2 ?? null,
            unit_price: l.unit_price ?? null,
            material_id: l.material_id ?? null,
            code: cu ? (cu.material_id ? cu.material_code : null) : (m?.code ?? null),
            name: cu
              ? (cu.material_name ?? cu.line_name ?? '?')
              : (m?.name ?? l.line_name ?? '?'),
            unit: cu
              ? (cu.material_unit ?? cu.line_unit ?? null)
              : (m?.unit ?? l.line_unit ?? null),
          }
        }),
      },
    })
    if (plan.errors.length > 0)
      throw BadRequest(plan.errors.join(' · '), 'PO_ADJUST_INVALID')
    if (chiGia) {
      const loc = locChiGia(plan)
      const loi = loiChiGia(loc, beforeLines)
      if (loi.length > 0) throw BadRequest(loi.join(' · '), 'PO_ADJUST_INVALID')
      return this.adjustGiaVeDu(user, before, input, loc, dau)
    }

    const row = (l: PoLineInput & { sort_order: number }) => {
      const tpl: Record<string, unknown> = {}
      for (const k of TEMPLATE_LINE_COLS) tpl[k] = l[k] ?? null
      return {
        material_id: l.material_id ?? null,
        line_name: l.line_name ?? null,
        line_unit: l.line_unit ?? null,
        line_kind: l.line_kind ?? null,
        qty_ordered: l.qty_ordered,
        unit_price: l.unit_price ?? null,
        price_basis: l.price_basis ?? 'unit',
        spec: l.spec ?? null,
        qty2: l.qty2 ?? null,
        unit2: l.unit2 ?? null,
        note: l.note ?? null,
        sort_order: l.sort_order,
        ...tpl,
      }
    }
    const splits = [
      ...plan.updates.flatMap(
        (l) =>
        (l.lsx_split ?? []).map((s) => ({ line_id: l.id, production_order_id: s.production_order_id, qty: s.qty })), // prettier-ignore
      ),
      ...plan.inserts.flatMap(
        (l) =>
        (l.lsx_split ?? []).map((s) => ({ sort_order: l.sort_order, production_order_id: s.production_order_id, qty: s.qty })), // prettier-ignore
      ),
    ]
    let seq: number
    try {
      seq = await poAdjustmentsRepo.apply({
        poId: id,
        baseSeq: input.base_seq,
        actorId: user.id,
        reason: input.reason.trim(),
        cause: input.cause,
        lsxIds: [...new Set(input.lsx_ids ?? [])],
        updates: plan.updates.map((l) => ({ id: l.id, ...row(l as PoLineInput & { sort_order: number }) })), // prettier-ignore
        inserts: plan.inserts.map((l) => row(l as PoLineInput & { sort_order: number })),
        deleteIds: plan.deleteIds,
        splits,
        header: thueCk(plan, input.discount_note),
        doi: dau.doi,
        record: banGhi(plan, dau.currency),
      })
    } catch (e) {
      throw doiLoiDb(e)
    }

    // Đơn đang về một phần mà bớt SL xuống đúng phần đã nhận → về đủ.
    if (before.status === 'partial') await supplyRepo.refreshStatusFromReceipts(id)
    const po = (await posRepo.findById(id)) ?? before
    await emit({
      name: 'po.adjusted',
      po_id: id,
      code: before.code,
      seq,
      adjusted_by: user.id,
      reason: input.reason.trim(),
      cause: input.cause,
      currency: dau.currency,
      delta_total: plan.delta.total,
      total_after: plan.money.after.grandTotal,
      thay_doi: cauDoiDauDon(dau.nhan),
      // Báo người đã ký duyệt đơn này; đơn nạp tay không có người ký thì báo
      // mọi người có quyền duyệt. Hàng đã về mà đổi NCC, tỷ giá thì công nợ, giá trị
      // tồn đổi theo nên báo cả Kế toán.
      notify_ids: [
        ...new Set([
          ...(before.approved_by ? [before.approved_by] : await approverIds(user.id)),
          ...(before.status === 'partial' && (dau.nhan.nha_cung_cap || dau.nhan.ty_gia)
            ? await rbacRepo.userIdsWithPermission('accounting.payable.manage')
            : []),
        ]),
      ].filter((x) => x !== user.id),
    })
    return { po, seq, delta_total: plan.delta.total }
  },

  /**
   * ĐIỀU CHỈNH GIÁ ĐƠN ĐÃ VỀ ĐỦ (0280, bản vẽ duyệt 28/10/2026) — nhánh của
   * `adjust` sau khi `loiChiGia` đã chặn mọi thứ ngoài giá. Hàm DB đổi giá, định
   * giá lại phiếu nhập / trả của đúng các dòng đó, đổi ô chữ và đầu đơn (0335), ghi sổ
   * điều chỉnh trong một giao dịch; ảnh chụp từng phiếu (giá trước → sau) đi vào `lines` của sổ.
   *
   * Báo người duyệt đơn VÀ Kế toán (Q3): công nợ theo hàng nhận vừa đổi số.
   */
  async adjustGiaVeDu(
    user: User,
    before: Po,
    input: {
      base_seq: number
      reason: string
      cause: string
      lsx_ids?: string[]
      discount_note?: string | null
    },
    plan: ReturnType<typeof planAdjustment>,
    dau: DoiDau,
  ): Promise<{ po: Po; seq: number; delta_total: number; revalued: number }> {
    const doiGia = plan.changes.filter(
      (c) => c.kind === 'changed' && c.line_id && c.price_after != null && c.price_after !== c.price_before, // prettier-ignore
    )
    const phieu = await poAdjustmentsRepo.receiptsOfLines(doiGia.map((c) => c.line_id!))
    const afterById = new Map(plan.updates.map((u) => [u.id, u]))
    const lines = plan.changes.map((c) => {
      const a = c.line_id ? afterById.get(c.line_id) : undefined
      const moi = a ? giaPhieuNhap({ qty_ordered: a.qty_ordered, unit_price: a.unit_price, price_basis: a.price_basis, qty2: a.qty2 }) : null // prettier-ignore
      return {
        ...c,
        phieu: phieu
          .filter((p) => p.po_line_id === c.line_id)
          .map((p) => ({ doc_code: p.doc_code, direction: p.direction, qty: p.qty, cost_before: p.unit_cost, cost_after: moi })), // prettier-ignore
      }
    })
    // Chỉ dòng có đổi ô chữ — dòng khác không gửi, không ghi.
    const chu = plan.changes.filter((c) => c.fields.length > 0).map((c) => afterById.get(c.line_id!)!) // prettier-ignore
    let r: { seq: number; revalued: number }
    try {
      r = await poAdjustmentsRepo.reprice({
        poId: before.id,
        baseSeq: input.base_seq,
        actorId: user.id,
        reason: input.reason.trim(),
        cause: input.cause,
        prices: doiGia.map((c) => ({ id: c.line_id!, unit_price: c.price_after! })),
        lsxIds: [...new Set(input.lsx_ids ?? [])],
        updates: chu.map((l) => ({
          id: l.id,
          ...Object.fromEntries(O_CHU_VE_DU.map((k) => [k, l[k] ?? null])),
        })),
        splits: plan.updates.flatMap((l) =>
          (l.lsx_split ?? []).map((x) => ({ line_id: l.id, ...x })),
        ),
        header: thueCk(plan, input.discount_note),
        doi: dau.doi,
        record: { ...banGhi(plan, dau.currency), lines },
      })
    } catch (e) {
      throw doiLoiDb(e)
    }

    const [duyet, keToan] = await Promise.all([
      before.approved_by ? Promise.resolve([before.approved_by]) : approverIds(user.id),
      rbacRepo.userIdsWithPermission('accounting.payable.manage'),
    ])
    const po = (await posRepo.findById(before.id)) ?? before
    await emit({
      name: 'po.adjusted',
      po_id: before.id,
      code: before.code,
      seq: r.seq,
      adjusted_by: user.id,
      reason: input.reason.trim(),
      cause: input.cause,
      currency: dau.currency,
      delta_total: plan.delta.total,
      total_after: plan.money.after.grandTotal,
      thay_doi: cauDoiDauDon(dau.nhan),
      // Chỉ sửa chữ hoặc đầu đơn thì không gọi là "điều chỉnh giá".
      chi_gia: doiGia.length > 0 || plan.delta.total !== 0,
      phieu_nhap: [
        ...new Set(phieu.map((p) => p.doc_code).filter((x): x is string => !!x)),
      ],
      notify_ids: [...new Set([...duyet, ...keToan])].filter((x) => x !== user.id),
    })
    return { po, seq: r.seq, delta_total: plan.delta.total, revalued: r.revalued }
  },

  /** Sổ điều chỉnh của đơn — mọi NV đăng nhập đọc được (Kế toán đối chiếu). */
  async listAdjustments(_user: User, id: string) {
    return poAdjustmentsRepo.listByPo(id)
  },

  /** Đóng dấu "đã gửi NCC bản điều chỉnh lần N" (chốt Q4 25/09). */
  async markAdjustmentSent(user: User, id: string, seq: number, note?: string | null) {
    await assertAction(user, 'supply.po.manage')
    const before = await posRepo.findById(id)
    if (!before) throw NotFound('Đơn đặt không tồn tại')
    await assertPoOwner(user, before)
    const ok = await poAdjustmentsRepo.markSent(id, seq, user.id, note?.trim() || null)
    if (!ok) throw BadRequest(`Lần điều chỉnh ${seq} không có hoặc đã ghi gửi NCC rồi`)
    return poAdjustmentsRepo.listByPo(id)
  },

  /** Huỷ (trước khi nhận hàng) — kèm lý do. Nháp thì dùng `remove` (xoá hẳn). */
  async cancel(user: User, id: string, reason: string): Promise<Po> {
    await assertAction(user, 'supply.po.manage')
    const before = await posRepo.findById(id)
    if (!before) throw NotFound('Đơn đặt không tồn tại')
    await assertPoOwner(user, before)
    // Hàng đang ở khu chờ cũng là hàng ĐÃ VÀO KHO — đơn có nó thì không huỷ được.
    const received = (await supplyRepo.lineStatus(id)).reduce((t, l) => t + Number(l.qty_received ?? 0) + (l.qty_khu_cho ?? 0), 0) // prettier-ignore
    const block = cancelBlock(before.status, received)
    if (block) throw BadRequest(block)
    const po = await posRepo.patch(id, { status: 'cancelled' })
    // Trao đổi là nơi DUY NHẤT giữ lý do huỷ (không có sự kiện dòng thời gian).
    await traceReason(user, id, reasonLine('Huỷ', reason))
    await docNotesRepo.resolveQuestions('po', id, user.id, 'closed') // 0218
    return po
  },

  /**
   * XOÁ HẲN — chỉ đơn NHÁP (0116). Nháp chưa qua bàn duyệt, chưa gửi ai, nên
   * xoá là sạch (dòng hàng cascade theo). Đơn đã gửi duyệt trở đi KHÔNG xoá:
   * số PO đã lọt vào thông báo/nhật ký của người khác — chỉ được huỷ có lý do.
   */
  async remove(user: User, id: string): Promise<void> {
    await assertAction(user, 'supply.po.manage')
    const before = await posRepo.findById(id)
    if (!before) throw NotFound('Đơn đặt không tồn tại')
    await assertPoOwner(user, before)
    if (before.status !== 'draft') {
      throw BadRequest('Chỉ đơn nháp mới xoá được — đơn đã gửi duyệt thì dùng Huỷ')
    }
    await posRepo.delete(id)
  },

  /**
   * BÀN GIAO đơn (0128): đổi NGƯỜI PHỤ TRÁCH — cho ca NV vắng/nghỉ việc. Chỉ
   * trưởng phòng CƯ (`supply.po.manage_any`), người duyệt (GĐ) hoặc admin;
   * người nhận phải là nhân sự cung ứng (đừng gán đơn cho người ngoài phòng).
   * Đơn đã kết thúc (về đủ / huỷ) thì thôi — không còn gì để phụ trách.
   */
  async reassign(user: User, id: string, toUserId: string): Promise<Po> {
    await assertCanReassign(user)
    await assertReassignTarget(toUserId)
    return reassignOne(user, id, toUserId, false)
  },

  /**
   * BÀN GIAO NHIỀU ĐƠN một lượt (bản vẽ chọn nhiều đơn 5VRuDBQE…, Q6, 30/11/2026).
   * Đo 29/11: một người giữ tới 23 đơn — bàn giao từng đơn là 23 trang và 23 chuông
   * cho người nhận. Ở đây quyền + người nhận kiểm MỘT lần, từng đơn vẫn qua đúng
   * hàng rào của `reassign` và vẫn ghi vết bàn giao riêng; người nhận được MỘT chuông
   * gộp. Đơn hỏng không làm hỏng cả lượt — trả về để màn giữ tích kèm lý do (Q4).
   */
  async reassignMany(
    user: User,
    ids: string[],
    toUserId: string,
  ): Promise<{ ok: { id: string; code: string }[]; loi: { id: string; why: string }[] }> {
    await assertCanReassign(user)
    await assertReassignTarget(toUserId)
    const ok: { id: string; code: string; from: string | null }[] = []
    const loi: { id: string; why: string }[] = []
    for (const id of [...new Set(ids)]) {
      try {
        const before = await posRepo.findById(id)
        const po = await reassignOne(user, id, toUserId, true)
        ok.push({
          id,
          code: po.code,
          from: before?.assigned_to ?? before?.created_by ?? null,
        })
      } catch (e) {
        loi.push({ id, why: e instanceof Error ? e.message : 'Không bàn giao được' })
      }
    }
    if (ok.length > 0) {
      const fromIds = [
        ...new Set(
          ok.map((x) => x.from).filter((x): x is string => !!x && x !== toUserId),
        ),
      ]
      const names = await usersRepo.displayNamesByIds(fromIds)
      await emit({
        name: 'po.reassigned_batch',
        codes: ok.map((x) => x.code),
        from_names: fromIds.map((x) => names.get(x) ?? '').filter(Boolean),
        to_user_id: toUserId,
        reassigned_by: user.id,
      })
    }
    return { ok: ok.map(({ id, code }) => ({ id, code })), loi }
  },
}

async function assertCanReassign(user: User): Promise<void> {
  if (
    user.role !== 'admin' &&
    !(await canAction(user, 'supply.po.manage_any')) &&
    !(await canAction(user, 'supply.po.approve'))
  ) {
    throw Forbidden('Chỉ trưởng phòng Cung ứng / Giám đốc bàn giao được đơn')
  }
}

async function assertReassignTarget(toUserId: string): Promise<void> {
  const target = await usersRepo.findById(toUserId)
  if (!target || !target.is_active) throw NotFound('Người nhận không tồn tại')
  if (!(await canAction(target, 'supply.po.manage'))) {
    throw BadRequest('Người nhận phải là nhân sự Cung ứng')
  }
}

/** Một đơn — quyền và người nhận đã kiểm ở chỗ gọi. `gop` = chuông gửi gộp sau. */
async function reassignOne(
  user: User,
  id: string,
  toUserId: string,
  gop: boolean,
): Promise<Po> {
  const before = await posRepo.findById(id)
  if (!before) throw NotFound('Đơn đặt không tồn tại')
  if (before.status === 'received' || before.status === 'cancelled') {
    throw BadRequest('Đơn đã về đủ / đã huỷ — không cần bàn giao')
  }
  if ((before.assigned_to ?? before.created_by) === toUserId) {
    throw BadRequest('Đơn đã do chính người này phụ trách')
  }
  const po = await posRepo.patch(id, { assigned_to: toUserId })
  await emit({
    name: 'po.reassigned',
    po_id: po.id,
    code: po.code,
    from_user_id: before.assigned_to ?? before.created_by,
    to_user_id: toUserId,
    reassigned_by: user.id,
    gop,
  })
  return po
}

/**
 * NCC PHẢI ĐẶT ĐƯỢC — ngừng giao dịch hoặc khoá đặt hàng (`can_order`) đều
 * chặn. Gọi ở tạo / sửa (đổi NCC) / gửi duyệt / gửi NCC: NCC có thể bị khoá
 * giữa chừng, sau khi đơn đã soạn xong (P1, 27/09/2026).
 */
export async function assertSupplierCanOrder(supplierId: string) {
  const supplier = await suppliersRepo.findById(supplierId)
  if (!supplier) throw NotFound('NCC không tồn tại')
  const block = supplierOrderBlock(supplier)
  if (block) throw BadRequest(block)
  return supplier
}
