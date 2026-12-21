import { materialsRepo, materialChangesRepo, type Material } from './warehouse.repo'
import { type User } from '@/modules/core/users/users.repo'
import { hasPermission, assertAction, canAction } from '@/modules/core/rbac/rbac.service'
import { BadRequest, Conflict, Forbidden, NotFound } from '@/server/http'
import { groupGateError } from '@/lib/material-group-gate'
import { usageText, usageTotal, type MaterialUsage } from '@/lib/material-usage'
import { chanNgungDung, lyDoNgungLoi, type ChanNgung } from '@/lib/ngung-dung-ma'
import { stockRepo } from './stock.repo'
import { type PoTemplate } from '@/lib/po-template'
import {
  MIN_KEY_LEN,
  namesAlike,
  prefixForGroup,
  softKey,
  sureKey,
} from '@/lib/material-key'
import { invalidateTaxonomy, materialTaxonomy } from './taxonomy.service'
import { normalizeUnit } from '@/lib/unit'
import { nhomChoDongTuGo } from '@/lib/nhom-dong-tu-go'
import { catalogFillPatch, type CatalogLineInfo } from '@/lib/po-catalog-backfill'
import { diffMaterial } from '@/lib/material-diff'
import { gomNhom, locNhom, nenGiu, type TangTrung } from '@/lib/vat-tu-trung'
import type { GopChuyen, GopKetQua, GopKiem, GopXem } from '@/lib/gop-ma'
import { emit } from '@/events/bus'
// BẮT BUỘC: handler chỉ tồn tại sau khi module này được import — thiếu dòng
// này thì `emit` chạy vào hư không, vết không ai ghi mà cũng không ai báo lỗi.
import '@/events/register'

/** Khoá so quy cách khi chặn trùng — trống/null = '' (hai bên trống là bằng nhau). */
function specKey(spec: string | null | undefined): string {
  const s = spec?.trim() ?? ''
  return s ? sureKey(s) || s.toLowerCase() : ''
}

// Phase 2 RBAC: guard đọc thẳng permission (bỏ hardcode tên phòng).
async function isWarehouseUser(user: User): Promise<boolean> {
  return hasPermission(user, 'warehouse.member')
}

/**
 * Xem chéo phòng ban: workspace Kho có openView (workspaces/access.ts) — mọi NV
 * đã đăng nhập xem được vật tư/tồn/phiếu (Sales tra tồn khi báo giá, Cung ứng
 * theo dõi hàng về theo PO). Ghi vẫn khoá phòng Kho ở các mutation bên dưới.
 * Giữ hàm này làm một điểm siết duy nhất nếu sau này cần thu hẹp lại.
 */
async function canViewWarehouse(user: User): Promise<boolean> {
  void user // giữ nguyên chữ ký để sau này siết lại theo user không phải sửa caller
  return true
}

type CreateInput = {
  /** Bỏ trống → server tự cấp theo nhóm (xem `nextCode`). */
  code?: string | null
  name: string
  unit: string
  barcode?: string | null
  spec?: string | null
  price_unit?: string | null
  unit2_factor?: number | null
  group_name?: string | null
  sub_group?: string | null
  /** Tồn tối thiểu — của Kho. Cung ứng khai nhanh thì KHÔNG gửi, service ghi 0. */
  min_stock?: number
  max_stock?: number | null
  /** Dung sai nhận vượt % (0156) — cả Cung ứng lẫn Kho đặt được. */
  over_tolerance_pct?: number
  reorder_point?: number | null
  reorder_qty?: number | null
  shelf_location?: string | null
  vat_rate?: number | null
  default_supplier_id?: string | null
  last_purchase_price?: number | null
  po_template?: PoTemplate | null
  kg_per_m?: number | null
  /** kg mỗi đơn vị đặt (0112) — hàng tấm/cuộn khai thẳng. */
  kg_per_unit?: number | null
  default_bar_length_m?: number | null
  /** Đóng gói mua (0124): 1 pack_unit = pack_size ĐVT gốc (vd 1 bì = 500 con). */
  pack_size?: number | null
  pack_unit?: string | null
  /** Vật liệu / màu (0124) — tự điền cột "Vật liệu" của đơn phụ kiện. */
  material_grade?: string | null
  /** Thông số theo nhóm (0137): bao bì (cách mở + SP/thùng), kim loại (bề mặt). */
  open_style?: string | null
  pcs_per_ctn?: number | null
  finish?: string | null
  /** m³ mỗi đơn vị đặt (0178) — mẫu đơn gỗ. */
  m3_per_unit?: number | null
  /** Bảo hành dạng chữ (0178) — mẫu đơn MRO. */
  warranty_text?: string | null
  note?: string | null
  /** Khai nhanh từ form đơn đặt gửi true — chờ Kho rà lại (0136). */
  needs_review?: boolean
  /** Key trường khai vội cần rà (0138) — chỉ có nghĩa kèm needs_review=true. */
  needs_review_fields?: string[]
}

type UpdateInput = Partial<CreateInput & { is_active: boolean }>

/**
 * Chia chủ quyền danh mục (1 danh mục chung — mô hình "view" của Material Master):
 * Cung ứng (không thuộc Kho) chỉ sửa được trường NỀN + MUA HÀNG; trường TỒN TRỮ
 * (min_stock, kệ, barcode, ngừng dùng) do Kho quản. Kho sửa được tất cả như cũ.
 */
