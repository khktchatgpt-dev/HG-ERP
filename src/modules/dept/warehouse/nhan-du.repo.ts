import { db } from '@/server/db'
import { theoLo } from '@/server/theo-lo'

/**
 * Lượng đã nhận RÒNG trên từng dòng đơn TRƯỚC một phiếu nhập — nền của "còn phải
 * nhận lúc lập phiếu" và câu "Dư x" (`lib/kho-nhan-du`, 07/12/2026). Ròng = vào −
 * ra (phiếu đảo, trả NCC), gồm cả QC loại — cùng nghĩa "NCC đã giao" của
 * `supply_po_line_status.qty_received`. "Trước" = dòng sổ ghi trước lúc lập phiếu.
 */
export async function nhanTruocPhieu(
  docId: string,
  docCreatedAt: string,
  poLineIds: readonly string[],
): Promise<Map<string, number>> {
  const rows = await theoLo<{
    po_line_id: string
    doc_id: string | null
    direction: 'in' | 'out'
    qty: number | string | null
    qty_rejected: number | string | null
    created_at: string
  }>(poLineIds, (lo) =>
    db()
      .from('warehouse_movements')
      .select('po_line_id, doc_id, direction, qty, qty_rejected, created_at')
      .in('po_line_id', lo)
      .lt('created_at', docCreatedAt)
      .order('id'),
  )
  const out = new Map<string, number>()
  for (const r of rows) {
    if (r.doc_id === docId) continue
    const sl = Number(r.qty ?? 0) + Number(r.qty_rejected ?? 0)
    out.set(
      r.po_line_id,
      (out.get(r.po_line_id) ?? 0) + (r.direction === 'in' ? sl : -sl),
    )
  }
  return out
}
