import { db } from '@/server/db'

/**
 * NHẬT KÝ SỬA SỔ (0308) — một dòng cho mỗi dòng sổ bị sửa số trong một lượt
 * "Lưu thay đổi": trước → sau + lý do + ai. Chỉ chèn. Ghi và đọc đều NUỐT LỖI:
 * bảng chưa áp migration thì việc sửa vẫn thành, chỉ thiếu vết (warn để biết).
 */
export type EntryEditLogRow = {
  entry_id: string
  production_order_id: string
  stage: string
  entry_date: string
  qty_before: number
  qty_after: number
  defect_before: number
  defect_after: number
  reason: string | null
  actor_id: string
}

export type EntryEditNote = {
  entry_id: string
  qty_before: number
  qty_after: number
  defect_before: number
  defect_after: number
  reason: string | null
  actor_name: string | null
  created_at: string
}

type Raw = Omit<EntryEditNote, 'actor_name'> & {
  actor: { name: string | null } | { name: string | null }[] | null
}

export const entryEditLogRepo = {
  async insert(rows: EntryEditLogRow[]): Promise<void> {
    if (!rows.length) return
    const { error } = await db().from('production_entry_edit_log').insert(rows)
    if (error) console.warn('[entry-edit-log] không ghi được nhật ký sửa:', error.message)
  },

  /**
   * Id các DÒNG SỔ đã bị sửa số trong khoảng ngày sổ — dấu "sửa" + tab "Đã sửa"
   * của màn Phiếu đã ghi. Nuốt lỗi như các hàm đọc khác của nhật ký.
   */
  async entryIdsInRange(from: string, to: string): Promise<Set<string>> {
    const out = new Set<string>()
    for (let tu = 0; tu < 20000; tu += 1000) {
      const { data, error } = await db()
        .from('production_entry_edit_log')
        .select('entry_id')
        .gte('entry_date', from)
        .lte('entry_date', to)
        .not('entry_id', 'is', null)
        .order('id')
        .range(tu, tu + 999)
      if (error) return out
      for (const r of (data ?? []) as { entry_id: string }[]) out.add(r.entry_id)
      if ((data ?? []).length < 1000) break
    }
    return out
  },

  /** Các lần sửa của một lệnh trong khoảng ngày sổ, mới nhất trước. */
  async listByLsx(lsxId: string, from: string, to: string): Promise<EntryEditNote[]> {
    const { data, error } = await db()
      .from('production_entry_edit_log')
      .select(
        'entry_id, qty_before, qty_after, defect_before, defect_after, reason, created_at, actor:users(name)',
      )
      .eq('production_order_id', lsxId)
      .gte('entry_date', from)
      .lte('entry_date', to)
      .not('entry_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(2000)
    if (error) return []
    return ((data ?? []) as unknown as Raw[]).map((r) => {
      const a = Array.isArray(r.actor) ? r.actor[0] : r.actor
      return {
        entry_id: r.entry_id,
        qty_before: Number(r.qty_before),
        qty_after: Number(r.qty_after),
        defect_before: Number(r.defect_before),
        defect_after: Number(r.defect_after),
        reason: r.reason,
        actor_name: a?.name ?? null,
        created_at: r.created_at,
      }
    })
  },
}
