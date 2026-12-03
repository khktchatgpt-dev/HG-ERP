import { db } from '@/server/db'
import type { Transfer } from './transfers.repo'

/**
 * Header PHIẾU GIAO TỔ (0289). Dòng phiếu nằm ở `production_transfers`
 * (transfersRepo) với `doc_id` — repo này chỉ thêm các thao tác theo phiếu.
 */

export type TransferDocStatus = 'da_giao' | 'da_nhan' | 'da_huy'

export type TransferDoc = {
  id: string
  doc_no: string
  production_order_id: string
  from_stage: string
  from_team_id: string | null
  to_stage: string
  to_team_id: string | null
  entry_date: string
  status: TransferDocStatus
  note: string | null
  cancel_reason: string | null
  /** Phiếu ĐẢO của phiếu nào (from/to đã hoán đổi). */
  reverses_doc_id: string | null
  created_by: string | null
  created_at: string
  received_by: string | null
  received_at: string | null
  /** Người giao / nhận hàng THẬT, gõ tự do (0310, áp 02/12/2026) — khác tài khoản bấm. */
  giver_name: string | null
  receiver_name: string | null
}

const COLS =
  'id, doc_no, production_order_id, from_stage, from_team_id, to_stage, to_team_id, entry_date, status, note, cancel_reason, reverses_doc_id, created_by, created_at, received_by, received_at, giver_name, receiver_name'

const LINE_COLS =
  'id, production_order_id, component_id, stage, team_department_id, direction, entry_date, qty, reason, note, created_by, created_at, doc_id, received_qty, diff_reason'

const numLine = (r: Transfer): Transfer => ({
  ...r,
  qty: Number(r.qty),
  received_qty: r.received_qty == null ? null : Number(r.received_qty),
})

