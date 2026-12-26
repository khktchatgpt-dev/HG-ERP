import { db } from '@/server/db'

/**
 * GHI CHÚ / dấu "KHÔNG PHẢI ĐẶT" theo (lệnh × vật tư) — data access của bảng
 * `supply_lsx_material_notes` (0332). Chỉ chèn và xoá, không sửa.
 */

export type GhiLenhGoc = {
  id: string
  production_order_id: string
  vt_key: string
  kind: 'note' | 'skip'
  body: string
  material_name: string
  created_by: string | null
  created_at: string
}

const COLS =
  'id, production_order_id, vt_key, kind, body, material_name, created_by, created_at'

type Row = Record<string, unknown>
const goc = (r: Row): GhiLenhGoc => ({
  id: String(r.id),
  production_order_id: String(r.production_order_id),
  vt_key: String(r.vt_key),
  kind: r.kind === 'skip' ? 'skip' : 'note',
  body: String(r.body ?? ''),
  material_name: String(r.material_name ?? ''),
  created_by: r.created_by == null ? null : String(r.created_by),
  created_at: String(r.created_at),
})

/** Trần đọc một lượt — một lệnh vài trăm vật tư, mỗi vật tư vài ghi chú. */
const TRAN = 2000

export const vatTuLenhGhiRepo = {
  /**
   * Mọi ghi chú + dấu của một lệnh, mới trước. Đọc hỏng (bảng chưa có ở môi trường này)
   * trả rỗng: màn vẫn lên, chỉ thiếu ghi chú.
   */
  async theoLenh(lsxId: string): Promise<GhiLenhGoc[]> {
    try {
      const { data, error } = await db()
        .from('supply_lsx_material_notes')
        .select(COLS)
        .eq('production_order_id', lsxId)
        .order('created_at', { ascending: false })
        .order('id')
        .limit(TRAN)
      if (error) throw new Error(error.message)
      return (data ?? []).map((r) => goc(r as Row))
    } catch (e) {
      console.error('[vat-tu-lenh] không đọc được ghi chú theo lệnh:', e)
      return []
    }
  },

  async theoId(id: string): Promise<GhiLenhGoc | null> {
    const { data, error } = await db()
      .from('supply_lsx_material_notes')
      .select(COLS)
      .eq('id', id)
      .maybeSingle()
    if (error) throw new Error(error.message)
    return data ? goc(data as Row) : null
  },

  /** Chèn một dòng. `trung: true` = vật tư này của lệnh đã mang dấu "không phải đặt". */
  async them(input: {
    production_order_id: string
    vt_key: string
    kind: 'note' | 'skip'
    body: string
    material_name: string
    created_by: string
  }): Promise<{ id: string; trung: false } | { id: null; trung: true }> {
    const { data, error } = await db()
      .from('supply_lsx_material_notes')
      .insert(input)
      .select('id')
      .single()
    if (error) {
      if (error.code === '23505') return { id: null, trung: true }
      throw new Error(error.message)
    }
    return { id: String(data.id), trung: false }
  },

  /** Xoá đúng một dòng; trả số dòng đã xoá (0 = người khác vừa xoá trước). */
  async xoa(id: string): Promise<number> {
    const { data, error } = await db()
      .from('supply_lsx_material_notes')
      .delete()
      .eq('id', id)
      .select('id')
    if (error) throw new Error(error.message)
    return (data ?? []).length
  },
}
