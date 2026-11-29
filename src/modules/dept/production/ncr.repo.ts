import { db } from '@/server/db'
import type { Json } from '@/lib/database.types'
import type { NcrLine, NcrSeverity } from '@/lib/bien-ban-loi'

/** Biên bản xử lý sản phẩm lỗi (0307). */
export type Ncr = {
  id: string
  code: string
  doc_id: string | null
  doc_no: string
  production_order_id: string | null
  stage: string
  team_department_id: string | null
  entry_date: string
  detector: string | null
  description: string | null
  severity: NcrSeverity | null
  lines: NcrLine[]
  created_by: string | null
  created_at: string
  cancelled_at: string | null
  cancelled_by: string | null
  cancel_reason: string | null
}

const COLS =
  'id, code, doc_id, doc_no, production_order_id, stage, team_department_id, entry_date, detector, description, severity, lines, created_by, created_at, cancelled_at, cancelled_by, cancel_reason'

const toNcr = (r: Record<string, unknown>): Ncr =>
  ({ ...r, lines: Array.isArray(r.lines) ? r.lines : [] }) as Ncr

export const ncrRepo = {
  /** Mã kế tiếp NCR-YYYY-NNNN (next_doc_code, 0164 — đếm nguyên tử, reset năm). */
  async nextCode(): Promise<string> {
    const { data, error } = await db().rpc('next_doc_code', { p_kind: 'NCR' })
    if (error || !data) throw new Error(error?.message ?? 'next_doc_code failed')
    return data as string
  },

  async insert(
    row: Omit<
      Ncr,
      'id' | 'created_at' | 'cancelled_at' | 'cancelled_by' | 'cancel_reason'
    >,
  ): Promise<Ncr> {
    const { data, error } = await db()
      .from('production_ncr')
      .insert({ ...row, lines: row.lines as unknown as Json })
      .select(COLS)
      .single()
    if (error || !data) {
      // Unique partial index: phiếu đã có biên bản còn hiệu lực (bấm trùng hai máy).
      if (error?.code === '23505') throw new Error('NCR_DOC_TAKEN')
      throw new Error(error?.message ?? 'Insert NCR failed')
    }
    return toNcr(data as Record<string, unknown>)
  },

  async findById(id: string): Promise<Ncr | null> {
    const { data } = await db()
      .from('production_ncr')
      .select(COLS)
      .eq('id', id)
      .maybeSingle()
    return data ? toNcr(data as Record<string, unknown>) : null
  },

  async findActiveByDoc(docId: string): Promise<Ncr | null> {
    const { data } = await db()
      .from('production_ncr')
      .select(COLS)
      .eq('doc_id', docId)
      .is('cancelled_at', null)
      .maybeSingle()
    return data ? toNcr(data as Record<string, unknown>) : null
  },

  /** Mọi biên bản (cả đã huỷ) của các phiếu — Sổ theo ngày bày cái mới nhất mỗi phiếu. */
  async listByDocs(docIds: string[]): Promise<Ncr[]> {
    if (docIds.length === 0) return []
    const { data, error } = await db()
      .from('production_ncr')
      .select(COLS)
      .in('doc_id', docIds)
      .order('created_at', { ascending: false })
    // Sổ theo ngày KHÔNG được sập vì biên bản (chưa áp 0307, bảng lỗi…) — bày sổ
    // không kèm biên bản, ghi log để biết.
    if (error) {
      console.error('[ncr] listByDocs:', error.message)
      return []
    }
    return (data ?? []).map((r) => toNcr(r as Record<string, unknown>))
  },

  /** Biên bản theo NGÀY PHÁT HIỆN (ngày phiếu sổ) trong kỳ — tab Biên bản lỗi của Báo cáo. */
  async listRange(from: string, to: string): Promise<Ncr[]> {
    const { data, error } = await db()
      .from('production_ncr')
      .select(COLS)
      .gte('entry_date', from)
      .lte('entry_date', to)
      .order('entry_date', { ascending: false })
      .order('code', { ascending: false })
      .limit(2000)
    if (error) {
      console.error('[ncr] listRange:', error.message)
      return []
    }
    return (data ?? []).map((r) => toNcr(r as Record<string, unknown>))
  },

  /** Huỷ có điều kiện "chưa huỷ" — bấm trùng trả false, không ghi đè lý do cũ. */
  async cancel(id: string, by: string, reason: string): Promise<boolean> {
    const { data, error } = await db()
      .from('production_ncr')
      .update({
        cancelled_at: new Date().toISOString(),
        cancelled_by: by,
        cancel_reason: reason,
      })
      .eq('id', id)
      .is('cancelled_at', null)
      .select('id')
    if (error) throw new Error(error.message)
    return (data ?? []).length > 0
  },
}
