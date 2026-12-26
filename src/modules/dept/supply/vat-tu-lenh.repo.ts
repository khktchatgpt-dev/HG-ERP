import { db } from '@/server/db'
import { theoLo } from '@/server/theo-lo'
import type {
  VtlDongRaw,
  VtlDonRaw,
  VtlLanVe,
  VtlLink,
  VtlMat,
  VtlNeed,
} from '@/lib/vat-tu-theo-lenh'
import { LOAI_KHONG_MUA, type HoSoMat, type HoSoPart } from '@/lib/vat-tu-lenh-ho-so'
import { hetTrang, type Row } from './npl-theo-lenh.repo'

/**
 * VẬT TƯ THEO LỆNH × SẢN PHẨM — data access (B2, 22/12/2026). Thuần truy vấn;
 * gom / tính / xếp trạng thái ở `lib/vat-tu-theo-lenh`, ghép ở
 * `vat-tu-lenh.service`. Chỉ ĐỌC: bảng kê mua (0329), dòng lệnh, đơn mua, sổ kho.
 */

type One<T> = T | T[] | null
const first = <T>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)
const num = (v: unknown): number => Number(v) || 0
const numOrNull = (v: unknown): number | null => (v == null ? null : Number(v))
const str = (v: unknown): string | null => (v == null || v === '' ? null : String(v))
const ngay = (v: unknown): string => String(v ?? '').slice(0, 10)

const NEED_COLS =
  'id, product_id, sort_order, group_name, name, spec, unit, qty_per_product, buy_unit, per_buy_unit, shared_name, no_compare, no_compare_reason, uncertain, source, source_note, note, question, question_to, reviewed_at, reviewed_by, created_at, updated_at'
const DON_COLS =
  'id, code, status, production_order_id, expected_at, ordered_at, approved_at, created_at, assigned_to, created_by, supplier:supply_suppliers(name)'

export type VtlLenhRaw = {
  id: string
  code: string
  status: string
  ship_date: string | null
}

/** Dòng bảng kê như DB trả: còn mang id người rà, service đổi ra tên. */
export type VtlNeedRaw = VtlNeed & { reviewed_by: string | null }

export type VtlDongLenhRaw = {
  product_id: string | null
  product_code: string
  name_vi: string | null
  customer_item_code: string | null
  unit: string | null
  qty: number
  sort_order: number
}

const donTu = (r: Row): VtlDonRaw => ({
  id: String(r.id),
  code: String(r.code),
  status: String(r.status),
  ngay: ngay(r.ordered_at ?? r.approved_at ?? r.created_at),
  production_order_id: (r.production_order_id as string) ?? null,
  ncc: str(first(r.supplier as One<Row>)?.name),
  hen: r.expected_at ? ngay(r.expected_at) : null,
  // Cùng luật "đơn của ai" với trang đơn mua: người được giao, đơn cũ thì người lập.
  nguoi_id: str(r.assigned_to ?? r.created_by),
})

/**
 * Lọc dòng định mức vật tư MUA: mọi loại trừ khung, gỗ. Dòng chưa ghi loại vẫn tính
 * (lib coi là "Khác") — `not.in` trần sẽ bỏ sót vì NULL không khớp phép so nào.
 */
const LOC_VAT_TU_MUA = `group_code.is.null,group_code.not.in.(${LOAI_KHONG_MUA.join(',')})`

