import { db } from '@/server/db'
import type { AdjChange } from '@/lib/po-adjust'
import type { RangBuocDon } from '@/lib/po-doi-dau-don'

/**
 * SỔ ĐIỀU CHỈNH ĐƠN MUA (0210) — mỗi lần áp dụng một bản ghi, lưu vĩnh viễn.
 * Ghi đi qua hàm DB `supply_po_apply_adjustment` (một giao dịch, có khoá đơn);
 * repo này chỉ gọi hàm, đọc sổ và đóng dấu "đã gửi NCC".
 */
export type PoAdjustment = {
  id: string
  po_id: string
  seq: number
  reason: string
  /** Nguyên nhân cố định (0227); null = bản ghi trước 0227 chưa phân loại. */
  cause: string | null
  /** Lệnh mà lần điều chỉnh theo (0227) — mã lệnh + mã các đơn khách của lệnh. */
  lsx: { id: string; code: string; orders: string[] }[]
  created_by: string | null
  created_by_name: string | null
  created_at: string
  po_status: string
  currency: string
  subtotal_before: number
  subtotal_after: number
  discount_before: number
  discount_after: number
  vat_before: number
  vat_after: number
  total_before: number
  total_after: number
  delta_by_price: number
  delta_by_qty: number
  lines: AdjChange[]
  header_changes: Record<string, [unknown, unknown]> | null
  sent_at: string | null
  sent_by: string | null
  sent_by_name: string | null
  sent_note: string | null
}

const MONEY = [
  'subtotal_before',
  'subtotal_after',
  'discount_before',
  'discount_after',
  'vat_before',
  'vat_after',
  'total_before',
  'total_after',
  'delta_by_price',
  'delta_by_qty',
] as const

/** Phần chung của một lần sửa đơn đã duyệt, gửi xuống hàm DB `supply_po_sua_don` (0335). */
type SuaChung = {
  poId: string
  baseSeq: number
  actorId: string
  reason: string
  cause: string
  lsxIds: string[]
  updates: Record<string, unknown>[]
  splits: Record<string, unknown>[]
  header: Record<string, unknown>
  /** Đầu đơn đổi — khoá vắng là giữ nguyên. */
  doi: Record<string, unknown>
  record: Record<string, unknown>
}

async function suaDon(
  a: SuaChung & {
    veDu: boolean
    inserts: Record<string, unknown>[]
    deleteIds: string[]
    prices: { id: string; unit_price: number }[]
  },
): Promise<{ seq: number; revalued: number }> {
  const { data, error } = await db().rpc(
    'supply_po_sua_don' as never,
    {
      p_po_id: a.poId,
      p_base_seq: a.baseSeq,
      p_actor: a.actorId,
      p_reason: a.reason,
      p_cause: a.cause,
      p_lsx_ids: a.lsxIds,
      p_ve_du: a.veDu,
      p_updates: a.updates,
      p_inserts: a.inserts,
      p_delete_ids: a.deleteIds,
      p_splits: a.splits,
      p_prices: a.prices,
      p_header: a.header,
      p_doi: a.doi,
      p_record: a.record,
    } as never,
  )
  if (error) {
    const m = error.message ?? ''
    if (m.startsWith('PO_ADJ_STALE:'))
      throw new PoAdjustDbError(m.slice('PO_ADJ_STALE:'.length).trim(), true)
    if (m.startsWith('PO_ADJ:'))
      throw new PoAdjustDbError(m.slice('PO_ADJ:'.length).trim(), false)
    // unique (po_id, seq): hai lượt áp dụng lọt qua cùng lúc.
    if (error.code === '23505')
      throw new PoAdjustDbError('Đơn vừa được điều chỉnh trong lúc bạn đang sửa — tải lại đơn rồi sửa tiếp', true) // prettier-ignore
    throw new Error(m)
  }
  const r = (data ?? {}) as { seq?: unknown; revalued?: unknown }
  return { seq: Number(r.seq), revalued: Number(r.revalued ?? 0) }
}

/** Lỗi nghiệp vụ hàm DB ném ra — service dịch sang 400 / 409. */
export class PoAdjustDbError extends Error {
  constructor(
    message: string,
    readonly stale: boolean,
  ) {
    super(message)
  }
}

