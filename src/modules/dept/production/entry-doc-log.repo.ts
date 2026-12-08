import { db } from '@/server/db'
import type { TpChange, TpLog } from '@/lib/trang-phieu'

/**
 * NHẬT KÝ SỬA PHIẾU BÁO SẢN LƯỢNG (0312) — một dòng cho mỗi lượt "Lưu thay đổi" của
 * một phiếu: ai · lúc · lý do · danh sách `{nhan, truoc, sau}`. Chỉ chèn.
 *
 * Ghi và đọc NUỐT LỖI như 0308: bảng chưa áp migration thì việc sửa vẫn thành, chỉ
 * thiếu vết. `listByDoc` trả `null` (không phải mảng rỗng) khi đọc hỏng, để trang
 * phiếu nói "lịch sử sửa chưa bật" thay vì "chưa sửa lần nào" — hai câu khác nghĩa.
 *
 * Kiểu của bảng đã thêm TAY vào `database.types.ts` (cùng hình migration 0312) — "sync
 * types" sau khi áp migration sẽ sinh lại y như vậy.
 */
const BANG = 'production_entry_doc_log'

type Raw = {
  id: string
  changes: unknown
  reason: string | null
  created_at: string
  actor: { name: string | null } | { name: string | null }[] | null
}

const laDoi = (x: unknown): x is TpChange =>
  !!x &&
  typeof x === 'object' &&
  typeof (x as TpChange).nhan === 'string' &&
  typeof (x as TpChange).truoc === 'string' &&
  typeof (x as TpChange).sau === 'string'

export const entryDocLogRepo = {
  async insert(row: {
    doc_id: string
    changes: TpChange[]
    reason: string | null
    actor_id: string
  }): Promise<void> {
    if (!row.changes.length) return
    const { error } = await db()
      .from(BANG)
      .insert(row)
    if (error) console.warn('[entry-doc-log] không ghi được lịch sử sửa:', error.message)
  },

  /** Các lượt sửa của một phiếu, mới nhất trước. `null` = bảng chưa có / đọc hỏng. */
  async listByDoc(docId: string): Promise<TpLog[] | null> {
    const { data, error } = await db()
      .from(BANG)
      .select('id, changes, reason, created_at, actor:users(name)')
      .eq('doc_id', docId)
      .order('created_at', { ascending: false })
      .limit(500)
    if (error) return null
    return ((data ?? []) as unknown as Raw[]).map((r) => {
      const a = Array.isArray(r.actor) ? r.actor[0] : r.actor
      return {
        id: r.id,
        at: r.created_at,
        actor: a?.name ?? null,
        reason: r.reason,
        changes: Array.isArray(r.changes) ? r.changes.filter(laDoi) : [],
      }
    })
  },

  /**
   * Trong các phiếu này, phiếu nào ĐÃ có lượt sửa — dấu "sửa" + tab "Đã sửa" của màn
   * Phiếu đã ghi. Hỏi từng lô 100 id, các lô chạy song song (một tháng tới 322 phiếu —
   * một câu `in(...)` dài quá 12 KB trên URL). Nuốt lỗi: lô hỏng coi như chưa sửa.
   */
  async docIdsIn(docIds: string[]): Promise<Set<string>> {
    const lo: string[][] = []
    for (let i = 0; i < docIds.length; i += 100) lo.push(docIds.slice(i, i + 100))
    const kq = await Promise.all(
      lo.map(async (ids) => {
        const { data, error } = await db()
          .from(BANG)
          .select('doc_id')
          .in('doc_id', ids)
          .limit(5000)
        return error ? [] : ((data ?? []) as { doc_id: string }[])
      }),
    )
    return new Set(kq.flat().map((r) => r.doc_id))
  },
}