export const transferDocsRepo = {
  async nextDocNo(): Promise<string> {
    const { data, error } = await db().rpc('next_doc_code', { p_kind: 'PGT' })
    if (error) throw new Error(error.message)
    return data as string
  },

  async findById(id: string): Promise<TransferDoc | null> {
    const { data } = await db()
      .from('production_transfer_docs')
      .select(COLS)
      .eq('id', id)
      .maybeSingle()
    return (data as TransferDoc | null) ?? null
  },

  /** Trang chi tiết mở theo SỐ PHIẾU trên URL (`/thongke/giao-nhan/PGT-2026-0006`). */
  async findByDocNo(docNo: string): Promise<TransferDoc | null> {
    const { data } = await db()
      .from('production_transfer_docs')
      .select(COLS)
      .eq('doc_no', docNo)
      .maybeSingle()
    return (data as TransferDoc | null) ?? null
  },

  async listByLsxBulk(ids: string[]): Promise<TransferDoc[]> {
    if (!ids.length) return []
    const { data } = await db()
      .from('production_transfer_docs')
      .select(COLS)
      .in('production_order_id', ids)
      .order('entry_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(5000)
    return (data ?? []) as TransferDoc[]
  },

  /**
   * DANH SÁCH phiếu (B3, 02/12/2026) — không theo lệnh đang chạy: mọi phiếu có
   * ngày trong kỳ, CỘNG mọi phiếu còn chờ nhận dù cũ đến đâu (kỳ hẹp không được
   * giấu việc còn treo). Gồm cả lệnh đã xong.
   */
  async listForRange(f: {
    tu: string
    den: string
    lsxId?: string | null
  }): Promise<TransferDoc[]> {
    let q = db()
      .from('production_transfer_docs')
      .select(COLS)
      .or(`and(entry_date.gte.${f.tu},entry_date.lte.${f.den}),status.eq.da_giao`)
    if (f.lsxId) q = q.eq('production_order_id', f.lsxId)
    const { data, error } = await q
      .order('entry_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(2000)
    if (error) throw new Error(error.message)
    return (data ?? []) as TransferDoc[]
  },

  /** Dòng của nhiều phiếu, kèm tên / cụm / đơn vị / mã SP của chi tiết — cho danh sách. */
  async listLinesBriefBulk(docIds: string[]): Promise<
    {
      doc_id: string
      qty: number
      received_qty: number | null
      cluster: string | null
      name: string
      unit: string
      product_code: string
    }[]
  > {
    if (!docIds.length) return []
    type Raw = {
      doc_id: string
      qty: number | string
      received_qty: number | string | null
      component: {
        name: string
        cluster: string | null
        unit: string | null
        kind: string
        line: { product_code: string } | { product_code: string }[] | null
      } | null
    }
    // Trần 1.000 dòng / lượt của PostgREST: một phiếu "giao hết tồn" đã 514 dòng —
    // đọc theo trang, lỗi trang nào thì ném (không trả nửa số).
    const out: Raw[] = []
    for (let i = 0; i < docIds.length; i += 200) {
      const ids = docIds.slice(i, i + 200)
      for (let p = 0; p < 200; p++) {
        const { data, error } = await db()
          .from('production_transfers')
          .select(
            'id, doc_id, qty, received_qty, component:production_components(name, cluster, unit, kind, line:production_order_lines(product_code))',
          )
          .in('doc_id', ids)
          .order('id')
          .range(p * 1000, p * 1000 + 999)
        if (error) throw new Error(error.message)
        const rows = (data ?? []) as unknown as Raw[]
        out.push(...rows)
        if (rows.length < 1000) break
      }
    }
    return out.map((r) => {
      const c = r.component
      const line = c ? (Array.isArray(c.line) ? c.line[0] : c.line) : null
      return {
        doc_id: r.doc_id,
        qty: Number(r.qty),
        received_qty: r.received_qty == null ? null : Number(r.received_qty),
        cluster: c?.cluster ?? null,
        name: c?.name ?? '(dòng đã xoá)',
        unit: c?.unit ?? (c?.kind === 'assembly' ? 'cụm' : 'cái'),
        product_code: line?.product_code ?? '',
      }
    })
  },

  async insert(
    row: Omit<
      TransferDoc,
      | 'id'
      | 'created_at'
      | 'status'
      | 'cancel_reason'
      | 'received_by'
      | 'received_at'
      | 'giver_name'
      | 'receiver_name'
    > &
      Partial<
        Pick<
          TransferDoc,
          'status' | 'received_by' | 'received_at' | 'giver_name' | 'receiver_name'
        >
      >,
  ): Promise<TransferDoc> {
    const { data, error } = await db()
      .from('production_transfer_docs')
      .insert(row)
      .select(COLS)
      .single()
    if (error) throw new Error(error.message)
    return data as TransferDoc
  },

  async patch(
    id: string,
    patch: Partial<
      Pick<
        TransferDoc,
        | 'status'
        | 'cancel_reason'
        | 'received_by'
        | 'received_at'
        | 'receiver_name'
        | 'note'
      >
    >,
  ): Promise<void> {
    const { error } = await db()
      .from('production_transfer_docs')
      .update(patch)
      .eq('id', id)
    if (error) throw new Error(error.message)
  },

  /** Dòng của một phiếu. */
  async listLines(docId: string): Promise<Transfer[]> {
    const { data } = await db()
      .from('production_transfers')
      .select(LINE_COLS)
      .eq('doc_id', docId)
      .order('created_at')
    return ((data ?? []) as Transfer[]).map(numLine)
  },

  async insertLines(rows: Omit<Transfer, 'id' | 'created_at'>[]): Promise<void> {
    if (!rows.length) return
    const { error } = await db().from('production_transfers').insert(rows)
    if (error) throw new Error(error.message)
  },

  /**
   * SỬA SỐ GIAO khi phiếu còn chờ nhận (03/12/2026): đổi `qty` + ghi vết vào
   * `reason` của dòng. Chỉ những dòng đổi được gửi lên — thường vài dòng.
   */
  async setQtyMany(rows: { id: string; qty: number; reason: string }[]): Promise<void> {
    for (const x of rows) {
      const { error } = await db()
        .from('production_transfers')
        .update({ qty: x.qty, reason: x.reason })
        .eq('id', x.id)
      if (error) throw new Error(error.message)
    }
  },

  /** Bỏ dòng khỏi phiếu chờ nhận (sửa số giao về 0). */
  async deleteLines(ids: string[]): Promise<void> {
    for (let i = 0; i < ids.length; i += 200) {
      const { error } = await db()
        .from('production_transfers')
        .delete()
        .in('id', ids.slice(i, i + 200))
      if (error) throw new Error(error.message)
    }
  },

  async setReceived(
    id: string,
    receivedQty: number,
    diffReason: string | null,
  ): Promise<void> {
    const { error } = await db()
      .from('production_transfers')
      .update({ received_qty: receivedQty, diff_reason: diffReason })
      .eq('id', id)
    if (error) throw new Error(error.message)
  },

  /**
   * Nhận cả phiếu một lượt: gom dòng cùng (số nhận, lý do) thành MỘT lệnh
   * update — phiếu 790 dòng mà update từng dòng là 790 lượt gọi, quá giờ hàm.
   */
  async setReceivedMany(
    rows: { id: string; received_qty: number; diff_reason: string | null }[],
  ): Promise<void> {
    const groups = new Map<string, { ids: string[]; q: number; r: string | null }>()
    for (const x of rows) {
      const k = `${x.received_qty}|${x.diff_reason ?? ''}`
      const g = groups.get(k) ?? { ids: [], q: x.received_qty, r: x.diff_reason }
      g.ids.push(x.id)
      groups.set(k, g)
    }
    for (const g of groups.values()) {
      for (let i = 0; i < g.ids.length; i += 200) {
        const { error } = await db()
          .from('production_transfers')
          .update({ received_qty: g.q, diff_reason: g.r })
          .in('id', g.ids.slice(i, i + 200))
        if (error) throw new Error(error.message)
      }
    }
  },
}
