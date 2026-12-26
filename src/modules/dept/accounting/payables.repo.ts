import { db } from '@/server/db'
import { docHet } from '@/server/doc-het'
import { soTienDaTra, type PaymentKind } from '@/lib/mua-san'
import { itemLabel, type ReceiptMove } from '@/lib/ap-receipt-ledger'

/**
 * CÔNG NỢ NCC (GĐ C.1 — plan-ke-toan-cong-no-ncc): phát sinh KHÔNG lưu cứng —
 * đọc từ movements NHẬN CÓ GIÁ (0161 Kho thấy giá) join ngược PO → NCC;
 * phiếu đảo (movement `out` mang po_line_id) tự cấn trừ bằng dấu âm.
 * Bảng duy nhất của riêng kế toán là sổ THANH TOÁN (0167).
 */

/** 1 movement nhận/đảo có giá, đã kèm ngữ cảnh PO + NCC. */
export type ReceiptValueRow = {
  qty: number
  unit_cost: number
  direction: 'in' | 'out'
  created_at: string
  doc_code: string | null
  doc_date: string | null
  supplier_doc_no: string | null
  po_id: string
  po_code: string
  currency: string
  supplier_id: string
  supplier_name: string
  payment_terms: string | null
}

/** Một phiếu chi chờ hoàn ứng cho nhân viên (0279). */
export type ChoHoanUngRow = {
  id: string
  paid_by_user_id: string
  payer_name: string
  kind: PaymentKind
  amount: number
  currency: string
  paid_on: string
  note: string | null
  po_id: string | null
  po_code: string | null
  shop: string | null
  doc_no: string | null
}

export type SupplierPayment = {
  id: string
  supplier_id: string
  po_id: string | null
  amount: number
  currency: string
  paid_on: string
  method: string | null
  ref_no: string | null
  note: string | null
  created_by: string | null
  created_at: string
  created_by_name: string | null
  po_code: string | null
  /** 'refund' trừ vào đã trả — cộng qua `soTienDaTra` (0279). */
  kind: PaymentKind
  /** Nhân viên ứng tiền riêng; trống = công ty trả (0279). */
  paid_by_user_id: string | null
  reimbursed_at: string | null
}

const MOVE_SELECT =
  'qty, unit_cost, direction, created_at, doc:warehouse_docs(code, doc_date, supplier_doc_no), line:supply_purchase_order_lines(po_id, po:supply_purchase_orders(id, code, currency, supplier_id, supplier:supply_suppliers(name, short_name, payment_terms)))'

type One<T> = T | T[] | null
const first = <T>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

type RawMove = {
  qty: unknown
  unit_cost: unknown
  direction: string
  created_at: string
  doc: One<{ code: string; doc_date: string; supplier_doc_no: string | null }>
  line: One<{
    po_id: string
    po: One<{
      id: string
      code: string
      currency: string
      supplier_id: string
      supplier: One<{
        name: string
        short_name: string | null
        payment_terms: string | null
      }>
    }>
  }>
}

function unwrapMoves(rows: RawMove[] | null): ReceiptValueRow[] {
  const out: ReceiptValueRow[] = []
  for (const r of rows ?? []) {
    const line = first(r.line)
    const po = line ? first(line.po) : null
    if (!po) continue
    const supplier = first(po.supplier)
    const doc = first(r.doc)
    out.push({
      qty: Number(r.qty),
      unit_cost: Number(r.unit_cost),
      direction: r.direction === 'out' ? 'out' : 'in',
      created_at: r.created_at,
      doc_code: doc?.code ?? null,
      doc_date: doc?.doc_date ?? null,
      supplier_doc_no: doc?.supplier_doc_no ?? null,
      po_id: po.id,
      po_code: po.code,
      currency: po.currency,
      supplier_id: po.supplier_id,
      supplier_name: supplier?.short_name || supplier?.name || '?',
      payment_terms: supplier?.payment_terms ?? null,
    })
  }
  return out
}

const PAY_SELECT =
  'id, supplier_id, po_id, amount, currency, paid_on, method, ref_no, note, kind, paid_by_user_id, reimbursed_at, created_by, created_at, actor:users!accounting_supplier_payments_created_by_fkey(name), po:supply_purchase_orders(code)'

