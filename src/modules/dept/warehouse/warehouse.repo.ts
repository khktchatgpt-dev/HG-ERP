import { db } from '@/server/db'
import { isPoTemplate, type PoTemplate } from '@/lib/po-template'
import { searchTokens, xepTheoDoKhop } from '@/lib/search-text'

/** Số mã khớp tối đa đem xếp theo độ khớp (một trang tìm hiếm khi khớp hơn). */
const TRAN_XEP = 1000
import { soMaLonNhat } from '@/lib/material-key'
import type { MaterialUsage } from '@/lib/material-usage'
import { PO_DANG_CHAY } from '@/lib/ngung-dung-ma'
import { supplierIdsIn, withSupplierNames } from '@/lib/material-change-display'

export type Material = {
  id: string
  code: string
  name: string
  unit: string
  /** Mã vạch sẵn có của NCC (EAN…) — ScanInput khớp cả code lẫn barcode (0078). */
  barcode: string | null
  /** Quy cách (0056) — kích thước/thông số, tự điền vào dòng đơn khi chọn vật tư. */
  spec: string | null
  /** Đơn vị TÍNH GIÁ ('kg', 'm²'…) — NULL = giá theo ĐVT mua (0053, giá đv kép). */
  price_unit: string | null
  /** B: hệ số cứng (SL×hệ số); C: định mức kg/đơn-vị-đặt (vd 10.1 kg/cây) — sửa theo cân thực. */
  unit2_factor: number | null
  group_name: string | null
  /** Nhóm phụ trong nhóm chính (0111) — 106 nhóm của sổ Cung ứng. */
  sub_group: string | null
  min_stock: number
  /** Bù tồn (0043, nghiệp vụ ① Cung ứng): trần tồn + ngưỡng/lô đặt lại. */
  max_stock: number | null
  /** Dung sai NHẬN VƯỢT % trên SL đặt của dòng PO (0156) — 0 = chặn mọi mức vượt. */
  over_tolerance_pct: number
  reorder_point: number | null
  reorder_qty: number | null
  shelf_location: string | null
  /** Tự-điền lên đơn (0055). */
  vat_rate: number | null
  default_supplier_id: string | null
  last_purchase_price: number | null
  /** Mẫu đơn đặt hàng mặc định (0106) — quyết định bộ cột khi soạn đơn cho vật tư này. */
  po_template: PoTemplate | null
  /** Nhôm (0109): kg/m và dài cây mặc định — mẫu đơn nhôm nhân ra tổng kg. */
  kg_per_m: number | null
  /** kg mỗi ĐƠN VỊ ĐẶT (kg/tấm, kg/cuộn) — 0112. */
  kg_per_unit: number | null
  default_bar_length_m: number | null
  /** Đóng gói mua (0124): 1 pack_unit = pack_size ĐVT gốc (vd 1 bì = 500 con). */
  pack_size: number | null
  pack_unit: string | null
  /** Vật liệu / màu (0124) — cột "Vật liệu" của đơn phụ kiện/inox. */
  material_grade: string | null
  /** Thông số theo nhóm (0137): bao bì — cách mở AD/MR/ĐK + SP mỗi thùng. */
  open_style: string | null
  pcs_per_ctn: number | null
  /** Thông số theo nhóm (0137): kim loại — màu / bề mặt ("inox bóng"). */
  finish: string | null
  /** m³ mỗi đơn vị đặt (0178) — mẫu đơn gỗ tính tiền theo m³. */
  m3_per_unit: number | null
  /** Bảo hành dạng chữ, "12 tháng" (0178) — mẫu đơn MRO. */
  warranty_text: string | null
  note: string | null
  /** Khai nhanh từ form đơn đặt, chờ Kho rà lại (0136) — gỡ cờ khi đã chuẩn hoá. */
  needs_review: boolean
  /** Key trường khai vội cần rà (0138) — chip từng trường trên màn Kho. */
  needs_review_fields: string[]
  created_by: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

/*
 * DANH SÁCH CỘT PHẢI KHỚP DB — select một cột chưa tồn tại thì PostgREST ném
 * lỗi cho MỌI truy vấn danh mục, và màn "Vật tư & giá mua" hiện "danh mục
 * trống" chứ không báo lỗi gì (đúng cái bẫy đã dính lúc thêm 0178). Thêm cột
 * vào đây thì migration tương ứng phải apply TRƯỚC.
 */
const COLS =
  'id, code, name, unit, barcode, spec, price_unit, unit2_factor, group_name, sub_group, min_stock, max_stock, over_tolerance_pct, reorder_point, reorder_qty, shelf_location, vat_rate, default_supplier_id, last_purchase_price, po_template, kg_per_m, kg_per_unit, default_bar_length_m, pack_size, pack_unit, material_grade, open_style, pcs_per_ctn, finish, m3_per_unit, warranty_text, note, needs_review, needs_review_fields, created_by, is_active, created_at, updated_at'

export type ListFilter = {
  q?: string
  group_name?: string
  active_only: boolean
  /** Chỉ mã NGỪNG DÙNG — chip "Ngừng dùng" của màn Vật tư (05/10/2026). */
  inactive_only?: boolean
  /** true = chỉ vật tư "chờ Kho rà" (0136). */
  needs_review?: boolean
  /**
   * Giới hạn trong đúng bộ mã này (màn Kho & tồn của Cung ứng: tập "đang có đơn
   * chưa về" tính từ bảng đơn, SQL của danh mục không suy ra được). Danh sách
   * rỗng = không có ứng viên nào → trả rỗng, KHÔNG âm thầm bỏ điều kiện.
   */
  ids?: string[]
  /**
   * Hai rổ VIỆC CỦA KHO (Bước 4 — màn danh mục bản Kho). Đo 16/09/2026: chỉ
   * 5/13.229 mã khai ngưỡng tồn, nên cảnh báo "sắp hết" của cả phân hệ gần
   * như không chạy — "chưa khai ngưỡng" là một hàng đợi việc, không phải một
   * bộ lọc cho vui.
   */
  no_min_stock?: boolean
  no_shelf?: boolean
  /** Chưa có nhóm con — rổ việc "chia nhóm" của khu Mua hàng (29/09/2026: 1.288 mã). */
  no_sub?: boolean
  page: number
  page_size: number
}

// Postgres `numeric` về qua PostgREST là CHUỖI (vd "20.00") → ép về number để
// đúng type + sắp xếp/so sánh số chuẩn.
function toMaterial(row: Record<string, unknown>): Material {
  return {
    ...(row as Material),
    min_stock: Number(row.min_stock ?? 0),
    max_stock: row.max_stock == null ? null : Number(row.max_stock),
    over_tolerance_pct: Number(row.over_tolerance_pct ?? 0),
    reorder_point: row.reorder_point == null ? null : Number(row.reorder_point),
    reorder_qty: row.reorder_qty == null ? null : Number(row.reorder_qty),
    unit2_factor: row.unit2_factor == null ? null : Number(row.unit2_factor),
    vat_rate: row.vat_rate == null ? null : Number(row.vat_rate),
    last_purchase_price:
      row.last_purchase_price == null ? null : Number(row.last_purchase_price),
    // Cột DB là text tự do — lọc qua isPoTemplate để giá trị lạ về null thay vì
    // chảy xuống form soạn đơn rồi hỏng bộ cột.
    po_template: isPoTemplate(row.po_template) ? row.po_template : null,
    kg_per_m: row.kg_per_m == null ? null : Number(row.kg_per_m),
    kg_per_unit: row.kg_per_unit == null ? null : Number(row.kg_per_unit),
    default_bar_length_m:
      row.default_bar_length_m == null ? null : Number(row.default_bar_length_m),
    pack_size: row.pack_size == null ? null : Number(row.pack_size),
    pcs_per_ctn: row.pcs_per_ctn == null ? null : Number(row.pcs_per_ctn),
    // Chưa apply 0178 thì hai cột không có trong row → null, không phải undefined.
    m3_per_unit: row.m3_per_unit == null ? null : Number(row.m3_per_unit),
    warranty_text: (row.warranty_text as string | null) ?? null,
  }
}

export const materialsRepo = {
  async list(filter: ListFilter): Promise<{ rows: Material[]; total: number }> {
    const coTu = searchTokens(filter.q ?? '').length > 0
    // Có từ khoá thì vòng đầu chỉ lấy id + mã + tên để xếp (xem dưới).
    let q = db()
      .from('warehouse_materials')
      .select(coTu ? 'id, code, name' : COLS, { count: 'exact' })
      .order('code', { ascending: true })

    if (filter.active_only) q = q.eq('is_active', true)
    if (filter.inactive_only) q = q.eq('is_active', false)
    if (filter.group_name) q = q.eq('group_name', filter.group_name)
    if (filter.needs_review) q = q.eq('needs_review', true)
    if (filter.no_min_stock) q = q.eq('min_stock', 0)
    if (filter.no_shelf) q = q.is('shelf_location', null)
    if (filter.no_sub) q = q.is('sub_group', null)
    // `in` chịu được vài nghìn id qua POST-style filter của PostgREST; tập gọi
    // thực tế là số mã đang có đơn mở nên nhỏ hơn thế nhiều.
    if (filter.ids) q = q.in('id', filter.ids)
    // Tìm KHÔNG DẤU trên search_text (0127) — AND từng từ, gõ "vit 4x15" vẫn trúng.
    for (const t of searchTokens(filter.q ?? '')) q = q.ilike('search_text', `%${t}%`)

    const from = (filter.page - 1) * filter.page_size
    const to = from + filter.page_size - 1

    /*
     * Có từ khoá → xếp theo ĐỘ KHỚP, không theo mã (09/12/2026, Kho: gõ "phi 6
     * đặc" không ra NH-1070 "phi 6 đặc" — hàng trăm mã CN…/BAO… khớp rời từng chữ
     * đứng trước nó theo A→Z và chiếm hết 20 dòng). Lấy id+mã+tên của tối đa
     * `TRAN_XEP` mã khớp, xếp (`xepTheoDoKhop`), cắt đúng trang, rồi mới nạp đủ cột.
     */
    if (coTu) {
      const { data: ung, count, error: e1 } = await q.range(0, TRAN_XEP - 1)
      if (e1) throw new Error(e1.message)
      const xep = xepTheoDoKhop((ung ?? []) as unknown as { id: string; code: string; name: string }[], filter.q ?? '') // prettier-ignore
      const ids = xep.slice(from, to + 1).map((r) => r.id)
      if (ids.length === 0) return { rows: [], total: count ?? 0 }
      const { data, error } = await db()
        .from('warehouse_materials')
        .select(COLS)
        .in('id', ids)
      if (error) throw new Error(error.message)
      const theoId = new Map(
        ((data as Record<string, unknown>[] | null) ?? []).map((r) => [
          r.id as string,
          r,
        ]),
      )
      return {
        rows: ids.flatMap((id) => (theoId.has(id) ? [toMaterial(theoId.get(id)!)] : [])),
        total: count ?? 0,
      }
    }

    q = q.range(from, to)
    const { data, count } = await q
    return {
      rows: ((data as Record<string, unknown>[] | null) ?? []).map(toMaterial),
      total: count ?? 0,
    }
  },

  /**
   * Đếm theo BỘ LỌC ĐANG XEM, không đếm cả danh mục.
   *
   * StatsBar trước đây cộng từ mảng đã nạp về client. Trang nạp 1.000 dòng đầu
   * trong khi danh mục có 12.991 nên mọi con số đều là của 1.000 dòng đó, mà
   * nhãn thì không nói gì — đọc xong tưởng cả kho chỉ có ngần ấy.
   */
  async counts(filter: {
    q?: string
    group_name?: string
    /**
     * PHẢI nhận cùng bộ lọc với `list`, nếu không `total` nói dối.
     *
     * Thiếu nó (tới 14/09/2026): bật lọc "chờ Kho rà" thì danh sách trả 52 mã
     * nhưng `total` vẫn đếm cả 13.226 — chân bảng ghi "1–50 trong 13.226 mã ·
     * Trang 1/265" trong khi bấm sang trang 2 là hết dòng. Cả
     * `/planning/materials` lẫn `/mua-hang/vat-tu` cùng dính, vì cùng gọi hàm
     * này. Đúng nguyên tắc 3 của sổ thiết kế: con số là một lời hứa, và nó
     * phải đếm bằng ĐÚNG bộ lọc mà trang đang áp.
     */
    needs_review?: boolean
    no_sub?: boolean
    /** Chỉ mã đang dùng — rổ chia nhóm đếm cùng nguồn với trang Nhóm vật tư. */
    active_only?: boolean
    inactive_only?: boolean
  }): Promise<{
    total: number
    active: number
    noShelf: number
    needsReview: number
    noMinStock: number
    /** Chưa có nhóm con, trong đúng bộ lọc đang áp. */
    noSub: number
    /** Mã ngừng dùng trong đúng bộ lọc (bỏ qua cờ đang dùng / ngừng) — số trên chip. */
    inactive: number
  }> {
    const base = (withActiveFlag = true) => {
      let q = db().from('warehouse_materials').select('*', { count: 'exact', head: true })
      if (filter.group_name) q = q.eq('group_name', filter.group_name)
      if (filter.needs_review) q = q.eq('needs_review', true)
      if (filter.no_sub) q = q.is('sub_group', null)
      if (withActiveFlag && filter.active_only) q = q.eq('is_active', true)
      if (withActiveFlag && filter.inactive_only) q = q.eq('is_active', false)
      // Cùng luật tìm không dấu với list — hai nơi lệch nhau là StatsBar nói dối.
      for (const t of searchTokens(filter.q ?? '')) q = q.ilike('search_text', `%${t}%`)
      return q
    }
    const [all, act, shelf, review, noMin, noSub, off] = await Promise.all([
      base(),
      base().eq('is_active', true),
      base().is('shelf_location', null),
      // Khai nhanh từ form đơn, chờ Kho rà (0136) — ô đếm để Kho khỏi quên.
      base().eq('needs_review', true),
      // Chưa khai ngưỡng tồn tối thiểu — rổ việc của màn danh mục bản Kho.
      base().eq('min_stock', 0),
      // Chỉ mã ĐANG DÙNG: cùng số với `material-groups.overview` (trang Nhóm vật
      // tư) — bấm số ở đó sang rổ này phải ra đúng số đó (đo 29/09: 1.286 vs 1.288).
      base().is('sub_group', null).eq('is_active', true),
      base(false).eq('is_active', false),
    ])
    return {
      total: all.count ?? 0,
      active: act.count ?? 0,
      noShelf: shelf.count ?? 0,
      needsReview: review.count ?? 0,
      noMinStock: noMin.count ?? 0,
      noSub: noSub.count ?? 0,
      inactive: off.count ?? 0,
    }
  },

  async findById(id: string): Promise<Material | null> {
    const { data } = await db()
      .from('warehouse_materials')
      .select(COLS)
      .eq('id', id)
      .maybeSingle()
    return data ? toMaterial(data) : null
  },

  /**
   * Nhóm vật tư theo MÃ (trang Đơn mua theo lệnh, 01/12/2026) — kể cả mã đã ngừng
   * dùng: đơn cũ vẫn mang chúng. Mã khớp đúng chữ, chia lô 200.
   */
  async nhomTheoMa(codes: string[]): Promise<Map<string, string | null>> {
    const ks = [...new Set(codes.filter(Boolean))]
    const out = new Map<string, string | null>()
    for (let i = 0; i < ks.length; i += 200) {
      const { data, error } = await db()
        .from('warehouse_materials')
        .select('code, group_name')
        .in('code', ks.slice(i, i + 200))
      if (error) throw new Error(error.message)
      for (const r of (data ?? []) as { code: string; group_name: string | null }[])
        out.set(r.code, r.group_name)
    }
    return out
  },

  /** Tra nhiều mã một lượt (form "Dán từ Excel") — chỉ mã đang dùng; so mã KHÔNG phân biệt hoa thường. */
  async findByCodes(codes: string[]): Promise<Material[]> {
    const ks = [...new Set(codes.map((c) => c.trim()).filter(Boolean))].slice(0, 500)
    if (ks.length === 0) return []
    const out: Material[] = []
    for (let i = 0; i < ks.length; i += 100) {
      const { data, error } = await db()
        .from('warehouse_materials')
        .select(COLS)
        .eq('is_active', true)
        // Bỏ ký tự đặc biệt của bộ lọc PostgREST (`,()`) và ký tự đại diện của ILIKE (`*%_\`).
        .or(
          ks
            .slice(i, i + 100)
            .map((c) => `code.ilike.${c.replace(/[,()*%_\\]/g, '')}`)
            .join(','),
        )
      if (error) throw new Error(error.message)
      out.push(...((data ?? []) as never[]).map(toMaterial))
    }
    return out
  },

  /** Nhiều mã theo id (hộp Gộp mã, ≤ 20 mã) — cả mã đang ngừng dùng. */
  async findByIds(ids: string[]): Promise<Material[]> {
    if (ids.length === 0) return []
    const { data, error } = await db()
      .from('warehouse_materials')
      .select(COLS)
      .in('id', ids)
    if (error) throw new Error(`materialsRepo.findByIds: ${error.message}`)
    return ((data ?? []) as never[]).map(toMaterial)
  },

  /**
   * GỘP MÃ (0326): điều kiện + thứ sẽ chuyển + tên trên đơn mua gần nhất — hàm DB
   * `warehouse_merge_preview`, cùng danh sách điều kiện hàm gộp chặn.
   */
  async mergePreview(keep: string, drops: string[]): Promise<unknown> {
    const { data, error } = await db().rpc('warehouse_merge_preview', {
      p_keep: keep,
      p_drops: drops,
    })
    if (error) throw new Error(error.message)
    return data
  },

  /** Gộp `drops` vào `keep` trong MỘT giao dịch (`warehouse_merge_materials_many`). */
  async mergeMany(
    keep: string,
    drops: string[],
    name: string | null,
    actor: string,
  ): Promise<unknown> {
    const { data, error } = await db().rpc('warehouse_merge_materials_many', {
      p_keep: keep,
      p_drops: drops,
      p_actor: actor,
      ...(name ? { p_name: name } : {}),
    })
    if (error) throw new Error(error.message)
    return data
  },

  async findByCode(code: string): Promise<Material | null> {
    const { data } = await db()
      .from('warehouse_materials')
      .select(COLS)
      .eq('code', code)
      .maybeSingle()
    return data ? toMaterial(data) : null
  },

  /**
   * ĐỔI MÃ VẬT TƯ (09/10/2026): đơn mua, phiếu kho, giá NCC… trỏ theo id nên tự
   * theo mã mới; chỉ hai bảng còn lưu MÃ CHỮ — định mức hồ sơ SP và BOM chụp của
   * lệnh — mà các view nhu cầu / cân đối nối theo chữ. Đổi theo ở đây, không thì
   * lệnh mất liên kết vật tư. Sổ vết (`warehouse_material_changes`) giữ mã cũ: là
   * lịch sử. Trả số dòng đã đổi ở từng bảng.
   */
  async renameCodeRefs(
    oldCode: string,
    newCode: string,
  ): Promise<{ parts: number; boms: number }> {
    const out = { parts: 0, boms: 0 }
    for (const [t, k] of [
      ['technical_product_parts', 'parts'],
      ['production_order_boms', 'boms'],
    ] as const) {
      const { data, error } = await db()
        .from(t)
        .update({ material_code: newCode })
        .eq('material_code', oldCode)
        .select('material_code')
      if (error) throw new Error(`${t}: ${error.message}`)
      out[k] = data?.length ?? 0
    }
    return out
  },

  /** Đếm chỗ lưu MÃ CHỮ của một mã — form sửa nói trước "đổi mã thì N dòng đổi theo". */
  async codeRefCounts(code: string): Promise<{ parts: number; boms: number }> {
    const head = { count: 'exact' as const, head: true }
    const [p, b] = await Promise.all([
      db()
        .from('technical_product_parts')
        .select('material_code', head)
        .eq('material_code', code),
      db()
        .from('production_order_boms')
        .select('material_code', head)
        .eq('material_code', code),
    ])
    return { parts: p.count ?? 0, boms: b.count ?? 0 }
  },

  /**
   * Mã + tên của một NHÓM — đủ để so trùng tên và suy tiền tố mã đang dùng.
   *
   * Chỉ lấy bốn cột gọn: kéo cả `COLS` mỗi lần khai vật tư là tiền egress thuần
   * tuý. Nhóm trống ('' hoặc null) gom về một rọ — đúng như script dọn trùng vẫn
   * làm, để không so chéo vật liệu.
   *
   * PHẢI ĐỌC HẾT NHÓM, lặp trang. Tới 08/12/2026 hàm gọi `.limit(2000)` một lượt,
   * mà PostgREST trả tối đa 1.000 dòng và IM LẶNG — `limit` lớn hơn không nới
   * được trần đó. Lúc viết nhóm to nhất mới 276 mã nên không ai thấy; khi Nhôm
   * lên 1.201 mã và Sắt 1.276 mã thì chặn trùng tên (`materialsService.create`)
   * chỉ so được 1.000 mã đầu, và 8 tên nhôm đã bị tạo hai lần. Xếp theo `id` để
   * hai trang không chồng, không sót nhau. Có test canh ở `warehouse.repo.test.ts`.
   */
  async namesInGroup(
    groupName: string | null,
  ): Promise<{ id?: string; code: string; name: string; spec?: string | null }[]> {
    // `spec` (17/11/2026): cùng tên khác quy cách là hai mặt hàng — chặn trùng so cả hai.
    // `id`: hộp khai nhanh trùng y hệt thì đưa luôn mã có sẵn vào đơn.
    type Row = { id: string; code: string; name: string; spec: string | null }
    const out: Row[] = []
    for (let from = 0; ; from += 1000) {
      const q = db().from('warehouse_materials').select('id, code, name, spec')
      const { data, error } = await (
        groupName ? q.eq('group_name', groupName) : q.is('group_name', null)
      )
        .order('id')
        .range(from, from + 999)
      if (error) throw new Error(error.message)
      const page = (data as Row[] | null) ?? []
      out.push(...page)
      if (page.length < 1000) break
    }
    return out
  },

  /**
   * Số lớn nhất đang dùng của một tiền tố, để cấp mã kế tiếp.
   *
   * Trước 29/11/2026 hàm lấy MỘT mã cuối theo thứ tự chuỗi — sai khi danh mục có
   * mã cũ lệch khuôn cùng tiền tố (`VT-SON-001` đứng sau `VT-0001`), nên nay đọc
   * hết mã của tiền tố và lấy số lớn nhất bằng `soMaLonNhat` (có test).
   */
  async maxCodeNo(prefix: string): Promise<number> {
    // Đọc HẾT mã mang tiền tố (xem `soMaLonNhat`): mã cuối theo thứ tự chữ có thể
    // là mã cũ sai khuôn như `VT-SON-001`. Lặp trang vì PostgREST trả tối đa 1.000 dòng.
    const codes: string[] = []
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db()
        .from('warehouse_materials')
        .select('code')
        .like('code', `${prefix}-%`)
        .order('code')
        .range(from, from + 999)
      if (error) throw new Error(error.message)
      const page = (data as { code: string }[] | null) ?? []
      codes.push(...page.map((r) => r.code))
      if (page.length < 1000) break
    }
    return soMaLonNhat(codes, prefix)
  },

  async insert(
    row: Omit<Material, 'id' | 'created_at' | 'updated_at' | 'is_active'> & {
      is_active?: boolean
    },
  ): Promise<Material> {
    const { data, error } = await db()
      .from('warehouse_materials')
      .insert(row)
      .select(COLS)
      .single()
    if (error || !data) throw new Error(error?.message ?? 'Insert material failed')
    return toMaterial(data)
  },

  async patch(id: string, patch: Partial<Material>): Promise<Material> {
    const { data, error } = await db()
      .from('warehouse_materials')
      .update(patch)
      .eq('id', id)
      .select(COLS)
      .single()
    if (error || !data) throw new Error(error?.message ?? 'Update material failed')
    return toMaterial(data)
  },

  async delete(id: string): Promise<void> {
    const { error } = await db().from('warehouse_materials').delete().eq('id', id)
    if (error) throw new Error(error.message)
  },

  /**
   * Mã đang nằm ở đâu — đếm MỌI bảng có khoá ngoại tới vật tư (xem
   * `lib/material-usage`). Thêm bảng mới trỏ tới `warehouse_materials` thì
   * thêm vào đây, không thì xoá mã sẽ lọt qua chốt chặn. (Hai bảng cũ có khoá
   * ngoại trong migration đã không còn: `production_order_components` bỏ ở
   * 0084, `stock_cost_layers` không có trong DB — đếm chúng là hỏng cả hàm.)
   */
  async usage(id: string): Promise<MaterialUsage> {
    // Mọi bảng dưới đều có cột `material_id`; ép về một tên cho kiểu sinh sẵn
    // (supabase-js không nhận tên bảng dạng biến string).
    const n = async (table: string) => {
      const { count, error } = await db()
        .from(table as 'warehouse_movements')
        .select('material_id', { count: 'exact', head: true })
        .eq('material_id', id)
      // Đếm hỏng thì coi như ĐÃ dùng — sai về phía an toàn, không xoá nhầm.
      if (error || count == null)
        throw new Error(`Không đếm được ${table}: ${error?.message}`)
      return count
    }
    const [
      po,
      mv,
      stocktake,
      bomLines,
      dies,
      prodComp,
      prices,
      needs,
      plan,
      deNghi,
      chonNcc,
      bangKeMua,
    ] = await Promise.all([
      n('supply_purchase_order_lines'),
      n('warehouse_movements'),
      n('warehouse_stocktake_lines'),
      n('technical_bom_lines'),
      n('technical_die_materials'),
      n('production_components'),
      n('supply_supplier_prices'),
      n('supply_lsx_needs'),
      n('supply_lsx_material_plan'),
      // 0236 — mã đã nằm trên phiếu đề nghị mua của Kho: xoá mã là dòng phiếu mất
      // liên kết (FK set null), Cung ứng không lập đơn từ dòng đó được nữa.
      n('warehouse_purchase_request_lines'),
      // 0275 — NCC đã chọn cho mã trong Kế hoạch mua của lệnh (FK restrict).
      n('supply_lsx_sourcing'),
      // 0329 — mã đã gắn vào một dòng bảng kê mua theo SP (FK restrict).
      n('supply_product_need_materials'),
    ])
    return {
      po,
      stock: mv + stocktake,
      bom: bomLines + dies + prodComp + bangKeMua,
      prices,
      other: needs + plan + chonNcc,
      de_nghi: deNghi,
    }
  },

  /**
   * Mã các đơn mua CÒN CHẠY (`PO_DANG_CHAY`) có dòng trỏ tới mã này — chốt chặn
   * ngừng dùng (18/12/2026): mã ngừng dùng thì Kho không nhập được, đơn kẹt.
   */
  async openPoCodes(id: string): Promise<string[]> {
    const { data, error } = await db()
      .from('supply_purchase_order_lines')
      .select('po:supply_purchase_orders!inner(code, status)')
      .eq('material_id', id)
      .in('po.status', [...PO_DANG_CHAY])
    // Đọc hỏng thì ném — sai về phía an toàn, không ngừng dùng nhầm.
    if (error) throw new Error(`materialsRepo.openPoCodes: ${error.message}`)
    const codes = ((data ?? []) as unknown as { po: { code: string | null } | null }[])
      .map((r) => r.po?.code)
      .filter((c): c is string => !!c)
    return [...new Set(codes)].sort()
  },

  /**
   * `usage` cho NHIỀU mã một lượt (tab "Có thể trùng", 17/12/2026) — cột "Nếu bỏ"
   * phải ra đúng câu hộp Ngừng dùng / xoá sẽ nói, nên đếm ĐÚNG các bảng của
   * `usage` (test `material-usage-tables` canh hai danh sách khớp nhau). Đọc cột
   * `material_id` của các dòng trỏ tới `ids`, lặp trang 1.000 dòng.
   */
  async usageMany(ids: string[]): Promise<Map<string, MaterialUsage>> {
    const out = new Map<string, MaterialUsage>()
    if (ids.length === 0) return out
    const dem = async (table: string) => {
      const c = new Map<string, number>()
      for (let i = 0; i < ids.length; i += 100) {
        const phan = ids.slice(i, i + 100)
        for (let from = 0; ; from += 1000) {
          const { data, error } = await db()
            .from(table as 'warehouse_movements')
            .select('material_id')
            .in('material_id', phan)
            .order('material_id')
            .range(from, from + 999)
          if (error) throw new Error(`Không đếm được ${table}: ${error.message}`)
          const page = (data as { material_id: string }[] | null) ?? []
          for (const r of page) c.set(r.material_id, (c.get(r.material_id) ?? 0) + 1)
          if (page.length < 1000) break
        }
      }
      return c
    }
    const [
      po,
      mv,
      stocktake,
      bomLines,
      dies,
      prodComp,
      prices,
      needs,
      plan,
      deNghi,
      chonNcc,
      bangKeMua,
    ] = await Promise.all([
      dem('supply_purchase_order_lines'),
      dem('warehouse_movements'),
      dem('warehouse_stocktake_lines'),
      dem('technical_bom_lines'),
      dem('technical_die_materials'),
      dem('production_components'),
      dem('supply_supplier_prices'),
      dem('supply_lsx_needs'),
      dem('supply_lsx_material_plan'),
      dem('warehouse_purchase_request_lines'),
      dem('supply_lsx_sourcing'),
      dem('supply_product_need_materials'),
    ])
    const g = (m: Map<string, number>, id: string) => m.get(id) ?? 0
    for (const id of ids) {
      out.set(id, {
        po: g(po, id),
        stock: g(mv, id) + g(stocktake, id),
        bom: g(bomLines, id) + g(dies, id) + g(prodComp, id) + g(bangKeMua, id),
        prices: g(prices, id),
        other: g(needs, id) + g(plan, id) + g(chonNcc, id),
        de_nghi: g(deNghi, id),
      })
    }
    return out
  },

  /** Mọi mã ĐANG DÙNG, đủ cột để nhận diện mã trùng (`lib/vat-tu-trung`). */
  async listForDup(): Promise<
    {
      id: string
      code: string
      name: string
      spec: string | null
      unit: string
      group_name: string | null
      shelf_location: string | null
      created_at: string
    }[]
  > {
    type Row = {
      id: string
      code: string
      name: string
      spec: string | null
      unit: string
      group_name: string | null
      shelf_location: string | null
      created_at: string
    }
    const cols = 'id, code, name, spec, unit, group_name, shelf_location, created_at'
    const { count, error: e0 } = await db()
      .from('warehouse_materials')
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true)
    if (e0 || count == null) throw new Error(`Không đếm được danh mục: ${e0?.message}`)
    // Song song theo trang 1.000 dòng (PostgREST trả tối đa 1.000 / lượt).
    const pages = await Promise.all(
      Array.from({ length: Math.ceil(count / 1000) }, async (_, i) => {
        const { data, error } = await db()
          .from('warehouse_materials')
          .select(cols)
          .eq('is_active', true)
          .order('id')
          .range(i * 1000, i * 1000 + 999)
        if (error) throw new Error(error.message)
        return (data as Row[] | null) ?? []
      }),
    )
    return pages.flat()
  },

  /**
   * Trần tồn theo vật tư (P3.1) — nuôi cảnh báo "mua vượt trần" trên form PO.
   * View warehouse_stock không mang max_stock nên tra thẳng danh mục.
   */
  async maxStockMany(ids: string[]): Promise<Map<string, number | null>> {
    if (ids.length === 0) return new Map()
    const { data } = await db()
      .from('warehouse_materials')
      .select('id, max_stock')
      .in('id', ids)
    return new Map(
      ((data ?? []) as { id: string; max_stock: unknown }[]).map((r) => [
        r.id,
        r.max_stock == null ? null : Number(r.max_stock),
      ]),
    )
  },

  /**
   * ĐỔI NHÓM / NHÓM PHỤ cho một tập mã (03/09/2026) — một câu update, trả bản
   * TRƯỚC của từng mã để service ghi vết thay đổi (0177) đúng như sửa lẻ.
   */
  async regroup(
    ids: string[],
    patch: { group_name?: string; sub_group?: string | null },
  ): Promise<
    { id: string; code: string; group_name: string | null; sub_group: string | null }[]
  > {
    if (ids.length === 0) return []
    const { data: before, error: e1 } = await db()
      .from('warehouse_materials')
      .select('id, code, group_name, sub_group')
      .in('id', ids)
    if (e1) throw new Error(e1.message)
    const rows = (before ?? []) as {
      id: string
      code: string
      group_name: string | null
      sub_group: string | null
    }[]
    if (rows.length === 0) return []
    const { error } = await db()
      .from('warehouse_materials')
      .update(patch)
      .in(
        'id',
        rows.map((r) => r.id),
      )
    if (error) throw new Error(error.message)
    return rows
  },

  /**
   * Đặt DUNG SAI NHẬN VƯỢT cho cả một nhóm (0156) — bulk theo group_name, một
   * câu update thay vì N lượt PATCH (nhóm gỗ/kính hàng trăm mã). Trả số dòng đổi.
   *
   * Đếm bằng số dòng trả về là ĐÚNG cả với nhóm hơn 1.000 mã: trần 1.000 dòng của
   * PostgREST chỉ áp cho lệnh ĐỌC — từ bản 10.0.0 nó không cắt dòng trả về của
   * POST / PATCH / PUT / DELETE (PostgREST #2155). Đừng "sửa" chỗ này sang lặp trang.
   */
  async setGroupTolerance(groupName: string, pct: number): Promise<number> {
    const { data, error } = await db()
      .from('warehouse_materials')
      .update({ over_tolerance_pct: pct })
      .eq('group_name', groupName)
      .select('id')
    if (error) throw new Error(error.message)
    return (data ?? []).length
  },
}