export const vatTuLenhRepo = {
  /** Sản phẩm đã có bảng kê mua (đọc hết — bảng tăng chậm, một cột). */
  async spCoBangKe(): Promise<string[]> {
    const rows = await hetTrang((from, to) =>
      db()
        .from('supply_product_needs')
        .select('product_id')
        .order('product_id')
        .range(from, to),
    )
    return [...new Set(rows.map((r) => String(r.product_id)))]
  },

  /** (lệnh, sản phẩm) của các dòng lệnh chứa những sản phẩm này. */
  async lenhCuaSp(
    productIds: string[],
  ): Promise<{ production_order_id: string; product_id: string }[]> {
    const rows = await theoLo<Row>(productIds, (lo) =>
      db()
        .from('production_order_lines')
        .select('id, production_order_id, product_id')
        .in('product_id', lo)
        .order('id'),
    )
    return rows.map((r) => ({
      production_order_id: String(r.production_order_id),
      product_id: String(r.product_id),
    }))
  },

  /** Lệnh đang chạy (đã duyệt / đang sản xuất) — cho ô chọn lệnh. */
  async lenhDangChay(): Promise<VtlLenhRaw[]> {
    const rows = await hetTrang((from, to) =>
      db()
        .from('production_orders')
        .select('id, code, status, ship_date')
        .in('status', ['approved', 'in_progress'])
        .order('id')
        .range(from, to),
    )
    return rows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      status: String(r.status),
      ship_date: (r.ship_date as string) ?? null,
    }))
  },

  async lenhTheoId(ids: string[]): Promise<VtlLenhRaw[]> {
    const rows = await theoLo<Row>(ids, (lo) =>
      db()
        .from('production_orders')
        .select('id, code, status, ship_date')
        .in('id', lo)
        .order('id'),
    )
    return rows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      status: String(r.status),
      ship_date: (r.ship_date as string) ?? null,
    }))
  },

  async dongLenh(lsxId: string): Promise<VtlDongLenhRaw[]> {
    const rows = await hetTrang((from, to) =>
      db()
        .from('production_order_lines')
        .select(
          'id, product_id, product_code, name_vi, customer_item_code, unit, qty, sort_order',
        )
        .eq('production_order_id', lsxId)
        .order('sort_order')
        .order('id')
        .range(from, to),
    )
    return rows.map((r) => ({
      product_id: (r.product_id as string) ?? null,
      product_code: String(r.product_code ?? ''),
      name_vi: str(r.name_vi),
      customer_item_code: str(r.customer_item_code),
      unit: str(r.unit),
      qty: num(r.qty),
      sort_order: num(r.sort_order),
    }))
  },

  /** Mã, tên của hồ sơ sản phẩm; `xacNhan` = Kỹ thuật đã xác nhận / khoá định mức. */
  async tenSp(
    ids: string[],
  ): Promise<Map<string, { code: string; name: string; xacNhan: boolean }>> {
    const rows = await theoLo<Row>(ids, (lo) =>
      db()
        .from('technical_products')
        .select('id, code, name, bom_checked_at, locked_at')
        .in('id', lo)
        .order('id'),
    )
    return new Map(
      rows.map((r) => [
        String(r.id),
        {
          code: String(r.code ?? ''),
          name: String(r.name ?? ''),
          xacNhan: r.bom_checked_at != null || r.locked_at != null,
        },
      ]),
    )
  },

  /** (lệnh, sản phẩm) của các lệnh — chỉ dòng lệnh có gắn hồ sơ sản phẩm. */
  async spCuaLenh(
    lenhIds: string[],
  ): Promise<{ production_order_id: string; product_id: string }[]> {
    const rows = await theoLo<Row>(lenhIds, (lo) =>
      db()
        .from('production_order_lines')
        .select('id, production_order_id, product_id')
        .in('production_order_id', lo)
        .not('product_id', 'is', null)
        .order('id'),
    )
    return rows.map((r) => ({
      production_order_id: String(r.production_order_id),
      product_id: String(r.product_id),
    }))
  },

  /**
   * Sản phẩm mà hồ sơ có ít nhất một dòng định mức thuộc loại vật tư MUA — mọi loại
   * trừ khung, gỗ (`LOAI_KHONG_MUA`).
   */
  async spCoDinhMucMua(productIds: string[]): Promise<Set<string>> {
    const rows = await theoLo<Row>(productIds, (lo) =>
      db()
        .from('technical_product_parts')
        .select('id, product_id')
        .in('product_id', lo)
        .or(LOC_VAT_TU_MUA)
        .order('id'),
    )
    return new Set(rows.map((r) => String(r.product_id)))
  },

  /**
   * (sản phẩm, loại) của các dòng định mức vật tư mua — bản nhẹ của `hoSoParts`, cho
   * trang Bảng kê mua và lúc thêm dòng: chỉ cần biết hồ sơ đang có loại nào.
   */
  async hoSoLoai(
    productIds: string[],
  ): Promise<{ product_id: string; group_code: string | null }[]> {
    const rows = await theoLo<Row>(productIds, (lo) =>
      db()
        .from('technical_product_parts')
        .select('id, product_id, group_code')
        .in('product_id', lo)
        .or(LOC_VAT_TU_MUA)
        .order('id'),
    )
    return rows.map((r) => ({
      product_id: String(r.product_id),
      group_code: str(r.group_code),
    }))
  },

  /**
   * Dòng định mức ở hồ sơ của các sản phẩm — MỌI loại: `lib/vat-tu-lenh-ho-so` lọc
   * loại đặt mua theo định mức và đếm phần còn lại để nói vì sao một sản phẩm trống.
   */
  async hoSoParts(productIds: string[]): Promise<HoSoPart[]> {
    const rows = await theoLo<Row>(productIds, (lo) =>
      db()
        .from('technical_product_parts')
        .select(
          'id, product_id, sort_order, material_code, part_name, group_code, material_note, qty, unit, total_length_m, weight_kg, paint_area_m2, volume_m3, bar_length_m, waste_pct',
        )
        .in('product_id', lo)
        .order('product_id')
        .order('sort_order')
        .order('id'),
    )
    return rows.map((r) => ({
      product_id: String(r.product_id),
      sort_order: num(r.sort_order),
      material_code: str(r.material_code),
      part_name: str(r.part_name),
      group_code: str(r.group_code),
      material_note: str(r.material_note),
      qty: numOrNull(r.qty),
      unit: str(r.unit),
      total_length_m: numOrNull(r.total_length_m),
      weight_kg: numOrNull(r.weight_kg),
      paint_area_m2: numOrNull(r.paint_area_m2),
      volume_m3: numOrNull(r.volume_m3),
      bar_length_m: numOrNull(r.bar_length_m),
      waste_pct: numOrNull(r.waste_pct),
    }))
  },

  /** Vật tư theo MÃ CHỮ — định mức nối danh mục kho bằng mã, không bằng id (0096). */
  async matTheoMa(codes: string[]): Promise<HoSoMat[]> {
    const rows = await theoLo<Row>(codes, (lo) =>
      db()
        .from('warehouse_materials')
        .select('id, code, name, unit, group_name, sub_group, default_bar_length_m')
        .in('code', lo)
        .order('id'),
    )
    return rows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      name: String(r.name ?? ''),
      unit: String(r.unit ?? ''),
      nhom: str(r.sub_group) ?? str(r.group_name),
      default_bar_length_m: numOrNull(r.default_bar_length_m),
    }))
  },

  /** Dòng bảng kê của các sản phẩm, theo thứ tự dòng. */
  async needs(productIds: string[]): Promise<VtlNeedRaw[]> {
    const rows = await theoLo<Row>(productIds, (lo) =>
      db()
        .from('supply_product_needs')
        .select(NEED_COLS)
        .in('product_id', lo)
        .order('product_id')
        .order('sort_order')
        .order('id'),
    )
    return rows.map((r) => ({
      id: String(r.id),
      product_id: String(r.product_id),
      sort_order: num(r.sort_order),
      group_name: str(r.group_name),
      name: String(r.name ?? ''),
      spec: str(r.spec),
      unit: str(r.unit),
      qty_per_product: numOrNull(r.qty_per_product),
      buy_unit: str(r.buy_unit),
      per_buy_unit: numOrNull(r.per_buy_unit),
      shared_name: str(r.shared_name),
      no_compare: r.no_compare === true,
      no_compare_reason: str(r.no_compare_reason),
      uncertain: r.uncertain === true,
      source: str(r.source),
      source_note: str(r.source_note),
      note: str(r.note),
      question: str(r.question),
      question_to: str(r.question_to),
      reviewed_at: str(r.reviewed_at),
      reviewed_by: str(r.reviewed_by),
      reviewed_by_name: null,
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    }))
  },

  /** Mã gắn với các dòng bảng kê, kèm mã / tên / ĐVT / nhóm trong danh mục. */
  async links(needIds: string[]): Promise<{ links: VtlLink[]; mats: VtlMat[] }> {
    const rows = await theoLo<Row>(needIds, (lo) =>
      db()
        .from('supply_product_need_materials')
        .select(
          'id, need_id, material_id, spec_match, is_suggestion, mat:warehouse_materials(code, name, unit, group_name, sub_group)',
        )
        .in('need_id', lo)
        .order('id'),
    )
    const mats = new Map<string, VtlMat>()
    const links: VtlLink[] = rows.map((r) => {
      const mat = first(r.mat as One<Row>)
      const id = String(r.material_id)
      if (!mats.has(id))
        mats.set(id, {
          id,
          code: String(mat?.code ?? '?'),
          name: String(mat?.name ?? ''),
          unit: str(mat?.unit),
          nhom: str(mat?.sub_group) ?? str(mat?.group_name),
        })
      return {
        need_id: String(r.need_id),
        material_id: id,
        spec_match: str(r.spec_match),
        is_suggestion: r.is_suggestion === true,
      }
    })
    return { links, mats: [...mats.values()] }
  },

  /** Đơn (mọi trạng thái trừ huỷ) có lệnh chính là lệnh này. */
  async donCuaLenh(lsxId: string): Promise<VtlDonRaw[]> {
    const rows = await hetTrang((from, to) =>
      db()
        .from('supply_purchase_orders')
        .select(DON_COLS)
        .eq('production_order_id', lsxId)
        .neq('status', 'cancelled')
        .order('id')
        .range(from, to),
    )
    return rows.map(donTu)
  },

  /**
   * Nhà cung cấp của MỘT đơn: tên, điện thoại, người liên hệ — ô thông tin của trang Một
   * vật tư (bản rà 8 bước 7). Đơn không có nhà cung cấp thì null.
   */
  async nccCuaDon(poId: string): Promise<{
    id: string
    ten: string
    dienThoai: string | null
    lienHe: string | null
    dtLienHe: string | null
  } | null> {
    const { data, error } = await db()
      .from('supply_purchase_orders')
      .select(
        'id, supplier:supply_suppliers(id, name, phone, contact_name, contact_phone)',
      )
      .eq('id', poId)
      .maybeSingle()
    if (error) throw error
    const n = first((data as Row | null)?.supplier as One<Row>)
    if (!n) return null
    return {
      id: String(n.id),
      ten: String(n.name ?? ''),
      dienThoai: str(n.phone),
      lienHe: str(n.contact_name),
      dtLienHe: str(n.contact_phone),
    }
  },

  /** Đơn theo id — đơn của lệnh khác có dòng chia sang lệnh đang xem. */
  async donTheoId(poIds: string[]): Promise<VtlDonRaw[]> {
    const rows = await theoLo<Row>(poIds, (lo) =>
      db()
        .from('supply_purchase_orders')
        .select(DON_COLS)
        .in('id', lo)
        .neq('status', 'cancelled')
        .order('id'),
    )
    return rows.map(donTu)
  },

  /**
   * Dòng của các đơn (bỏ dòng phí / dịch vụ, 0234), chưa có số đã về — service
   * ghép từ `nplTheoLenhRepo.daVe` để cùng nguồn với màn NPL theo lệnh.
   */
  async dongCuaDon(
    poIds: string[],
  ): Promise<(Omit<VtlDongRaw, 'received' | 'closed'> & { ma: string | null })[]> {
    const rows = await theoLo<Row>(poIds, (lo) =>
      db()
        .from('supply_purchase_order_lines')
        .select(
          'id, po_id, material_id, qty_ordered, unit_price, line_unit, line_name, line_kind, spec, mat:warehouse_materials(code, name, unit, group_name, sub_group)',
        )
        .in('po_id', lo)
        .order('id'),
    )
    return rows
      .filter((r) => r.line_kind !== 'phi')
      .map((r) => {
        const mat = first(r.mat as One<Row>)
        return {
          id: String(r.id),
          po_id: String(r.po_id),
          material_id: (r.material_id as string) ?? null,
          ma: str(mat?.code),
          ten: String(mat?.name ?? r.line_name ?? '(dòng không tên)'),
          dvt: String(r.line_unit || mat?.unit || ''),
          nhom: str(mat?.sub_group) ?? str(mat?.group_name),
          spec: str(r.spec),
          qty: num(r.qty_ordered),
          gia: numOrNull(r.unit_price),
        }
      })
  },

  /**
   * Các lần hàng về của dòng đơn: cộng RÒNG theo (dòng, phiếu) — nhập cộng, xuất trả /
   * đảo phiếu trừ; dòng sổ không gắn phiếu thì cộng theo ngày. Dòng sổ ở khu chờ
   * (blocked) không tính là đã về (`lib/po-khu-cho`). Mang theo số phiếu để trang một
   * vật tư kể được "về theo phiếu nào".
   */
  async lanVe(lineIds: string[]): Promise<VtlLanVe[]> {
    const mv = await theoLo<Row>(lineIds, (lo) =>
      db()
        .from('warehouse_movements')
        .select('id, po_line_id, direction, qty, stock_status, doc_id, created_at')
        .in('po_line_id', lo)
        .order('id'),
    )
    const docIds = mv.map((m) => m.doc_id).filter((x): x is string => !!x)
    const docs = await theoLo<Row>(docIds, (lo) =>
      db().from('warehouse_docs').select('id, code, doc_date').in('id', lo).order('id'),
    )
    const ngayPhieu = new Map(docs.map((d) => [String(d.id), ngay(d.doc_date)]))
    const soPhieu = new Map(docs.map((d) => [String(d.id), str(d.code)]))
    const cong = new Map<string, VtlLanVe>()
    for (const m of mv) {
      if (m.stock_status === 'blocked') continue
      const line = String(m.po_line_id)
      const d =
        (m.doc_id ? ngayPhieu.get(String(m.doc_id)) : undefined) || ngay(m.created_at)
      const phieu = m.doc_id ? (soPhieu.get(String(m.doc_id)) ?? null) : null
      const k = `${line}|${phieu ?? d}`
      const cu = cong.get(k) ?? { line_id: line, ngay: d, qty: 0, phieu }
      cu.qty += m.direction === 'in' ? num(m.qty) : -num(m.qty)
      cong.set(k, cu)
    }
    return [...cong.values()]
  },

  /** Tồn kho dùng được (`warehouse_stock.qty_ok`) theo mã. */
  async ton(materialIds: string[]): Promise<Map<string, number>> {
    const rows = await theoLo<Row>(materialIds, (lo) =>
      db()
        .from('warehouse_stock')
        .select('material_id, qty_ok')
        .in('material_id', lo)
        .order('material_id'),
    )
    const out = new Map<string, number>()
    for (const r of rows) {
      const id = String(r.material_id)
      out.set(id, (out.get(id) ?? 0) + num(r.qty_ok))
    }
    return out
  },
}