const PURCHASING_EDITABLE_FIELDS: ReadonlySet<string> = new Set([
  // nền
  'code',
  'name',
  'unit',
  'spec',
  'group_name',
  'sub_group',
  'note',
  // mua hàng
  'conversion_profile',
  'price_unit',
  'unit2_factor',
  'vat_rate',
  'default_supplier_id',
  'last_purchase_price',
  // Mẫu đơn + thông số quy đổi nhôm: quyết định BỘ CỘT và CÁCH TÍNH TIỀN khi
  // soạn đơn — việc của Cung ứng, không phải của Kho.
  'po_template',
  'kg_per_m',
  'default_bar_length_m',
  // `kg_per_unit` bị bỏ sót khỏi danh sách này cho tới 10/08/2026, dù nó cùng
  // bản chất và cùng mục đích với hai trường ngay trên: người mua đọc phiếu cân
  // của NCC rồi ghi lại kg/tấm, kg/cuộn. Thiếu nó thì họ gõ lại con số ấy vào
  // MỌI đơn sau, vì không có đường nào lưu về danh mục. CẢ HAI phòng sửa được
  // (chốt 10/08/2026) — Kho vẫn là nơi chuyên sâu, nhưng người cầm phiếu cân
  // của NCC trong tay lúc lập đơn là Cung ứng.
  'kg_per_unit',
  // Đóng gói mua + vật liệu (0124) — thông tin phục vụ soạn đơn, việc của Cung ứng.
  'pack_size',
  'pack_unit',
  'material_grade',
  // Thông số theo nhóm (0137) — phục vụ soạn đơn, Cung ứng sửa được như barem.
  'open_style',
  'pcs_per_ctn',
  'finish',
  // Dung sai nhận vượt (0156): người đàm phán với NCC biết hàng nào hay lệch
  // cân — Cung ứng đặt được, Kho (chuyên tồn trữ) đương nhiên cũng sửa được.
  'over_tolerance_pct',
  // m³/SP + Bảo hành (0178) — cùng bản chất với barem: người mua đọc từ NCC rồi
  // ghi lại, nên Cung ứng phải sửa được, không thì hộp xác nhận ném Forbidden.
  'm3_per_unit',
  'warranty_text',
])

/**
 * Cờ "Kho rà lại" (0136/0138): Cung ứng ĐẶT được lúc khai nhanh trong đơn (để
 * Kho biết bản ghi nào cần đối chiếu), nhưng KHÔNG gỡ được lúc sửa — gỡ cờ là
 * việc của Kho sau khi rà. Nên chỉ đường TẠO mới nhận hai khoá này.
 */
const CREATE_ONLY_FLAGS: ReadonlySet<string> = new Set([
  'needs_review',
  'needs_review_fields',
])

/**
 * CHỐT CHẶN CHỦ QUYỀN — dùng chung cho cả TẠO lẫn SỬA (chuyển từ nhánh
 * feat/dvt-quy-doi-kg-va-mau-mro, 10/08/2026, gộp 02/10/2026).
 *
 * Một hàm cho hai đường vì trước đây chúng lệch nhau: `update` chặn, `create`
 * thì không, nên khai một mã mới rồi gán luôn tồn tối thiểu / vị trí kệ là đi
 * vòng qua đúng cái luật `update` đang giữ. UI không làm vậy, endpoint thì mở.
 *
 * Bỏ qua khoá có giá trị `undefined`: zod sinh khoá cho cả trường không gửi, mà
 * "không gửi" thì không phải là "đang cố ghi".
 */
async function assertOwnedFields(
  user: User,
  payload: Record<string, unknown>,
  verb: string,
  alsoOk: ReadonlySet<string> = new Set(),
) {
  if (await canAction(user, 'warehouse.material.update')) return
  const blocked = Object.keys(payload).filter(
    (k) =>
      payload[k] !== undefined && !PURCHASING_EDITABLE_FIELDS.has(k) && !alsoOk.has(k),
  )
  if (blocked.length > 0) {
    throw Forbidden(
      `Trường thuộc quản lý của Kho, Cung ứng không ${verb} được: ${blocked.join(', ')}`,
    )
  }
}

/**
 * Cấp mã kế tiếp cho nhóm: `NK-0125`.
 *
 * Tiền tố lấy theo ĐA SỐ mã đang dùng trong nhóm; nhóm chưa có mã nào (hoặc mã
 * cũ không theo quy ước) thì tra bảng theo tên nhóm; không khớp gì thì `VT`.
 * Số thì đếm TOÀN DANH MỤC theo tiền tố — hai nhóm cùng tiền tố mà đếm riêng là
 * đụng mã nhau.
 */