type RawPay = Omit<SupplierPayment, 'created_by_name' | 'po_code'> & {
  actor: One<{ name: string | null }>
  po: One<{ code: string }>
}

function unwrapPays(rows: RawPay[] | null): SupplierPayment[] {
  return (rows ?? []).map((r) => ({
    ...r,
    actor: undefined,
    po: undefined,
    amount: Number(r.amount),
    created_by_name: first(r.actor)?.name ?? null,
    po_code: first(r.po)?.code ?? null,
  })) as unknown as SupplierPayment[]
}

const LEDGER_MOVE_SELECT =
  'id, qty, unit_cost, direction, doc:warehouse_docs(id, code, doc_date, supplier_doc_no, reversal_of_doc_id, supplier_invoice_symbol, supplier_invoice_no, supplier_invoice_date), line:supply_purchase_order_lines(sort_order, spec, line_name, line_unit, material:warehouse_materials(name, unit), po:supply_purchase_orders(id, code, currency, supplier_id, vat_rate, price_includes_vat, terms_payment, lsx:production_orders!supply_purchase_orders_production_order_id_fkey(code), supplier:supply_suppliers(name, short_name, payment_net_days)))'

type RawLedgerMove = {
  id: string
  qty: unknown
  unit_cost: unknown
  direction: string
  doc: One<{ id: string; code: string; doc_date: string; supplier_doc_no: string | null; reversal_of_doc_id: string | null; supplier_invoice_symbol: string | null; supplier_invoice_no: string | null; supplier_invoice_date: string | null }> // prettier-ignore
  line: One<{
    sort_order: number | null
    spec: string | null
    line_name: string | null
    line_unit: string | null
    material: One<{ name: string | null; unit: string | null }>
    po: One<{
      id: string
      code: string
      currency: string | null
      supplier_id: string
      vat_rate: unknown
      price_includes_vat: boolean | null
      terms_payment: string | null
      lsx: One<{ code: string }>
      supplier: One<{
        name: string
        short_name: string | null
        payment_net_days: number | null
      }>
    }>
  }>
}