/**
 * Một dòng vết = MỘT Ô đổi (0177). Xem header migration để biết vì sao không
 * chụp cả bản ghi.
 */
export type MaterialChange = {
  id: string
  material_id: string | null
  material_code: string | null
  field: string
  before_value: string | null
  after_value: string | null
  actor_id: string | null
  actor_name: string | null
  source: string
  source_ref: string | null
  created_at: string
}

export const materialChangesRepo = {
  /**
   * Ghi vết. Lỗi được LOG chứ không ném: sổ vết hỏng thì thao tác gốc vẫn phải
   * xong (handler chạy sau khi vật tư đã ghi) — cùng lối với activityRepo.
   */
  async insertMany(
    rows: {
      material_id: string
      material_code: string | null
      field: string
      before_value: string | null
      after_value: string | null
      actor_id: string | null
      source: string
      source_ref: string | null
    }[],
  ): Promise<void> {
    if (rows.length === 0) return
    const { error } = await db().from('warehouse_material_changes').insert(rows)
    if (error) console.error('material change log failed:', error.message)
  },

  /**
   * Lần NGỪNG DÙNG gần nhất của từng mã (05/10/2026) — ngày · người · lý do,
   * cho cột "Ngừng dùng" của danh sách và dải báo đầu panel. Lý do nằm ở
   * `source_ref` của dòng vết `is_active → false` (nguồn `retire`).
   */
  async lastRetire(
    ids: string[],
  ): Promise<Map<string, { at: string; by: string | null; reason: string | null }>> {
    const out = new Map<
      string,
      { at: string; by: string | null; reason: string | null }
    >()
    if (ids.length === 0) return out
    const { data } = await db()
      .from('warehouse_material_changes')
      .select(
        'material_id, source_ref, created_at, actor:users!warehouse_material_changes_actor_id_fkey(name)',
      )
      .in('material_id', ids)
      .eq('field', 'is_active')
      .eq('after_value', 'false')
      .order('created_at', { ascending: false })
    for (const r of (data ?? []) as unknown as {
      material_id: string
      source_ref: string | null
      created_at: string
      actor: { name: string } | null
    }[]) {
      if (out.has(r.material_id)) continue
      out.set(r.material_id, {
        at: r.created_at,
        by: r.actor?.name ?? null,
        reason: r.source_ref,
      })
    }
    return out
  },

  /** Lịch sử của MỘT vật tư — mới nhất trên, kèm tên người sửa. */
  async listByMaterial(materialId: string, limit = 200): Promise<MaterialChange[]> {
    const { data } = await db()
      .from('warehouse_material_changes')
      .select(
        'id, material_id, material_code, field, before_value, after_value, actor_id, source, source_ref, created_at, actor:users!warehouse_material_changes_actor_id_fkey(name)',
      )
      .eq('material_id', materialId)
      .order('created_at', { ascending: false })
      .limit(limit)
    type Raw = Omit<MaterialChange, 'actor_name'> & {
      actor: { name: string | null } | null
    }
    const rows = ((data ?? []) as unknown as Raw[]).map(({ actor, ...r }) => ({
      ...r,
      actor_name: actor?.name ?? null,
    }))
    // "NCC mặc định" ghi UUID — dịch sang tên NCC lúc đọc (lib/material-change-display).
    const ids = supplierIdsIn(rows)
    if (ids.length === 0) return rows
    const { data: sups } = await db().from('supply_suppliers').select('id, name').in('id', ids) // prettier-ignore
    return withSupplierNames(rows, new Map((sups ?? []).map((s) => [s.id, s.name])))
  },
}
