import { db } from '@/server/db'
import { theoLo } from '@/server/theo-lo'
import { hetTrang, type Row } from './npl-theo-lenh.repo'

/**
 * KHUNG CỦA LỆNH — data access (24/12/2026). Chỉ ĐỌC bảng chi tiết của lệnh
 * (`production_components`, do Thống kê định hình) để Cung ứng xem tổng khung theo quy
 * cách. Gom ở `lib/khung-quy-cach`, ghép ở `khung-lenh.service`.
 */

const num = (v: unknown): number => Number(v) || 0
const numOrNull = (v: unknown): number | null => (v == null ? null : Number(v))
const str = (v: unknown): string | null => (v == null || v === '' ? null : String(v))

/** Nhóm của dòng khung trong bảng chi tiết (cùng mã với định mức hồ sơ). */
const NHOM_KHUNG = 'FRAME'

export type KhungChiTietRaw = {
  line_id: string | null
  ten: string
  cum: string | null
  vat_lieu: string | null
  a: number | null
  b: number | null
  day: number | null
  dai: number | null
  ct_sp: number
}

export type KhungDongLenhRaw = {
  id: string
  product_id: string | null
  product_code: string
  ten: string | null
  qty: number
}

export const khungLenhRepo = {
  /**
   * Dòng CHI TIẾT khung của bảng chi tiết một lệnh. Dòng cụm (`kind = assembly`) không
   * lấy: cụm không phải vật liệu, chi tiết trong cụm đã mang số chi tiết trên MỘT sản
   * phẩm (`qty_per_unit`).
   */
  async chiTiet(lsxId: string): Promise<KhungChiTietRaw[]> {
    const rows = await hetTrang((from, to) =>
      db()
        .from('production_components')
        .select(
          'id, production_order_line_id, cluster, name, material_type, spec_thickness_mm, spec_width_mm, wall_thickness_mm, spec_length_mm, qty_per_unit',
        )
        .eq('production_order_id', lsxId)
        .eq('kind', 'part')
        .eq('group_code', NHOM_KHUNG)
        .order('id')
        .range(from, to),
    )
    return rows.map((r) => ({
      line_id: str(r.production_order_line_id),
      ten: String(r.name ?? ''),
      cum: str(r.cluster),
      vat_lieu: str(r.material_type),
      a: numOrNull(r.spec_thickness_mm),
      b: numOrNull(r.spec_width_mm),
      day: numOrNull(r.wall_thickness_mm),
      dai: numOrNull(r.spec_length_mm),
      ct_sp: num(r.qty_per_unit),
    }))
  },

  /** Mọi dòng của lệnh, theo thứ tự trên lệnh. */
  async dongLenh(lsxId: string): Promise<KhungDongLenhRaw[]> {
    const rows = await hetTrang((from, to) =>
      db()
        .from('production_order_lines')
        .select('id, product_id, product_code, name_vi, qty, sort_order')
        .eq('production_order_id', lsxId)
        .order('sort_order')
        .order('id')
        .range(from, to),
    )
    return rows.map((r) => ({
      id: String(r.id),
      product_id: str(r.product_id),
      product_code: String(r.product_code ?? ''),
      ten: str(r.name_vi),
      qty: num(r.qty),
    }))
  },

  /** Mã, tên và vật liệu khung ghi ở hồ sơ sản phẩm. */
  async hoSo(
    ids: string[],
  ): Promise<Map<string, { code: string; ten: string; vatLieuKhung: string | null }>> {
    const rows = await theoLo<Row>(ids, (lo) =>
      db()
        .from('technical_products')
        .select('id, code, name, frame_material')
        .in('id', lo)
        .order('id'),
    )
    return new Map(
      rows.map((r) => [
        String(r.id),
        {
          code: String(r.code ?? ''),
          ten: String(r.name ?? ''),
          vatLieuKhung: str(r.frame_material),
        },
      ]),
    )
  },
}
