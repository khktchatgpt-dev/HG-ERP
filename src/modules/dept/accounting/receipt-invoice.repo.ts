import { db } from '@/server/db'

/** Phiếu kho kèm NCC / đơn mua suy từ dòng sổ (NCC không nằm trên phiếu). */
export type InvoiceDoc = {
  id: string
  code: string
  kind: string
  status: string
  reversal_of_doc_id: string | null
  invoice: { symbol: string | null; no: string; date: string } | null
  suppliers: { id: string; name: string }[]
  po_ids: string[]
}

type One<T> = T | T[] | null
const first = <T>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

type RawDoc = {
  id: string
  code: string
  kind: string
  status: string
  reversal_of_doc_id: string | null
  supplier_invoice_symbol: string | null
  supplier_invoice_no: string | null
  supplier_invoice_date: string | null
}
type RawMove = {
  doc_id: string
  line: One<{ po: One<{ id: string; supplier: One<{ id: string; name: string }> }> }>
}

const DOC_SELECT =
  'id, code, kind, status, reversal_of_doc_id, supplier_invoice_symbol, supplier_invoice_no, supplier_invoice_date'

async function withSuppliers(docs: RawDoc[]): Promise<InvoiceDoc[]> {
  if (docs.length === 0) return []
  const { data, error } = await db()
    .from('warehouse_movements')
    .select(
      'doc_id, line:supply_purchase_order_lines(po:supply_purchase_orders(id, supplier:supply_suppliers(id, name)))',
    ) // prettier-ignore
    .in(
      'doc_id',
      docs.map((d) => d.id),
    )
    .not('po_line_id', 'is', null)
  if (error) throw new Error(error.message)
  const sup = new Map<string, Map<string, string>>()
  const pos = new Map<string, Set<string>>()
  for (const m of (data ?? []) as unknown as RawMove[]) {
    const po = first(first(m.line)?.po ?? null)
    if (!po) continue
    const s = first(po.supplier)
    if (s) {
      const cur = sup.get(m.doc_id) ?? new Map<string, string>()
      cur.set(s.id, s.name)
      sup.set(m.doc_id, cur)
    }
    const p = pos.get(m.doc_id) ?? new Set<string>()
    p.add(po.id)
    pos.set(m.doc_id, p)
  }
  return docs.map((d) => ({
    id: d.id,
    code: d.code,
    kind: d.kind,
    status: d.status,
    reversal_of_doc_id: d.reversal_of_doc_id,
    invoice:
      d.supplier_invoice_no && d.supplier_invoice_date
        ? { symbol: d.supplier_invoice_symbol, no: d.supplier_invoice_no, date: d.supplier_invoice_date } // prettier-ignore
        : null,
    suppliers: [...(sup.get(d.id) ?? new Map())].map(([id, name]) => ({ id, name })),
    po_ids: [...(pos.get(d.id) ?? [])],
  }))
}

export const receiptInvoiceRepo = {
  async docs(ids: string[]): Promise<InvoiceDoc[]> {
    const { data, error } = await db()
      .from('warehouse_docs')
      .select(DOC_SELECT)
      .in('id', ids)
    if (error) throw new Error(error.message)
    return withSuppliers((data ?? []) as RawDoc[])
  },

  /** Mọi phiếu đang mang hoá đơn này (cùng số, cùng ký hiệu — null so null). */
  async docsWithInvoice(symbol: string | null, no: string): Promise<InvoiceDoc[]> {
    let q = db().from('warehouse_docs').select(DOC_SELECT).eq('supplier_invoice_no', no)
    q = symbol
      ? q.eq('supplier_invoice_symbol', symbol)
      : q.is('supplier_invoice_symbol', null)
    const { data, error } = await q
    if (error) throw new Error(error.message)
    return withSuppliers((data ?? []) as RawDoc[])
  },

  async set(
    ids: string[],
    inv: { symbol: string | null; no: string | null; date: string | null },
    by: string,
  ): Promise<void> {
    const { error } = await db()
      .from('warehouse_docs')
      .update({
        supplier_invoice_symbol: inv.no ? inv.symbol : null,
        supplier_invoice_no: inv.no,
        supplier_invoice_date: inv.no ? inv.date : null,
        supplier_invoice_by: inv.no ? by : null,
        supplier_invoice_at: inv.no ? new Date().toISOString() : null,
      })
      .in('id', ids)
    if (error) throw new Error(error.message)
  },
}
