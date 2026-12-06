import { db } from '@/server/db'
import { dongDonCua, refDongDon } from '@/lib/po-khu-cho'

/**
 * ĐỢT VỀ CỦA ĐƠN — một đợt = một phiếu nhập kho (B3, 05/09/2026). Dùng chung
 * cho tab Đợt giao của chi tiết đơn và file Excel theo lệnh, để hai chỗ không
 * gom đợt theo hai cách rồi lệch nhau.
 *
 * Movement không gắn phiếu (dữ liệu cũ) gom theo NGÀY tạo — vẫn là một đợt,
 * chỉ không có số phiếu. Số nhận = đạt + loại QC (BR-08: "đã về" tính cả phần
 * loại, vì NCC đã giao); cột loại tách riêng để người mua thấy phần trả lại.
 *
 * HÀNG KHU CHỜ không tính là đã về (06/12/2026, lib/po-khu-cho): dòng nhận
 * blocked không vào cột đợt (trả NCC từ khu chờ vì thế cũng không làm lệch cột);
 * phần Kho MỞ KHOÁ thành một đợt riêng mang mã phiếu DCK — cộng ngang các đợt
 * = "Tổng nhận" của dòng.
 */
export type ReceiptBatch = {
  /** yyyy-mm-dd */
  date: string
  doc_id: string | null
  doc_code: string | null
  supplier_doc_no: string | null
  /** line id → SL nhận (đạt + loại) và SL loại. */
  by_line: Record<string, { qty: number; rejected: number }>
}

export async function loadReceiptBatches(
  poIds: string[],
): Promise<Record<string, ReceiptBatch[]>> {
  const out: Record<string, ReceiptBatch[]> = {}
  for (const id of poIds) out[id] = []
  if (poIds.length === 0) return out

  const { data: lineRows } = await db()
    .from('supply_purchase_order_lines')
    .select('id, po_id')
    .in('po_id', poIds)
  const poByLine = new Map(
    ((lineRows ?? []) as { id: string; po_id: string }[]).map((l) => [l.id, l.po_id]),
  )
  const lineIds = [...poByLine.keys()]
  if (lineIds.length === 0) return out

  const { data: mvRows } = await db()
    .from('warehouse_movements')
    .select('po_line_id, doc_id, qty, qty_rejected, created_at')
    .eq('direction', 'in')
    .in('po_line_id', lineIds)
    .or('stock_status.is.null,stock_status.neq.blocked')
    .limit(10000)
  const { data: moKhoa } = await db()
    .from('warehouse_movements')
    .select('ref_no, doc_id, qty, created_at')
    .eq('direction', 'in')
    .eq('stock_status', 'ok')
    .in('ref_no', lineIds.map(refDongDon))
    .limit(10000)
  type Mv = {
    po_line_id: string
    doc_id: string | null
    qty: unknown
    qty_rejected: unknown
    created_at: string
  }
  const tatCa = [
    ...((mvRows ?? []) as Mv[]),
    ...((moKhoa ?? []) as { ref_no: string; doc_id: string | null; qty: unknown; created_at: string }[]).map(
      (m) => ({ po_line_id: dongDonCua(m) ?? '', doc_id: m.doc_id, qty: m.qty, qty_rejected: 0, created_at: m.created_at }), // prettier-ignore
    ),
  ]
  if (tatCa.length === 0) return out

  /*
   * Phiếu đã bị ĐẢO không còn là một đợt về (kiểm thử 06/12/2026: PNK đảo rồi
   * lập lại hiện thành hai cột, cộng ngang 60+40+38 ≠ "Tổng nhận" 98). Phiếu
   * đảo là dòng XUẤT nên không lọt vào đây; chỉ cần bỏ phiếu gốc của nó.
   */
  const ids0 = [...new Set(tatCa.map((m) => m.doc_id).filter((v): v is string => !!v))]
  const daDao = new Set<string>()
  if (ids0.length > 0) {
    const { data: rev } = await db()
      .from('warehouse_docs')
      .select('reversal_of_doc_id')
      .in('reversal_of_doc_id', ids0)
    for (const r of (rev ?? []) as { reversal_of_doc_id: string }[]) daDao.add(r.reversal_of_doc_id) // prettier-ignore
  }
  const mvs = tatCa.filter((m) => !m.doc_id || !daDao.has(m.doc_id))
  if (mvs.length === 0) return out

  const docIds = [...new Set(mvs.map((m) => m.doc_id).filter((v): v is string => !!v))]
  const docById = new Map<
    string,
    { code: string; doc_date: string; supplier_doc_no: string | null }
  >()
  if (docIds.length > 0) {
    const { data: docs } = await db()
      .from('warehouse_docs')
      .select('id, code, doc_date, supplier_doc_no')
      .in('id', docIds)
    for (const d of (docs ?? []) as {
      id: string
      code: string
      doc_date: string
      supplier_doc_no: string | null
    }[]) {
      docById.set(d.id, d)
    }
  }

  const num = (v: unknown) => Number(v) || 0
  // key đợt: theo phiếu nếu có, không thì theo ngày.
  const batchMap = new Map<string, Map<string, ReceiptBatch>>()
  for (const m of mvs) {
    const poId = poByLine.get(m.po_line_id)
    if (!poId) continue
    const doc = m.doc_id ? docById.get(m.doc_id) : undefined
    const date = (doc?.doc_date ?? m.created_at).slice(0, 10)
    const key = doc ? `doc:${m.doc_id}` : `day:${date}`
    const perPo = batchMap.get(poId) ?? new Map<string, ReceiptBatch>()
    const b = perPo.get(key) ?? {
      date,
      doc_id: doc ? m.doc_id : null,
      doc_code: doc?.code ?? null,
      supplier_doc_no: doc?.supplier_doc_no ?? null,
      by_line: {},
    }
    const cur = b.by_line[m.po_line_id] ?? { qty: 0, rejected: 0 }
    const rej = num(m.qty_rejected)
    b.by_line[m.po_line_id] = {
      qty: cur.qty + num(m.qty) + rej,
      rejected: cur.rejected + rej,
    }
    perPo.set(key, b)
    batchMap.set(poId, perPo)
  }
  for (const [poId, perPo] of batchMap) {
    out[poId] = [...perPo.values()].sort((a, b) => a.date.localeCompare(b.date))
  }
  return out
}