async function nextCode(
  group: string | null,
  siblings: { code: string }[],
): Promise<string> {
  const count = new Map<string, number>()
  for (const m of siblings) {
    const hit = m.code?.match(/^([A-Z]{2,3})-\d+$/)
    if (hit) count.set(hit[1], (count.get(hit[1]) ?? 0) + 1)
  }
  const top = [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
  const prefix = top ?? prefixForGroup(group) ?? 'VT'
  const no = await materialsRepo.maxCodeNo(prefix)
  return `${prefix}-${String(no + 1).padStart(4, '0')}`
}

export const materialsService = {
  /**
   * MÃ VẬT TƯ CHO DÒNG TỰ GÕ của đơn mua (gỗ / gia công theo mã SP — 0134).
   *
   * Vì sao (19/10/2026, chủ dự án): dòng tự gõ không có mã nên không lên phiếu
   * nhập — ĐH02HGTĐ (400 + 400 ghế gỗ, trễ hẹn) mở form nhận hàng ra lưới
   * trống, người phụ trách không ghi nhận được hàng về. Luật mới: hàng nào đặt
   * mua cũng phải nhập kho; chưa có mã thì hệ thống TỰ CẤP lúc lưu đơn.
   *
   * Tìm trước, tạo sau — cùng khoá trùng tên "chắc chắn" với `create`, nên đặt
   * lại cùng một mã SP không đẻ mã thứ hai. Không gắn cờ "chờ Kho rà" — bước đó đã gỡ (4bf4c79).
   * Không hỏi quyền `warehouse.material.create`: đây là hệ quả của việc lưu đơn,
   * người lưu đơn đã qua cửa quyền của đơn.
   */
  async ensureForFreeLine(
    user: User,
    line: { name: string; unit: string | null },
    poCode?: string,
  ): Promise<string> {
    const name = line.name.trim().slice(0, 200)
    // Nhóm đoán theo tên (nệm / vải / mây / gỗ) — lib/nhom-dong-tu-go.
    const group = nhomChoDongTuGo(name)
    const siblings = await materialsRepo.namesInGroup(group)
    const key = sureKey(name)
    const same = siblings.find((m) =>
      key.length >= MIN_KEY_LEN
        ? sureKey(m.name) === key
        : m.name.trim().toLowerCase() === name.toLowerCase(),
    )
    if (same) {
      const m = await materialsRepo.findByCode(same.code)
      if (m) return m.id
    }
    const created = await materialsRepo.insert({
      code: await nextCode(group, siblings),
      name,
      unit: normalizeUnit(line.unit?.trim() || 'Cái'),
      barcode: null,
      spec: null,
      price_unit: null,
      unit2_factor: null,
      group_name: group,
      sub_group: null,
      min_stock: 0,
      max_stock: null,
      over_tolerance_pct: 0,
      reorder_point: null,
      reorder_qty: null,
      shelf_location: null,
      vat_rate: null,
      default_supplier_id: null,
      last_purchase_price: null,
      po_template: 'wood',
      kg_per_m: null,
      kg_per_unit: null,
      default_bar_length_m: null,
      pack_size: null,
      pack_unit: null,
      material_grade: null,
      open_style: null,
      pcs_per_ctn: null,
      finish: null,
      m3_per_unit: null,
      warranty_text: null,
      note: `Tự cấp mã từ dòng tự gõ của đơn mua${poCode ? ` ${poCode}` : ''}`,
      needs_review: false,
      needs_review_fields: [],
      created_by: user.id,
    })
    invalidateTaxonomy()
    return created.id
  },

  async list(
    user: User,
    opts: {
      q?: string
      group_name?: string
      active_only?: boolean
      /** Chỉ mã ngừng dùng — chip "Ngừng dùng" (05/10/2026). */
      inactive_only?: boolean
      /** true = chỉ vật tư "chờ Kho rà" (khai nhanh từ form đơn — 0136). */
      needs_review?: boolean
      /** Hai rổ việc của màn danh mục bản Kho (Bước 4). */
      no_min_stock?: boolean
      no_shelf?: boolean
      no_sub?: boolean
      page: number
      page_size: number
    },
  ) {
    if (!(await canViewWarehouse(user))) throw Forbidden('Chỉ phòng Kho truy cập được')
    return materialsRepo.list({
      q: opts.q,
      group_name: opts.group_name,
      active_only: opts.active_only ?? false,
      inactive_only: opts.inactive_only,
      needs_review: opts.needs_review,
      no_min_stock: opts.no_min_stock,
      no_shelf: opts.no_shelf,
      no_sub: opts.no_sub,
      page: opts.page,
      page_size: opts.page_size,
    })
  },

  /** Số liệu StatsBar — đếm ở DB theo bộ lọc, không cộng từ trang đang xem. */
  async counts(
    user: User,
    opts: {
      q?: string
      group_name?: string
      needs_review?: boolean
      no_sub?: boolean
      active_only?: boolean
      inactive_only?: boolean
    },
  ) {
    if (!(await canViewWarehouse(user))) throw Forbidden('Chỉ phòng Kho truy cập được')
    return materialsRepo.counts(opts)
  },

  /**
   * Một vật tư đầy đủ trường — nuôi modal "Sửa vật tư" ngay trên dòng đơn đặt
   * (dòng đơn chỉ chụp một phần, mở sửa phải lấy bản gốc để không ghi null đè
   * lên trường mình không hiển thị).
   */
  async detail(user: User, id: string): Promise<Material> {
    if (!(await canViewWarehouse(user))) throw Forbidden('Chỉ phòng Kho truy cập được')
    const m = await materialsRepo.findById(id)
    if (!m) throw NotFound('Vật tư không tồn tại')
    return m
  },

  async create(user: User, input: CreateInput): Promise<Material> {
    // Tạo vật tư: permission warehouse.material.create (seed gán Kho + Cung ứng
    // + Ban QL). Cung ứng thêm nhanh hàng mới ngay lúc lên đơn đặt (form PO).
    await assertAction(user, 'warehouse.material.create')
    // Chia chủ quyền áp cho CẢ đường tạo — xem `assertOwnedFields`.
    await assertOwnedFields(
      user,
      input as Record<string, unknown>,
      'đặt',
      CREATE_ONLY_FLAGS,
    )

    const group = input.group_name ?? null
    // Nhóm chính là danh sách chốt (Đợt 4) — form là dropdown, nhưng API và
    // script nạp liệu đi thẳng vào đây; chặn ở service để mọi đường ghi cùng luật.
    const tax = await materialTaxonomy()
    const gateErr = groupGateError(
      tax.groups.map((g) => g.name),
      group,
    )
    if (gateErr) throw BadRequest(gateErr)
    // Mẫu đơn mặc định của nhóm (0183) — chỉ mồi khi người khai không chọn gì.
    // Mẫu vẫn thuộc về vật tư: đã có thì giữ, đợt sau đổi mặc định của nhóm
    // cũng không ghi đè hàng đã khai.
    const poTemplate =
      input.po_template ?? tax.groups.find((g) => g.name === group)?.po_template ?? null
    const siblings = await materialsRepo.namesInGroup(group)

    /*
     * CHẶN TRÙNG TÊN Ở MỨC "CHẮC CHẮN".
     *
     * Trước đây chỉ chặn trùng MÃ, còn tên thì để form cảnh báo mềm — bấm tiếp
     * vẫn tạo được. Kết quả là cùng một con long đền có bốn mã, mỗi đơn trỏ một
     * mã, tồn kho và giá mua vỡ vụn (xem `scripts/materials-dedupe.mjs`, viết ra
     * để đi dọn hậu quả đó). Mức "chắc chắn" chỉ bỏ qua dấu câu / khoảng trắng /
     * chữ "màu" / đuôi "ly|li" nên nghĩa không đổi, chặn là chặn đúng.
     *
     * Mức "nghi ngờ" vẫn chỉ cảnh báo trên form: "LĐN 6x16x2 đen" và "… xám" là
     * hai mặt hàng thật, chặn nhầm thì không khai được hàng mới.
     */
    /*
     * CÙNG TÊN KHÁC QUY CÁCH thì KHÔNG trùng (17/11/2026, chị Nga lên đơn Cường
     * Vĩnh Phát: "Thanh V - Bàn Tròn 70" có hai quy cách 50x50x300 và 50x50x95 —
     * hai mặt hàng thật, đơn giá khác nhau). Chặn chỉ khi tên VÀ quy cách cùng
     * khoá chắc chắn; quy cách trống hai bên cũng tính là bằng nhau.
     */
    const key = sureKey(input.name)
    if (key.length >= MIN_KEY_LEN) {
      const spec = specKey(input.spec)
      const same = siblings.find(
        (m) => sureKey(m.name) === key && specKey(m.spec) === spec,
      )
      if (same) {
        throw Conflict(
          `Vật tư này đã có trong danh mục: ${same.code} — ${same.name}` +
            `${same.spec ? ` · ${same.spec}` : ''}. ` +
            `Dùng lại mã đó thay vì tạo mã mới (khác nhau mỗi dấu câu/khoảng trắng)` +
            `${spec ? '' : ' — hoặc ghi quy cách nếu là mặt hàng khác cỡ'}.`,
          // Hộp khai nhanh trong đơn đọc mã này để đưa luôn vật tư có sẵn vào dòng
          // (17/11/2026: chị Nga bấm Thêm lần hai sau khi mã đã tạo → kẹt ở lỗi).
          same.id ? `MATERIAL_EXISTS:${same.id}` : 'MATERIAL_EXISTS',
        )
      }
    }

    /*
     * MÃ: người dùng khai thì tôn trọng, bỏ trống thì server tự cấp.
     *
     * Gõ tay mã là một hạng lỗi không cần tồn tại — quy ước thật là `XX-0000`
     * nối tiếp theo nhóm, gõ `NH999` là lệch khỏi cả danh mục. Tiền tố suy từ
     * chính các mã đang dùng TRONG NHÓM (đa số thắng) chứ không từ bảng cứng:
     * nhóm nào cũng tự bám theo nếp sẵn có, thêm nhóm mới không phải sửa code.
     */
    const code = input.code?.trim() || (await nextCode(group, siblings))
    const dup = await materialsRepo.findByCode(code)
    if (dup) throw Conflict(`Mã vật tư "${code}" đã tồn tại`)

    const created = await materialsRepo.insert({
      code,
      name: input.name,
      // Gọn khoảng trắng + NFC + khớp nhãn chuẩn không phân biệt hoa/thường.
      // Không có bước này thì "cái" dựng sẵn và "cái" dấu rời là hai ĐVT khác
      // nhau trong DB mà mắt không phân biệt được.
      unit: normalizeUnit(input.unit),
      // '' → null để unique partial index (0078) không bắt trùng chuỗi rỗng.
      barcode: input.barcode?.trim() || null,
      spec: input.spec ?? null,
      price_unit: input.price_unit ?? null,
      unit2_factor: input.unit2_factor ?? null,
      group_name: input.group_name ?? null,
      sub_group: input.sub_group ?? null,
      min_stock: input.min_stock ?? 0,
      max_stock: input.max_stock ?? null,
      over_tolerance_pct: input.over_tolerance_pct ?? 0,
      reorder_point: input.reorder_point ?? null,
      reorder_qty: input.reorder_qty ?? null,
      shelf_location: input.shelf_location ?? null,
      vat_rate: input.vat_rate ?? null,
      default_supplier_id: input.default_supplier_id ?? null,
      last_purchase_price: input.last_purchase_price ?? null,
      /*
       * BA TRƯỜNG NÀY TRƯỚC ĐÂY BỊ NUỐT. `materialCreateSchema` nhận chúng và
       * form "Vật tư mới" trong đơn đặt vẫn gửi `po_template` lên, nhưng
       * `CreateInput` không khai nên chúng rơi ở đây và DB nhận null. Hậu quả:
       * vật tư vừa khai xong đã mang nhãn "chưa khai mẫu", lần đặt sau bị xếp
       * cuối danh sách tìm — trong khi màn hình vừa báo tạo thành công.
       */
      po_template: poTemplate,
      kg_per_m: input.kg_per_m ?? null,
      kg_per_unit: input.kg_per_unit ?? null,
      default_bar_length_m: input.default_bar_length_m ?? null,
      pack_size: input.pack_size ?? null,
      pack_unit: input.pack_unit?.trim() || null,
      material_grade: input.material_grade?.trim() || null,
      // Thông số theo nhóm (0137) — CreateInput thiếu trường là create() nuốt
      // im lặng (bài học po_template cũ), khai rõ cả ba.
      open_style: input.open_style?.trim() || null,
      pcs_per_ctn: input.pcs_per_ctn ?? null,
      finish: input.finish?.trim() || null,
      // m³/SP + Bảo hành (0178) — chảy về từ hộp xác nhận sau khi lưu đơn.
      m3_per_unit: input.m3_per_unit ?? null,
      warranty_text: input.warranty_text?.trim() || null,
      note: input.note ?? null,
      // Khai nhanh từ form đơn đặt gửi cờ "chờ Kho rà" (0136); ghi vết người
      // khai để Kho biết hỏi ai khi tên/quy cách không rõ. Kèm danh sách TRƯỜNG
      // đáng ngờ (0138) — không có cờ thì danh sách vô nghĩa, ghi rỗng.
      needs_review: input.needs_review ?? false,
      needs_review_fields: input.needs_review ? (input.needs_review_fields ?? []) : [],
      created_by: user.id,
    })

    // Vật tư mới có thể mang nhóm phụ chưa từng có — xoá cache để form kế tiếp
    // thấy ngay, không phải chờ hết 5 phút.
    invalidateTaxonomy()
    return created
  },

  /**
   * DÒ TÊN GẦN GIỐNG lúc đang khai vật tư — mức "nghi ngờ", chỉ để cảnh báo.
   *
   * Trước đây form dò bằng cách tìm ilike theo CẢ TÊN rồi so "chứa nhau" — lọt
   * sạch các ca sai chính tả thật trong sổ Cung ứng: "Bộ tip Buri" / "Bộ Típ
   * Bori" không chứa nhau, và ilike có dấu nên "tip"/"típ" cũng không khớp.
   * Ở đây so trong CÙNG PHẠM VI NHÓM với chặn cứng (namesInGroup), bằng đủ ba
   * mức: khoá chắc chắn (đã bung viết tắt 7M/XT), khoá nghi ngờ (chữ đầu + bộ
   * số — bắt "đen/đem"), và so mờ theo từ (bắt "Buri/Bori").
   */
  async similar(
    user: User,
    name: string,
    groupName: string | null,
  ): Promise<{ code: string; name: string }[]> {
    if (!(await canViewWarehouse(user))) throw Forbidden()
    if (sureKey(name).length < MIN_KEY_LEN) return []
    const siblings = await materialsRepo.namesInGroup(groupName)
    const soft = softKey(name)
    return siblings
      .filter(
        (m) => (soft !== null && softKey(m.name) === soft) || namesAlike(name, m.name),
      )
      .slice(0, 5)
  },

  async update(
    user: User,
    id: string,
    patch: UpdateInput,
    /**
     * Đường ghi (0177) — mặc định 'manual' (màn Kho). Hộp xác nhận sau khi lưu
     * đơn truyền 'po_enrich' + mã đơn để sổ vết kể được "vì đơn nào".
     */
    meta?: {
      source?: 'manual' | 'po_enrich' | 'import' | 'system'
      source_ref?: string | null
    },
  ): Promise<Material> {
    // Kho (full) hoặc Cung ứng (chỉ nhóm trường nền + mua hàng — enforce bên dưới).
    const full = await canAction(user, 'warehouse.material.update')
    if (!full) {
      await assertAction(user, 'warehouse.material.update_purchasing')
      await assertOwnedFields(user, patch as Record<string, unknown>, 'sửa')
    }
    const before = await materialsRepo.findById(id)
    if (!before) throw NotFound('Vật tư không tồn tại')
    // Mã gõ tay: gộp khoảng trắng thừa ("SHT  96 " → "SHT 96") — mã là thứ in ra và tìm.
    if (patch.code) patch.code = patch.code.trim().replace(/\s+/g, ' ')
    if (patch.code && patch.code !== before.code) {
      const dup = await materialsRepo.findByCode(patch.code)
      if (dup) throw Conflict(`Mã vật tư "${patch.code}" đã tồn tại`)
    }
    if (patch.group_name != null) {
      const gateErr = groupGateError(
        (await materialTaxonomy()).groups.map((g) => g.name),
        patch.group_name,
      )
      if (gateErr) throw BadRequest(gateErr)
    }
    if ('barcode' in patch) patch.barcode = patch.barcode?.trim() || null
    /*
     * `code` nay cho phép bỏ trống khi TẠO (server tự cấp). Lúc SỬA thì bỏ trống
     * nghĩa là "giữ nguyên mã", tuyệt đối không phải "xoá mã" — mã là thứ mọi
     * chứng từ in ra đang trỏ vào. Gỡ khỏi patch chứ không ghi null xuống.
     */
    const { code, ...rest } = patch
    // "Đã rà xong" (0138): hạ cờ là xoá luôn danh sách trường đáng ngờ — chip
    // từng trường trên màn Kho không được sống lâu hơn cái cờ chung.
    if (rest.needs_review === false) rest.needs_review_fields = []
    const written = code ? { ...rest, code } : rest
    const saved = await materialsRepo.patch(id, written)
    // ĐỔI MÃ (09/10/2026): định mức hồ sơ SP + BOM lệnh lưu mã CHỮ — đổi theo, không thì
    // lệnh mất liên kết vật tư. Đơn / phiếu trỏ theo id nên tự theo mã mới.
    if (code && code !== before.code)
      await materialsRepo.renameCodeRefs(before.code, code)
    /*
     * VẾT THAY ĐỔI (0177) — ghi SAU khi đã ghi vật tư, qua bus nên hỏng sổ vết
     * không kéo đổ thao tác. So bản trước với ĐÚNG những ô vừa ghi, nên patch
     * một trường không đẻ ra vết cho cả bản ghi.
     */
    await emit({
      name: 'material.changed',
      material_id: id,
      material_code: saved.code,
      actor_id: user.id,
      source: meta?.source ?? 'manual',
      source_ref: meta?.source_ref ?? null,
      changes: diffMaterial(
        before as unknown as Record<string, unknown>,
        written as Record<string, unknown>,
      ),
    })
    return saved
  },

  /**
   * SỔ VẾT của một vật tư (0177). Đọc theo quyền XEM kho — cùng mức với chính
   * bản ghi vật tư: giấu lịch sử với người đọc được giá trị hiện tại thì vết
   * chẳng để làm gì.
   */
  async changes(user: User, id: string) {
    if (!(await canViewWarehouse(user))) throw Forbidden('Không có quyền xem kho')
    const m = await materialsRepo.findById(id)
    if (!m) throw NotFound('Vật tư không tồn tại')
    return materialChangesRepo.listByMaterial(id)
  },

  /**
   * MÃ DỰ KIẾN cho vật tư mới của một nhóm (05/10/2026, panel Thêm vật tư) —
   * ĐÚNG hàm `create` dùng khi bỏ trống mã, nên ô xem trước không hứa một mã
   * khác mã sẽ cấp. Vẫn có thể nhích lên nếu người khác lưu trước: số cấp lúc
   * lưu mới là số thật.
   */
  async previewCode(user: User, group: string | null): Promise<string> {
    await assertAction(user, 'warehouse.material.create')
    return nextCode(group, await materialsRepo.namesInGroup(group))
  },

  /** Ngày · người · lý do ngừng dùng gần nhất của các mã — cột "Ngừng dùng". */
  async lastRetire(user: User, ids: string[]) {
    void user // đọc sổ vết cùng mức xem vật tư (PUBLIC)
    return materialChangesRepo.lastRetire(ids)
  },

  /**
   * Số dòng lưu MÃ CHỮ của vật tư (định mức hồ sơ SP, BOM lệnh) — hộp đổi mã của
   * Kho nói trước "đổi mã thì N dòng đổi theo" (đúng hai bảng `renameCodeRefs` ghi).
   */
  async codeRefs(user: User, id: string): Promise<{ parts: number; boms: number }> {
    void user // xem vật tư là PUBLIC (warehouse.material.view)
    const m = await materialsRepo.findById(id)
    if (!m) throw NotFound('Vật tư không tồn tại')
    return materialsRepo.codeRefCounts(m.code)
  },

  /** Mã đang nằm ở đâu — panel dùng để chọn giữa "Xoá mã" và "Ngừng dùng". */
  async usage(user: User, id: string): Promise<MaterialUsage> {
    void user // xem vật tư là PUBLIC (warehouse.material.view)
    return materialsRepo.usage(id)
  },

  /**
   * Thứ đang giữ mã lại, không cho ngừng dùng (18/12/2026): đơn mua còn chạy +
   * tồn hiện tại. Hộp thoại bày trước khi bấm; `setActive` chặn bằng CÙNG hàm.
   */
  async retireBlockers(user: User, id: string): Promise<ChanNgung> {
    void user // xem vật tư là PUBLIC (warehouse.material.view)
    const [don, ton] = await Promise.all([
      materialsRepo.openPoCodes(id),
      stockRepo.onHand(id),
    ])
    return { don, ton }
  },

  /**
   * GỘP MÃ — XEM TRƯỚC (B1 bản vẽ Tu9K1Epu63Qn5F1nerD22P, 21/12/2026). Cùng quyền
   * ngừng dùng / xoá (Q6). Số từng mã đếm bằng ĐÚNG hàm hộp Ngừng dùng / xoá
   * (`usageMany`, `codeRefCounts`) + view tồn; mã giữ gợi ý = `nenGiu` của tab Có thể
   * trùng; điều kiện + thứ sẽ chuyển do DB (`warehouse_merge_preview`) — cùng danh
   * sách điều kiện hàm gộp chặn.
   */
  async mergePreview(user: User, ids: string[], keep?: string): Promise<GopXem> {
    await assertAction(user, 'warehouse.material.retire')
    const ms = await materialsRepo.findByIds(ids)
    if (ms.length !== ids.length)
      throw Conflict('Có mã đã bị xoá hoặc gộp ở nơi khác — tải lại danh mục')
    const [usage, refs, ton] = await Promise.all([
      materialsRepo.usageMany(ids),
      Promise.all(ms.map((m) => materialsRepo.codeRefCounts(m.code))),
      Promise.all(ms.map((m) => stockRepo.onHand(m.id))),
    ])
    const tonOf = new Map(ms.map((m, i) => [m.id, ton[i]]))
    const goiY =
      nenGiu(ms, (m) => ({ ton: tonOf.get(m.id) ?? 0, po: usage.get(m.id)?.po ?? 0, dung: null })) ?? ids[0] // prettier-ignore
    const k = keep && ids.includes(keep) ? keep : goiY
    let p: { checks: GopKiem[]; ten_don: GopXem['ten_don']; chuyen: GopChuyen; dung: Record<string, number> } // prettier-ignore
    try {
      p = (await materialsRepo.mergePreview(k, ids.filter((id) => id !== k))) as typeof p // prettier-ignore
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.startsWith('Không gộp được')) throw Conflict(msg)
      throw e
    }
    return {
      keep: k,
      goi_y: goiY,
      ma: ms.map((m, i) => ({
        id: m.id,
        code: m.code,
        name: m.name,
        unit: m.unit,
        is_active: m.is_active,
        ton: ton[i],
        usage: usage.get(m.id) ?? { po: 0, stock: 0, bom: 0, prices: 0, other: 0, de_nghi: 0 }, // prettier-ignore
        refs: refs[i],
        dung: p.dung[m.id] ?? 0,
      })),
      checks: p.checks,
      ten_don: p.ten_don,
      chuyen: p.chuyen,
    }
  },

  /**
   * GỘP MÃ — một giao dịch ở DB: chặn bằng đúng `warehouse_merge_checks`, chuyển mọi
   * dòng, xoá mã bỏ, ghi sổ vết hai đầu (Q2). Lỗi "Không gộp được: …" → 409 nguyên câu.
   */
  async merge(
    user: User,
    input: { keep: string; drops: string[]; name?: string },
  ): Promise<GopKetQua> {
    await assertAction(user, 'warehouse.material.retire')
    const drops = [...new Set(input.drops)].filter((id) => id !== input.keep)
    if (drops.length === 0) throw BadRequest('Chọn thêm ít nhất một mã để gộp')
    try {
      return (await materialsRepo.mergeMany(input.keep, drops, input.name ?? null, user.id)) as GopKetQua // prettier-ignore
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (msg.startsWith('Không gộp được')) throw Conflict(msg)
      throw e
    }
  },

  /**
   * TAB "CÓ THỂ TRÙNG" (17/12/2026, bản vẽ GRHDLPDJdwrGHUiM9t7C3o, Q1–Q5) — các nhóm
   * mã có thể trùng của một tầng, một trang. Chỉ người có quyền ngừng dùng / xoá mã
   * (Q5). Nhóm dựng trên CẢ danh mục đang dùng rồi mới lọc theo nhóm vật tư / ô tìm:
   * lọc trước là cắt mất mã trùng nằm ở nhóm khác (26/100 nhóm, đo 17/12).
   * Đếm chỗ dùng chỉ cho mã của trang này (`usageMany`, cùng bảng với hộp xoá).
   */
  async dupGroups(
    user: User,
    f: { tang: TangTrung; nhom?: string; q?: string; trang: number; pageSize: number },
  ) {
    await assertAction(user, 'warehouse.material.retire')
    const all = await materialsRepo.listForDup()
    const theoTang = { ten: gomNhom('ten', all), co: gomNhom('co', all) }
    const loc = (ds: (typeof theoTang)['ten']) =>
      locNhom(
        f.nhom ? ds.filter((g) => g.rows.some((m) => m.group_name === f.nhom)) : ds,
        f.q ?? '',
      )
    const dem = { ten: loc(theoTang.ten).length, co: loc(theoTang.co).length }
    const ds = loc(theoTang[f.tang])
    const soTrang = Math.max(1, Math.ceil(ds.length / f.pageSize))
    const trang = Math.min(Math.max(1, f.trang), soTrang)
    const page = ds.slice((trang - 1) * f.pageSize, trang * f.pageSize)
    const usage = await materialsRepo.usageMany(
      page.flatMap((g) => g.rows.map((m) => m.id)),
    )
    return {
      groups: page.map((g) => ({
        key: g.key,
        ten: g.ten,
        rows: g.rows.map((m) => ({ ...m, usage: usage.get(m.id) ?? null })),
      })),
      total: ds.length,
      soMa: ds.reduce((n, g) => n + g.rows.length, 0),
      dem,
      /** Số nhóm tầng `ten` trên CẢ danh mục, không theo lọc — số trên tab. */
      demTab: theoTang.ten.length,
      trang,
      soTrang,
    }
  },

  /**
   * XOÁ HẲN — chỉ mã CHƯA DÙNG Ở ĐÂU (05/10/2026, Bản 11). Quyền mở cho cả
   * Cung ứng lẫn Kho (`warehouse.material.retire`), nên chốt chặn nằm ở đây chứ
   * không trông vào khoá ngoại: DB chỉ RESTRICT một phần, còn vật tư của khuôn
   * thì CASCADE và kế hoạch vật tư lệnh thì SET NULL — xoá là chúng lặng lẽ mất.
   * Trước đây mã đã dùng ăn lỗi khoá ngoại thô ("violates foreign key…").
   */
  async remove(user: User, id: string): Promise<void> {
    await assertAction(user, 'warehouse.material.retire')
    const before = await materialsRepo.findById(id)
    if (!before) throw NotFound('Vật tư không tồn tại')
    const used = await materialsRepo.usage(id)
    if (usageTotal(used) > 0) {
      throw Conflict(
        `Mã ${before.code} đang dùng ở ${usageText(used)} — không xoá được, xoá là mất dấu vết. ` +
          `Dùng "Ngừng dùng" để mã không hiện khi soạn đơn / phiếu mới.`,
      )
    }
    /*
     * Ghi dòng "đã xoá" TRƯỚC khi xoá: sau 0221 khoá ngoại của sổ vết là SET
     * NULL nên dòng này (và mọi vết cũ) còn lại, tra theo `material_code`.
     */
    await emit({
      name: 'material.changed',
      material_id: id,
      material_code: before.code,
      actor_id: user.id,
      source: 'retire',
      source_ref: null,
      changes: [{ field: 'deleted', before: before.name, after: null }],
    })
    await materialsRepo.delete(id)
  },

  /**
   * NGỪNG DÙNG / DÙNG LẠI (05/10/2026, Bản 11 · V2) — thay cho xoá với mã đã
   * dùng. Mã ngừng dùng không hiện ở ô chọn vật tư khi soạn đơn / phiếu MỚI
   * (các ô đó vốn lọc `is_active`); đơn cũ, tồn, lịch sử giữ nguyên.
   *
   * Đi đường riêng chứ không qua `update`: `is_active` nằm trong nhóm trường
   * của Kho ở `assertOwnedFields`, còn việc này mở cho cả Cung ứng
   * (`warehouse.material.retire`) và BẮT lý do — lý do vào sổ vết.
   */
  async setActive(
    user: User,
    id: string,
    input: { active: boolean; reason?: string },
  ): Promise<Material> {
    await assertAction(user, 'warehouse.material.retire')
    const before = await materialsRepo.findById(id)
    if (!before) throw NotFound('Vật tư không tồn tại')
    const reason = input.reason?.trim() || null
    if (before.is_active === input.active) return before
    if (!input.active) {
      const loiLyDo = lyDoNgungLoi(reason)
      if (loiLyDo) throw BadRequest(loiLyDo)
      // Chặn hẳn, không ai vượt (chủ dự án 18/12): mã ngừng dùng thì Kho không
      // nhập được — còn đơn chạy là kẹt nhận hàng, còn tồn là tồn mồ côi.
      const chan = chanNgungDung(
        await materialsService.retireBlockers(user, id),
        before.unit,
      )
      if (chan.length > 0)
        throw Conflict(`Chưa ngừng dùng ${before.code} được. ${chan.join(' ')}`)
    }
    const saved = await materialsRepo.patch(id, { is_active: input.active })
    await emit({
      name: 'material.changed',
      material_id: id,
      material_code: saved.code,
      actor_id: user.id,
      source: 'retire',
      source_ref: input.active ? null : reason,
      changes: [
        {
          field: 'is_active',
          before: String(before.is_active),
          after: String(input.active),
        },
      ],
    })
    return saved
  },

  /**
   * Đặt DUNG SAI NHẬN VƯỢT cho cả nhóm (0156) — thao tác bulk của màn danh mục.
   * Quyền như sửa trường mua hàng: Cung ứng lẫn Kho đều đặt được.
   */
  async setGroupTolerance(
    user: User,
    groupName: string,
    pct: number,
  ): Promise<{ updated: number }> {
    await assertAction(user, 'warehouse.material.update_purchasing')
    const updated = await materialsRepo.setGroupTolerance(groupName, pct)
    if (updated === 0) throw NotFound(`Nhóm "${groupName}" không có vật tư nào`)
    return { updated }
  },

  /**
   * ĐỔI NHÓM / NHÓM PHỤ HÀNG LOẠT (03/09/2026 — Cung ứng: "thêm/sửa nhóm cho
   * vật tư rất khó thao tác"). Đo được: nhóm Sắt thép có ~149 mã mực/bút/giấy
   * lạc vào và 722 mã trống nhóm phụ — sửa lẻ là 149 lượt ⋯ → Sửa → Lưu.
   *
   * Quyền như sửa trường mua hàng (nhóm/nhóm phụ đều thuộc
   * PURCHASING_EDITABLE_FIELDS). Nhóm CHÍNH phải có trong danh mục nhóm — nó
   * quyết định phạm vi chặn trùng tên, gõ sai là chặn hụt; nhóm PHỤ là nhãn mở.
   * Đổi nhóm chính mà không nói nhóm phụ → nhóm phụ về TRỐNG: nhóm phụ cũ
   * thuộc nhóm cũ, mang sang là bày một cặp nhóm/nhóm-phụ không tồn tại.
   * Mỗi mã một vết (0177) — sổ vết đọc theo mã, gộp là mất dấu.
   */
  async regroup(
    user: User,
    input: { ids: string[]; group_name?: string; sub_group?: string | null },
  ): Promise<{ updated: number }> {
    await assertAction(user, 'warehouse.material.update_purchasing')
    const patch: { group_name?: string; sub_group?: string | null } = {}
    if (input.group_name !== undefined) {
      const tax = await materialTaxonomy()
      if (!tax.groups.some((g) => g.name === input.group_name)) {
        throw NotFound(`Nhóm "${input.group_name}" không có trong danh mục nhóm`)
      }
      patch.group_name = input.group_name
      patch.sub_group = input.sub_group === undefined ? null : input.sub_group
    } else if (input.sub_group !== undefined) {
      patch.sub_group = input.sub_group
    }
    const before = await materialsRepo.regroup(input.ids, patch)
    if (before.length === 0) throw NotFound('Không tìm thấy vật tư nào trong danh sách')
    invalidateTaxonomy()
    for (const b of before) {
      await emit({
        name: 'material.changed',
        material_id: b.id,
        material_code: b.code,
        actor_id: user.id,
        source: 'manual',
        source_ref: null,
        changes: diffMaterial(
          b as unknown as Record<string, unknown>,
          patch as Record<string, unknown>,
        ),
      })
    }
    return { updated: before.length }
  },

  /**
   * CẬP NHẬT DANH MỤC từ hộp xác nhận sau khi lưu đơn đặt (13/08/2026 — user
   * chốt: không tự ghi ngầm, người soạn duyệt danh sách rồi mới ghi).
   *
   * An toàn hai lớp: (1) `catalogFillPatch` kiểm FILL-EMPTY-ONLY trên bản danh
   * mục MỚI NHẤT — giữa lúc lưu đơn và lúc bấm đồng ý mà ai đó vừa khai giá trị
   * thì bỏ qua, không đè; (2) đi qua `update()` nên chia-chủ-quyền 0136 vẫn
   * enforce (mọi trường ở đây thuộc PURCHASING_EDITABLE_FIELDS).
   */
  async enrichFromOrder(
    user: User,
    items: { material_id: string; set: Record<string, unknown>; price?: number }[],
    /** Mã đơn vừa lưu — vào sổ vết để truy được "ô này vào vì đơn nào" (0177). */
    poCode?: string | null,
  ): Promise<{ updated: number }> {
    let updated = 0
    for (const it of items) {
      const m = await materialsRepo.findById(it.material_id)
      if (!m) continue
      // Giá có thể tới ở `price` (màn v2) hoặc lẫn trong `set` (màn cũ đổ phẳng
      // cả danh sách đề xuất) — bóc ra trước, phần còn lại mới là fill-empty.
      const { last_purchase_price: priceInSet, ...fill } = it.set as CatalogLineInfo & {
        last_purchase_price?: number
      }
      const price = it.price ?? priceInSet
      const patch: Record<string, unknown> = {
        ...(catalogFillPatch(m, fill as CatalogLineInfo) ?? {}),
      }
      /*
       * GIÁ MUA GẦN NHẤT — ĐÈ, không fill-empty (29/08/2026).
       *
       * Trước ngày này giá do handler `po.ordered` tự ghi lúc đơn gửi NCC,
       * không hỏi ai; user chốt chuyển sang HỎI ngay lúc lưu đơn. Vẫn kiểm lại
       * ở đây thay vì tin số client gửi: giữa lúc bày hộp và lúc bấm đồng ý mà
       * có đơn khác vừa ghi đúng con số ấy thì bỏ qua, khỏi đẻ một dòng vết
       * "8.500 → 8.500". Ghi qua `update()` nên sổ vết 0177 vẫn đủ.
       */
      if (price != null && Number(m.last_purchase_price) !== Number(price)) {
        patch.last_purchase_price = price
      }
      if (Object.keys(patch).length === 0) continue
      await materialsService.update(user, it.material_id, patch, {
        source: 'po_enrich',
        source_ref: poCode ?? null,
      })
      updated++
    }
    return { updated }
  },
}

export { isWarehouseUser, canViewWarehouse }