export const payablesRepo = {
  /**
   * Movement gắn dòng đơn mua — nguyên liệu SỔ CÔNG NỢ THEO HÀNG NHẬN
   * (`lib/ap-receipt-ledger`). Lấy CẢ dòng chưa có giá: sổ không cộng chúng
   * nhưng phải đếm để nói mình đang thiếu.
   *
   * Phân trang 1.000 dòng/lượt: PostgREST cắt mọi truy vấn ở trần 1.000 dòng
   * BẤT KỂ `.limit()` — sổ cắt cụt thì dư đầu kỳ sai mà không báo lỗi gì.
   */
  async receiptMovesForLedger(): Promise<ReceiptMove[]> {
    const rows: RawLedgerMove[] = []
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db()
        .from('warehouse_movements')
        .select(LEDGER_MOVE_SELECT)
        .not('po_line_id', 'is', null)
        .order('id')
        .range(from, from + 999)
      if (error) throw new Error(error.message)
      rows.push(...((data ?? []) as unknown as RawLedgerMove[]))
      if ((data ?? []).length < 1000) break
    }
    /*
      TÊN ĐẦY ĐỦ, KHÔNG DÙNG TÊN TẮT. Đo 31/10/2026: tên tắt vừa trùng ("Taiwant"
      là cả Nhôm Đoàn Gia lẫn Ngô Sơn, "TN" là cả Tường Nguyên lẫn Thiên Nghĩa)
      vừa khó đọc ("MT", "HP", "BB") — sổ Kế toán gọi NCC theo tên, và tên đầy đủ
      là tên in trên hoá đơn.
    */
    const displayName = (s: { name: string; short_name: string | null } | null) =>
      s?.name?.trim() || s?.short_name?.trim() || '—'

    const out: ReceiptMove[] = []
    for (const r of rows) {
      const doc = first(r.doc)
      const line = first(r.line)
      const po = line ? first(line.po) : null
      if (!doc || !po || !line) continue
      const sup = first(po.supplier)
      const mat = first(line.material)
      out.push({
        move_id: r.id,
        line_order: line.sort_order ?? null,
        item_name: itemLabel(mat?.name || line.line_name || '—', line.spec),
        item_unit: mat?.unit || line.line_unit || null,
        lsx_code: first(po.lsx)?.code ?? null,
        qty: Number(r.qty),
        unit_cost: r.unit_cost == null ? null : Number(r.unit_cost),
        direction: r.direction === 'out' ? 'out' : 'in',
        doc_id: doc.id,
        doc_code: doc.code,
        doc_date: doc.doc_date,
        supplier_doc_no: doc.supplier_doc_no,
        doc_invoice:
          doc.supplier_invoice_no && doc.supplier_invoice_date
            ? {
                symbol: doc.supplier_invoice_symbol,
                no: doc.supplier_invoice_no,
                date: doc.supplier_invoice_date,
              }
            : null,
        is_reversal: !!doc.reversal_of_doc_id,
        reversal_of_doc_id: doc.reversal_of_doc_id,
        po_id: po.id,
        po_code: po.code,
        currency: po.currency || 'VND',
        supplier_id: po.supplier_id,
        supplier_name: displayName(sup),
        vat_rate: po.vat_rate == null ? null : Number(po.vat_rate),
        price_includes_vat: !!po.price_includes_vat,
        terms_payment: po.terms_payment,
        supplier_net_days: sup?.payment_net_days ?? null,
      })
    }
    return out
  },

  /** Mã + ngày của các phiếu GỐC (theo id) — để phiếu đảo nói "đảo phiếu PNK-… nhập ngày …". */
  async docCodes(ids: string[]): Promise<Map<string, { code: string; date: string }>> {
    const out = new Map<string, { code: string; date: string }>()
    const uniq = [...new Set(ids)].filter(Boolean)
    for (let i = 0; i < uniq.length; i += 200) {
      const { data, error } = await db()
        .from('warehouse_docs')
        .select('id, code, doc_date')
        .in('id', uniq.slice(i, i + 200))
      if (error) throw new Error(error.message)
      for (const d of (data ?? []) as { id: string; code: string; doc_date: string }[])
        out.set(d.id, { code: d.code, date: d.doc_date })
    }
    return out
  },

  /** Mọi movement CÓ GIÁ gắn dòng PO — nguyên liệu tính phát sinh. */
  async receiptValues(): Promise<ReceiptValueRow[]> {
    const data = await docHet((from, to) =>
      db()
        .from('warehouse_movements')
        .select(MOVE_SELECT)
        .not('po_line_id', 'is', null)
        .not('unit_cost', 'is', null)
        .order('id')
        .range(from, to),
    )
    return unwrapMoves(data as unknown as RawMove[] | null)
  },

  /**
   * TẠM TÍNH theo ĐƠN NCC ĐÃ XÁC NHẬN — cơ sở thay thế, KHÔNG phải công nợ thật.
   *
   * Vì sao có: sổ công nợ đúng đắn tính theo phiếu nhập kho, nhưng Kho chưa ghi
   * nhận phiếu nào (đo 11/09/2026: 0 phiếu nhập gắn đơn có giá ngoài dữ liệu
   * thử). Kết quả là công nợ ra 0 trong khi đã cam kết 5,68 tỷ, và Kế toán
   * không có gì để nhìn. Cơ sở này cho họ một con số ƯỚC TÍNH trong lúc chờ Kho
   * vào nhịp — màn hình BẮT BUỘC nói rõ đang xem theo cơ sở nào.
   *
   * ⚠ KHÔNG ghi sổ theo số này. Nợ phải trả phát sinh khi hàng về hoặc khi có
   * hoá đơn; NCC gật đầu chưa phải là nợ.
   *
   * Trả về ĐÚNG hình dạng `ReceiptValueRow` để dùng lại `summarizePayables`
   * (đã có test: tách tiền tệ, trừ đã trả). `qty = 1` và `unit_cost = tiền cả
   * dòng` vì tiền của dòng phụ thuộc `price_basis`/`qty2` — nhân lại qty × giá
   * ở đây là dựng nguồn số thứ hai.
   */
  async confirmedPoValues(): Promise<ReceiptValueRow[]> {
    const data = await docHet((from, to) =>
      db()
        .from('supply_purchase_order_lines')
        .select(
          'qty_ordered, unit_price, price_basis, qty2, po:supply_purchase_orders!inner(id, code, currency, status, created_at, supplier_id, supplier:supply_suppliers(name, short_name, payment_terms))',
        )
        .order('id')
        .range(from, to),
    )
    type Raw = {
      qty_ordered: unknown
      unit_price: unknown
      price_basis: 'unit' | 'unit2'
      qty2: unknown
      po: {
        id: string
        code: string
        currency: string
        status: string
        created_at: string
        supplier_id: string
        supplier: { name: string; short_name: string | null; payment_terms: string | null } | null // prettier-ignore
      } | null
    }
    const CONFIRMED_ON = ['confirmed', 'in_transit', 'partial', 'received']
    const out: ReceiptValueRow[] = []
    for (const r of data as unknown as Raw[]) {
      const po = Array.isArray(r.po) ? r.po[0] : r.po
      if (!po || !CONFIRMED_ON.includes(po.status)) continue
      const price = r.unit_price == null ? 0 : Number(r.unit_price)
      const amount =
        r.price_basis === 'unit2' && r.qty2 != null
          ? Number(r.qty2) * price
          : Number(r.qty_ordered ?? 0) * price
      if (!(amount > 0)) continue
      out.push({
        qty: 1,
        unit_cost: Math.round(amount * 100) / 100,
        direction: 'in',
        created_at: po.created_at,
        doc_code: po.code,
        doc_date: po.created_at.slice(0, 10),
        supplier_doc_no: null,
        po_id: po.id,
        po_code: po.code,
        currency: po.currency || 'VND',
        supplier_id: po.supplier_id,
        supplier_name: po.supplier?.short_name || po.supplier?.name || '—',
        payment_terms: po.supplier?.payment_terms ?? null,
      })
    }
    return out
  },

  /**
   * Movement nhận gắn PO nhưng THIẾU GIÁ — phát sinh đang bị đếm hụt.
   * Trả per NCC để màn cảnh báo "n phiếu chưa có giá" thay vì ra số 0 im lặng.
   */
  async receiptsMissingPrice(): Promise<
    { supplier_id: string; supplier_name: string; count: number }[]
  > {
    const { data } = await db()
      .from('warehouse_movements')
      .select(
        'id, line:supply_purchase_order_lines(po:supply_purchase_orders(supplier_id, supplier:supply_suppliers(name, short_name)))',
      )
      .not('po_line_id', 'is', null)
      .is('unit_cost', null)
      .eq('direction', 'in')
      .limit(10000)
    const byId = new Map<
      string,
      { supplier_id: string; supplier_name: string; count: number }
    >()
    type Raw = {
      line: One<{
        po: One<{
          supplier_id: string
          supplier: One<{ name: string; short_name: string | null }>
        }>
      }>
    }
    for (const r of (data ?? []) as unknown as Raw[]) {
      const po = first(first(r.line)?.po ?? null)
      if (!po) continue
      const cur = byId.get(po.supplier_id) ?? {
        supplier_id: po.supplier_id,
        supplier_name: first(po.supplier)?.short_name || first(po.supplier)?.name || '?',
        count: 0,
      }
      cur.count += 1
      byId.set(po.supplier_id, cur)
    }
    return [...byId.values()]
  },

  async listPayments(supplierId?: string): Promise<SupplierPayment[]> {
    let q = db()
      .from('accounting_supplier_payments')
      .select(PAY_SELECT)
      .order('paid_on', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(5000)
    if (supplierId) q = q.eq('supplier_id', supplierId)
    const { data } = await q
    return unwrapPays(data as unknown as RawPay[] | null)
  },

  async findPayment(id: string): Promise<SupplierPayment | null> {
    const { data } = await db()
      .from('accounting_supplier_payments')
      .select(PAY_SELECT)
      .eq('id', id)
      .maybeSingle()
    if (!data) return null
    return unwrapPays([data as unknown as RawPay])[0]
  },

  async insertPayment(row: {
    supplier_id: string
    po_id: string | null
    amount: number
    currency: string
    paid_on: string
    method: string | null
    ref_no: string | null
    note: string | null
    kind: PaymentKind
    paid_by_user_id: string | null
    created_by: string
  }): Promise<void> {
    const { error } = await db().from('accounting_supplier_payments').insert(row)
    if (error) throw new Error(error.message)
  },

  /**
   * Phiếu chi do NHÂN VIÊN ứng tiền riêng mà công ty chưa hoàn (0279) — cả phiếu trả
   * lẫn phiếu sàn hoàn về người đó. Màn Công nợ NCC gom theo người (`noHoanUng`).
   */
  async unreimbursed(): Promise<ChoHoanUngRow[]> {
    const { data, error } = await db()
      .from('accounting_supplier_payments')
      .select(
        'id, paid_by_user_id, kind, amount, currency, paid_on, note, payer:users!accounting_supplier_payments_paid_by_user_id_fkey(name, email), po:supply_purchase_orders(id, code, marketplace_shop, supplier_doc_no)',
      ) // prettier-ignore
      .not('paid_by_user_id', 'is', null)
      .is('reimbursed_at', null)
      .order('paid_on')
      .limit(2000)
    if (error) throw new Error(error.message)
    type Raw = { id: string; paid_by_user_id: string; kind: PaymentKind; amount: number; currency: string; paid_on: string; note: string | null; payer: One<{ name: string | null; email: string }>; po: One<{ id: string; code: string; marketplace_shop: string | null; supplier_doc_no: string | null }> } // prettier-ignore
    return ((data ?? []) as unknown as Raw[]).map((r) => {
      const u = first(r.payer)
      const po = first(r.po)
      return {
        id: r.id,
        paid_by_user_id: r.paid_by_user_id,
        payer_name: u?.name ?? u?.email ?? '—',
        kind: r.kind,
        amount: Number(r.amount),
        currency: r.currency,
        paid_on: r.paid_on,
        note: r.note,
        po_id: po?.id ?? null,
        po_code: po?.code ?? null,
        shop: po?.marketplace_shop ?? null,
        doc_no: po?.supplier_doc_no ?? null,
      }
    })
  },

  /** Tiền đã trả RÒNG theo đơn (phiếu hoàn trừ đi — `soTienDaTra`), 0279. */
  async paidByPoIds(poIds: string[]): Promise<Record<string, number>> {
    if (poIds.length === 0) return {}
    const { data, error } = await db()
      .from('accounting_supplier_payments')
      .select('po_id, amount, kind')
      .in('po_id', poIds)
    if (error) throw new Error(error.message)
    const out: Record<string, number> = {}
    for (const p of (data ?? []) as { po_id: string; amount: number; kind: string }[])
      out[p.po_id] = (out[p.po_id] ?? 0) + soTienDaTra(p)
    return out
  },

  /** Đóng dấu đã hoàn ứng (0279) — chỉ phiếu có người ứng và chưa hoàn. */
  async markReimbursed(id: string, at: string): Promise<boolean> {
    const { data, error } = await db()
      .from('accounting_supplier_payments')
      .update({ reimbursed_at: at })
      .eq('id', id)
      .not('paid_by_user_id', 'is', null)
      .is('reimbursed_at', null)
      .select('id')
    if (error) throw new Error(error.message)
    return (data ?? []).length > 0
  },

  async deletePayment(id: string): Promise<void> {
    const { error } = await db()
      .from('accounting_supplier_payments')
      .delete()
      .eq('id', id)
    if (error) throw new Error(error.message)
  },

  /** NCC của 1 PO — kiểm "PO thuộc đúng NCC" khi ghi thanh toán gắn PO. */
  async poSupplier(poId: string): Promise<string | null> {
    const { data } = await db()
      .from('supply_purchase_orders')
      .select('supplier_id')
      .eq('id', poId)
      .maybeSingle()
    return (data as { supplier_id: string } | null)?.supplier_id ?? null
  },
}