export const poAdjustmentsRepo = {
  async listByPo(poId: string): Promise<PoAdjustment[]> {
    const base =
      '*, creator:users!supply_po_adjustments_created_by_fkey(name, email), sender:users!supply_po_adjustments_sent_by_fkey(name, email)'
    const read = (cols: string) =>
      db().from('supply_po_adjustments').select(cols).eq('po_id', poId).order('seq')
    let { data, error } = await read(
      `${base}, lsx:supply_po_adjustment_lsx(production_order_id, lenh:production_orders(id, code, orders:sales_orders!sales_orders_production_order_id_fkey(code)))`,
    )
    // DB chưa áp 0227 (code lên trước migration): đọc như cũ, trang đơn vẫn mở được.
    if (error && /supply_po_adjustment_lsx/.test(error.message))
      ({ data, error } = await read(base))
    if (error) throw new Error(error.message)
    type U = { name: string | null; email: string } | null
    type L =
      | { lenh: { id: string; code: string; orders: { code: string }[] | null } | null }[]
      | null
    return (
      (data ?? []) as unknown as (Record<string, unknown> & {
        creator: U
        sender: U
        lsx: L
      })[]
    ).map(({ creator, sender, lsx, ...r }) => {
      const out = { ...r } as Record<string, unknown>
      out.cause = r.cause ?? null
      out.lsx = (lsx ?? [])
        .map((x) => x.lenh)
        .filter((x) => x != null)
        .map((x) => ({
          id: x.id,
          code: x.code,
          orders: (x.orders ?? []).map((o) => o.code),
        }))
      for (const k of MONEY) out[k] = Number(r[k] ?? 0)
      out.created_by_name = creator?.name ?? creator?.email ?? null
      out.sent_by_name = sender?.name ?? sender?.email ?? null
      return out as PoAdjustment
    })
  },

  /** Lần điều chỉnh mới nhất của đơn (0 = chưa lần nào). */
  async lastSeq(poId: string): Promise<number> {
    const { data, error } = await db()
      .from('supply_po_adjustments')
      .select('seq')
      .eq('po_id', poId)
      .order('seq', { ascending: false })
      .limit(1)
    if (error) throw new Error(error.message)
    return Number(data?.[0]?.seq ?? 0)
  },

  /** Dòng đơn đã nằm trên hoá đơn NCC (0188) — không bỏ được khỏi đơn. */
  async invoicedLineIds(lineIds: string[]): Promise<Set<string>> {
    if (lineIds.length === 0) return new Set()
    const { data, error } = await db()
      .from('accounting_supplier_invoice_lines')
      .select('po_line_id')
      .in('po_line_id', lineIds)
    if (error) throw new Error(error.message)
    return new Set(
      ((data ?? []) as { po_line_id: string | null }[])
        .map((r) => r.po_line_id)
        .filter((x): x is string => !!x),
    )
  },

  /** Mã / tên / ĐVT vật tư của dòng MỚI — cho ảnh chụp trong sổ. */
  async materialLabels(
    ids: string[],
  ): Promise<Map<string, { code: string; name: string; unit: string | null }>> {
    if (ids.length === 0) return new Map()
    const { data, error } = await db()
      .from('warehouse_materials')
      .select('id, code, name, unit')
      .in('id', ids)
    if (error) throw new Error(error.message)
    return new Map(
      (
        (data ?? []) as { id: string; code: string; name: string; unit: string | null }[]
      ).map((m) => [m.id, { code: m.code, name: m.name, unit: m.unit }]),
    )
  },

  /** Đơn đang chạy: dòng hàng + đầu đơn + sổ điều chỉnh, một giao dịch (0335 bọc 0227). */
  async apply(
    a: SuaChung & { inserts: Record<string, unknown>[]; deleteIds: string[] },
  ): Promise<number> {
    return (await suaDon({ ...a, veDu: false, prices: [] })).seq
  },

  /** Điều gì đang bám vào đơn khiến vài ô đầu đơn không đổi được (`chanDoi`). */
  async rangBuoc(poId: string, lineIds: string[]): Promise<RangBuocDon> {
    const [hd, tt, ph] = await Promise.all([
      this.invoicedLineIds(lineIds),
      db().from('accounting_supplier_payments').select('id').eq('po_id', poId).limit(1),
      lineIds.length
        ? db().from('warehouse_movements').select('po_line_id').in('po_line_id', lineIds)
        : { data: [], error: null },
    ])
    if (tt.error) throw new Error(tt.error.message)
    if (ph.error) throw new Error(ph.error.message)
    return {
      coHoaDon: hd.size > 0,
      coThanhToan: (tt.data ?? []).length > 0,
      dongCoHang: [
        ...new Set((ph.data ?? []).flatMap((x) => (x.po_line_id ? [x.po_line_id] : []))),
      ],
    }
  },

  /**
   * Dòng phiếu kho (nhập / trả NCC) gắn các dòng đơn — ảnh chụp "trước" khi
   * định giá lại, để sổ điều chỉnh nói được phiếu nào đổi giá từ bao nhiêu.
   */
  async receiptsOfLines(lineIds: string[]): Promise<
    {
      po_line_id: string
      doc_code: string | null
      direction: string
      qty: number
      unit_cost: number | null
    }[]
  > {
    // prettier-ignore
    if (lineIds.length === 0) return []
    const { data, error } = await db()
      .from('warehouse_movements')
      .select('po_line_id, direction, qty, unit_cost, doc:warehouse_docs(code)')
      .in('po_line_id', lineIds)
    if (error) throw new Error(error.message)
    type R = { po_line_id: string; direction: string; qty: unknown; unit_cost: unknown; doc: { code: string } | { code: string }[] | null } // prettier-ignore
    return ((data ?? []) as unknown as R[]).map((r) => ({
      po_line_id: r.po_line_id,
      doc_code: (Array.isArray(r.doc) ? r.doc[0]?.code : r.doc?.code) ?? null,
      direction: r.direction,
      qty: Number(r.qty ?? 0),
      unit_cost: r.unit_cost == null ? null : Number(r.unit_cost),
    }))
  },

  /**
   * ĐƠN ĐÃ VỀ ĐỦ (0280, 0335) — đổi giá + định giá lại phiếu kho của các dòng đó, đổi ô
   * chữ và đầu đơn, ghi sổ điều chỉnh, MỘT giao dịch. Trả lần thứ mấy và số dòng phiếu kho
   * đã định giá lại.
   */
  reprice: (a: SuaChung & { prices: { id: string; unit_price: number }[] }) =>
    suaDon({ ...a, veDu: true, inserts: [], deleteIds: [] }),

  /** Đóng dấu đã gửi NCC — chỉ lần chưa gửi; trả false nếu không có gì để đóng. */
  async markSent(
    poId: string,
    seq: number,
    userId: string,
    note: string | null,
  ): Promise<boolean> {
    const { data, error } = await db()
      .from('supply_po_adjustments')
      .update({ sent_at: new Date().toISOString(), sent_by: userId, sent_note: note })
      .eq('po_id', poId)
      .eq('seq', seq)
      .is('sent_at', null)
      .select('id')
    if (error) throw new Error(error.message)
    return (data ?? []).length > 0
  },
}
