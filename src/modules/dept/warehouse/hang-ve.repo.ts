import { db } from '@/server/db'
import { theoLo } from '@/server/theo-lo'
import { apKhuCho } from '@/modules/dept/supply/khu-cho.repo'
import type { DotMo } from '@/lib/kho-hang-ve'

export type DongVatTu = {
  id: string
  po_id: string
  material_id: string
  spec: string | null
  dimension_text: string | null
  note: string | null
  mat: { code: string; name: string; unit: string | null }
}

/** Lỗi của `theoLo` mang tên việc — biết ngay truy vấn nào hỏng. */
const nem =
  (viec: string) =>
  (e: unknown): never => {
    throw new Error(`hangVeRepo.${viec}: ${e instanceof Error ? e.message : String(e)}`)
  }

/**
 * Nguồn cột "Đợt" của màn Kho › Hàng về (Kho đợt 2 · Bước 1, 12/10/2026).
 *
 * Đặt ở module Kho chứ không chen vào `po-shipments.repo` của Cung ứng: đây là
 * câu hỏi của THỦ KHO ("xe kế tiếp chở gì, đợt nào đã nhập trước"), hai truy vấn
 * gộp cho cả tập đơn đang về thay vì `listByPo` từng đơn (N+1).
 *
 * Mọi truy vấn kiểm `error` và ném: lỗi bị nuốt thì cột Đợt im lặng thành
 * "chưa chia đợt" trên mọi dòng — đúng kiểu màn rỗng câm đã dính ở Đã về (01/10).
 *
 * MỌI truy vấn đi qua `theoLo` (08/12/2026) — trước đó là `.in(…, cả tập đơn)` +
 * `.limit(5000 / 10000)`, dính cả hai trần của `server/theo-lo.ts`: URL quá dài
 * khi tập đơn đang về vượt ~350, và PostgREST cắt im lặng ở 1.000 dòng (limit lớn
 * hơn không nới được). Dòng đơn và dòng đợt là thứ vượt trước: 150 đơn × 8 dòng
 * đã là 1.200. Dòng bị cắt thì `dotKeTiep` coi là "còn chờ" — đợt đã nhập xong
 * vẫn bày thành "đợt sắp tới", bắt thủ kho chờ một chuyến xe không tới.
 */
export const hangVeRepo = {
  /** Đợt CÒN MỞ (planned/arrived) theo đơn + số đợt còn sống (trừ huỷ) làm mẫu số. */
  async dotMoTheoDon(
    poIds: string[],
  ): Promise<Map<string, { dots: DotMo[]; so_dot: number }>> {
    const out = new Map<string, { dots: DotMo[]; so_dot: number }>()
    if (poIds.length === 0) return out
    const rows = await theoLo<{
      id: string
      po_id: string
      seq: number
      expected_date: string
      status: string
    }>(poIds, (lo) =>
      db()
        .from('supply_po_shipments')
        .select('id, po_id, seq, expected_date, status')
        .in('po_id', lo)
        .neq('status', 'cancelled')
        .order('id'),
    ).catch(nem('dotMoTheoDon'))
    const mo = rows.filter((r) => r.status === 'planned' || r.status === 'arrived')
    const linesBy = new Map<string, string[]>()
    if (mo.length > 0) {
      const ls = await theoLo<{ shipment_id: string; po_line_id: string }>(
        mo.map((r) => r.id),
        (lo) =>
          db()
            .from('supply_po_shipment_lines')
            .select('shipment_id, po_line_id')
            .in('shipment_id', lo)
            .order('id'),
      ).catch(nem('dotMoTheoDon lines'))
      for (const l of ls)
        linesBy.set(l.shipment_id, [...(linesBy.get(l.shipment_id) ?? []), l.po_line_id])
    }
    for (const r of rows) {
      const cur = out.get(r.po_id) ?? { dots: [], so_dot: 0 }
      cur.so_dot++
      if (r.status === 'planned' || r.status === 'arrived')
        cur.dots.push({
          id: r.id,
          seq: r.seq,
          date: r.expected_date.slice(0, 10),
          arrived: r.status === 'arrived',
          line_ids: linesBy.get(r.id) ?? [],
        })
      out.set(r.po_id, cur)
    }
    return out
  },

  /**
   * Số sự cố giao hàng CÒN MỞ theo đơn (sổ 0213) — nhãn "N sự cố" trên dòng Hàng
   * về: lô đang chờ Cung ứng xử lý với NCC, thủ kho khỏi nhận nhầm (Bước 3).
   */
  async suCoMoTheoDon(poIds: string[]): Promise<Map<string, number>> {
    const out = new Map<string, number>()
    if (poIds.length === 0) return out
    const rows = await theoLo<{ po_id: string }>(poIds, (lo) =>
      db()
        .from('supply_po_issues')
        .select('po_id')
        .in('po_id', lo)
        .eq('status', 'mo')
        .order('id'),
    ).catch(nem('suCoMoTheoDon'))
    for (const r of rows) out.set(r.po_id, (out.get(r.po_id) ?? 0) + 1)
    return out
  },

  /** Dòng VẬT TƯ của các đơn, kèm quy cách + ghi chú — cách xem "Theo mặt hàng". */
  async dongVatTu(poIds: string[]): Promise<DongVatTu[]> {
    return theoLo<DongVatTu>(poIds, (lo) =>
      db()
        .from('supply_purchase_order_lines')
        .select(
          'id, po_id, material_id, spec, dimension_text, note, mat:warehouse_materials!inner(code, name, unit)',
        )
        .in('po_id', lo)
        .order('id'),
    ).catch(nem('dongVatTu'))
  },

  /** Phần CÒN CHỜ (`qty_open`, 0154) theo dòng đơn — chốt thiếu đếm là xong. */
  async lineOpenByPoIds(poIds: string[]): Promise<Map<string, number>> {
    const out = new Map<string, number>()
    if (poIds.length === 0) return out
    const rows = await theoLo<{ id: string; qty_open: unknown }>(poIds, (lo) =>
      db()
        .from('supply_po_line_status')
        .select('id, qty_ordered, qty_received, qty_open, closed_short_at')
        .in('po_id', lo)
        .order('id'),
    ).catch(nem('lineOpenByPoIds'))
    for (const r of await apKhuCho(rows)) out.set(r.id, Number(r.qty_open ?? 0))
    return out
  },
}
