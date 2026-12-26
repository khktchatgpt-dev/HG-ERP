import type { DonCu } from '@/lib/dau-don-mua'
import type { PoTemplate } from '@/lib/po-template'
import { db } from '@/server/db'
import { docHet } from '@/server/doc-het'

const mot = <T>(x: T | T[] | null): T | null => (Array.isArray(x) ? (x[0] ?? null) : x)

/** Đọc cho đầu đơn mua lúc soạn — CHỈ ĐỌC. */
export const dauDonRepo = {
  /** Mọi đơn mua chưa huỷ, mới nhất trước. */
  async donCu(): Promise<DonCu[]> {
    const rows = await docHet((from, to) =>
      db()
        .from('supply_purchase_orders')
        .select(
          'id, code, supplier_id, status, template, currency, vat_rate, price_includes_vat, signer_role, terms_quality, terms_delivery_place, terms_payment, terms_invoice, terms_lead_time, supplier:supply_suppliers(name)',
        )
        .neq('status', 'cancelled')
        .order('created_at', { ascending: false })
        .order('id')
        .range(from, to),
    )
    return rows.map((r) => ({
      id: r.id,
      code: r.code,
      supplier_id: r.supplier_id,
      supplier_name: mot(r.supplier)?.name ?? '?',
      status: r.status,
      template: r.template,
      currency: r.currency,
      vat_rate: r.vat_rate == null ? null : Number(r.vat_rate),
      price_includes_vat: r.price_includes_vat,
      signer_role: r.signer_role,
      terms: {
        quality: r.terms_quality ?? '',
        delivery_place: r.terms_delivery_place ?? '',
        payment: r.terms_payment ?? '',
        invoice: r.terms_invoice ?? '',
        lead_time: r.terms_lead_time ?? '',
      },
    }))
  },

  /** Các mẫu mỗi NCC từng dùng trên đơn chưa huỷ (không lặp) — xem `mauDuyNhat`. */
  async mauTheoNcc(): Promise<
    Record<string, { t: PoTemplate; form_id: string | null }[]>
  > {
    const rows = await docHet((from, to) =>
      db()
        .from('supply_purchase_orders')
        .select('id, supplier_id, template, chup:supply_po_form_snapshots(form_id)')
        .neq('status', 'cancelled')
        .order('id')
        .range(from, to),
    )
    const out: Record<string, { t: PoTemplate; form_id: string | null }[]> = {}
    for (const r of rows) {
      const ds = (out[r.supplier_id] ??= [])
      const x = { t: r.template as PoTemplate, form_id: mot(r.chup)?.form_id ?? null }
      if (!ds.some((y) => y.t === x.t && y.form_id === x.form_id)) ds.push(x)
    }
    return out
  },

  /** Khách, ngày xuất, tên sản phẩm của các lệnh gắn đơn. */
  async lenh(ids: string[]): Promise<
    {
      khach: string
      xuat: string | null
      sp: { ten: string; sl: number; dvt: string }[]
    }[]
  > {
    // prettier-ignore
    if (ids.length === 0) return []
    const { data, error } = await db()
      .from('production_orders')
      .select(
        'id, ship_date, customer:sales_customers(name), lines:production_order_lines(name_vi, product_code, qty, unit)',
      ) // prettier-ignore
      .in('id', ids)
    if (error) throw new Error(error.message)
    return (data ?? []).map((r) => ({
      khach: mot(r.customer)?.name ?? '',
      xuat: r.ship_date,
      sp: (r.lines ?? []).map((l) => ({ ten: l.name_vi || l.product_code || '', sl: Number(l.qty ?? 0), dvt: l.unit?.trim() || '' })), // prettier-ignore
    }))
  },

  /** Lệnh đang chạy sắp tới ngày xuất. */
  async sapXuat(tu: string): Promise<{ id: string; code: string; xuat: string }[]> {
    const { data, error } = await db()
      .from('production_orders')
      .select('id, code, ship_date')
      .in('status', ['approved', 'in_progress'])
      .gte('ship_date', tu)
      .order('ship_date')
      .order('code')
      .limit(3)
    if (error) throw new Error(error.message)
    return (data ?? []).map((r) => ({ id: r.id, code: r.code, xuat: r.ship_date! }))
  },
}
