import { db } from '@/server/db'
import { hetTrang, lo, type Row } from '@/modules/dept/supply/npl-theo-lenh.repo'
import { apKhuCho } from '@/modules/dept/supply/khu-cho.repo'
import type { LienHe } from '@/lib/kho-so-don-mua'

/**
 * KHO · SỔ ĐƠN MUA — data access. Phần dòng / tên NCC / phiếu nhập dùng lại repo
 * của Đơn mua theo lệnh (cùng truy vấn → cùng số); ở đây chỉ thêm thứ sổ cần mà
 * màn kia không có: MỌI đơn (cả ngoài lệnh, cả đã về đủ), khu chờ theo dòng, sự
 * cố còn mở, số phiếu giao NCC.
 */

/**
 * Mọi đơn: nháp / chờ duyệt (CHỈ XEM — từ 22/12/2026, chủ dự án cho Kho xem để
 * chuẩn bị), đã duyệt trở đi, và huỷ (lõi chỉ giữ huỷ còn phiếu).
 */
const TRANG_THAI = [
  'draft',
  'pending_approval',
  'approved',
  'ordered',
  'confirmed',
  'in_transit',
  'partial',
  'received',
  'closed',
  'cancelled',
]

export type SdmDonRaw = {
  id: string
  code: string
  status: string
  expected_at: string | null
  production_order_id: string | null
  supplier_id: string | null
  assigned_to: string | null
  created_by: string | null
  supplier_doc_no: string | null
}

export const soDonMuaRepo = {
  async listDon(): Promise<SdmDonRaw[]> {
    const rows = await hetTrang((from, to) =>
      db()
        .from('supply_purchase_orders')
        .select(
          'id, code, status, expected_at, production_order_id, supplier_id, assigned_to, created_by, supplier_doc_no',
        )
        .in('status', TRANG_THAI)
        .order('id')
        .range(from, to),
    )
    return rows as unknown as SdmDonRaw[]
  },

  /**
   * Đã về (ĐÃ TRỪ khu chờ — `apKhuCho`) + lượng khu chờ + chốt thiếu, theo dòng.
   * Một lượt đọc thay vì `daVe` + `khuChoCuaDong` (hai lượt khu chờ).
   */
  async soDong(
    poIds: string[],
  ): Promise<Map<string, { received: number; closed: boolean; khu_cho: number }>> {
    const out = new Map<string, { received: number; closed: boolean; khu_cho: number }>()
    for (const ids of lo(poIds)) {
      const rows = await hetTrang((from, to) =>
        db()
          .from('supply_po_line_status')
          .select('id, qty_ordered, qty_received, closed_short_at')
          .in('po_id', ids)
          .order('id')
          .range(from, to),
      )
      const ap = await apKhuCho(
        rows.map((x) => ({ ...x, id: String(x.id) })) as {
          id: string
          qty_ordered: unknown
          qty_received: unknown
          closed_short_at: string | null
        }[],
      )
      for (const r of ap) {
        out.set(r.id, {
          received: Number(r.qty_received) || 0,
          closed: r.closed_short_at != null,
          khu_cho: r.qty_khu_cho,
        })
      }
    }
    return out
  },

  /**
   * Số sự cố CÒN MỞ theo đơn (toàn hệ thống chỉ vài chục — không lọc `.in`).
   * Vẫn đọc theo trang: `.limit(5000)` trước đây không nới được trần 1.000 dòng
   * của PostgREST, và đọc theo trang không tốn thêm lượt nào khi dưới 1.000 dòng.
   */
  async suCoMo(): Promise<Map<string, number>> {
    const rows = await hetTrang((from, to) =>
      db()
        .from('supply_po_issues')
        .select('po_id')
        .eq('status', 'mo')
        .order('id')
        .range(from, to),
    )
    const out = new Map<string, number>()
    for (const r of rows) {
      const id = String(r.po_id)
      out.set(id, (out.get(id) ?? 0) + 1)
    }
    return out
  },

  /** Tên · chức danh · số điện thoại của người phụ trách đơn (bước 3, 11/12/2026). */
  async lienHe(ids: string[]): Promise<Map<string, LienHe>> {
    const out = new Map<string, LienHe>()
    for (const part of lo(ids)) {
      const { data, error } = await db()
        .from('users')
        .select('id, name, email, title, phone')
        .in('id', part)
      if (error) throw new Error(error.message)
      for (const r of (data ?? []) as Row[])
        out.set(String(r.id), {
          ten: String(r.name || r.email || ''),
          chuc: r.title ? String(r.title).trim() || null : null,
          sdt: r.phone ? String(r.phone).trim() || null : null,
        })
    }
    return out
  },

  /** Số phiếu giao NCC ghi trên các phiếu nhập. */
  async soNccPhieu(docIds: string[]): Promise<Map<string, string>> {
    const out = new Map<string, string>()
    for (const ids of lo(docIds)) {
      const { data, error } = await db()
        .from('warehouse_docs')
        .select('id, supplier_doc_no')
        .in('id', ids)
        .not('supplier_doc_no', 'is', null)
      if (error) throw new Error(error.message)
      for (const r of (data ?? []) as Row[])
        if (r.supplier_doc_no) out.set(String(r.id), String(r.supplier_doc_no))
    }
    return out
  },
}
