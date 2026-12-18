import { db } from '@/server/db'
import type { PhuongAn } from '@/lib/lam-ngoai'

/** production_outsource_plans (0322) + điểm gia công (supply_suppliers.is_outsource). */

const COLS =
  'id, production_order_id, product_code, cluster_name, stage_from, stage_to, supplier_id, qty, due_date, po_id, note, auto_created, status'

type One<T> = T | T[] | null
const first = <T>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

type Raw = Omit<PhuongAn, 'supplier_name' | 'po_code' | 'qty'> & {
  production_order_id: string
  status: string
  qty: number | string | null
  supplier: One<{ name: string; short_name: string | null }>
  po: One<{ code: string }>
}

export type DiemGiaCong = {
  id: string
  name: string
  short_name: string | null
  label: string
}
export type DonGiaCong = {
  id: string
  code: string
  status: string
  supplier_id: string | null
}

const tenDiem = (s: { name: string; short_name: string | null } | null) =>
  s ? s.short_name?.trim() || s.name : '?'

function unwrap(r: Raw): PhuongAn & { production_order_id: string } {
  return {
    id: r.id,
    production_order_id: r.production_order_id,
    product_code: r.product_code,
    cluster_name: r.cluster_name,
    stage_from: r.stage_from,
    stage_to: r.stage_to,
    supplier_id: r.supplier_id,
    supplier_name: tenDiem(first(r.supplier)),
    qty: r.qty == null ? null : Number(r.qty),
    due_date: r.due_date,
    po_id: r.po_id,
    po_code: first(r.po)?.code ?? null,
    note: r.note,
    auto_created: r.auto_created,
  }
}

const SELECT = `${COLS}, supplier:supply_suppliers(name, short_name), po:supply_purchase_orders(code)`

export const lamNgoaiRepo = {
  /** Phương án MỞ của các lệnh. */
  async listOpen(
    lsxIds: string[],
  ): Promise<(PhuongAn & { production_order_id: string })[]> {
    if (!lsxIds.length) return []
    const { data, error } = await db()
      .from('production_outsource_plans')
      .select(SELECT)
      .in('production_order_id', lsxIds)
      .eq('status', 'open')
      .order('created_at')
    if (error) throw error
    return ((data ?? []) as unknown as Raw[]).map(unwrap)
  },

  async findById(id: string) {
    const { data, error } = await db()
      .from('production_outsource_plans')
      .select(SELECT)
      .eq('id', id)
      .maybeSingle()
    if (error) throw error
    return data
      ? { ...unwrap(data as unknown as Raw), status: (data as Raw).status }
      : null
  },

  async insertMany(
    rows: {
      production_order_id: string
      product_code: string
      cluster_name: string | null
      stage_from: string
      stage_to: string
      supplier_id: string
      qty: number | null
      due_date: string | null
      po_id: string | null
      note: string | null
      created_by: string
      updated_by: string
    }[],
  ): Promise<number> {
    const { data, error } = await db()
      .from('production_outsource_plans')
      .insert(rows)
      .select('id')
    if (error) throw error
    return data?.length ?? 0
  },

  async update(
    id: string,
    patch: {
      stage_from: string
      stage_to: string
      supplier_id: string
      qty: number | null
      due_date: string | null
      po_id: string | null
      note: string | null
      updated_by: string
    },
  ): Promise<void> {
    const { error } = await db()
      .from('production_outsource_plans')
      .update(patch)
      .eq('id', id)
    if (error) throw error
  },

  async remove(id: string): Promise<void> {
    const { error } = await db().from('production_outsource_plans').delete().eq('id', id)
    if (error) throw error
  },

  /** Điểm gia công = NCC mang nhãn Gia công, còn hoạt động. */
  async listDiem(): Promise<DiemGiaCong[]> {
    const { data, error } = await db()
      .from('supply_suppliers')
      .select('id, name, short_name')
      .eq('is_outsource', true)
      .eq('is_active', true)
      .order('name')
    if (error) throw error
    return (data ?? []).map((s) => ({ ...s, label: tenDiem(s) }))
  },

  async findDiem(id: string): Promise<{ id: string; is_outsource: boolean } | null> {
    const { data } = await db()
      .from('supply_suppliers')
      .select('id, is_outsource')
      .eq('id', id)
      .maybeSingle()
    return data
  },

  /** Tìm điểm trùng tên (không phân biệt hoa thường) trước khi tạo mới. */
  async findDiemByName(name: string): Promise<{ id: string } | null> {
    const ten = name.replace(/[%_]/g, '')
    for (const col of ['short_name', 'name'] as const) {
      const { data } = await db()
        .from('supply_suppliers')
        .select('id')
        .ilike(col, ten)
        .limit(1)
      if (data?.[0]) return data[0]
    }
    return null
  },

  async markOutsource(id: string): Promise<void> {
    await db().from('supply_suppliers').update({ is_outsource: true }).eq('id', id)
  },

  async insertDiem(row: {
    name: string
    short_name: string
    contact_name: string | null
    contact_phone: string | null
    note: string | null
    created_by: string
  }): Promise<string> {
    const { data, error } = await db()
      .from('supply_suppliers')
      .insert({ ...row, is_outsource: true, updated_by: row.created_by })
      .select('id')
      .single()
    if (error) throw error
    return data.id
  },

  /** Phương án MỞ gắn một đơn gia công — dòng tham chiếu trên trang đơn (Màn 4). */
  async listByPo(poId: string) {
    const { data, error } = await db()
      .from('production_outsource_plans')
      .select(
        'production_order_id, product_code, cluster_name, lsx:production_orders(code)',
      )
      .eq('po_id', poId)
      .eq('status', 'open')
      .order('created_at')
    if (error) throw error
    return (data ?? []).map((r) => ({
      production_order_id: r.production_order_id,
      product_code: r.product_code,
      cluster_name: r.cluster_name,
      lsx_code: first(r.lsx as One<{ code: string }>)?.code ?? '?',
    }))
  },

  /** Đơn mẫu Gia công của lệnh (B1-7), trừ đơn đã huỷ. */
  async listDonCuaLenh(lsxId: string): Promise<DonGiaCong[]> {
    const { data, error } = await db()
      .from('supply_purchase_orders')
      .select('id, code, status, supplier_id')
      .eq('production_order_id', lsxId)
      .eq('template', 'outsourcing')
      .neq('status', 'cancelled')
      .order('code')
    if (error) throw error
    return data ?? []
  },
}
