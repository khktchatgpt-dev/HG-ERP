import { db } from '@/server/db'
import type { CommitKind, IssueKind } from '@/lib/po-tracking'

/**
 * SỔ HẸN GIAO + SỔ SỰ CỐ của đơn mua (0213). Hai sổ chỉ GHI THÊM — sự cố thì
 * cập nhật trạng thái đóng, không xoá.
 */
export type CommitLogRow = {
  id: string
  po_id: string
  shipment_id: string | null
  kind: CommitKind
  date_before: string | null
  date_after: string | null
  lines: { po_line_id: string; qty: number }[]
  reason: string | null
  created_by_name: string | null
  created_at: string
}

export type CommitLogInsert = {
  po_id: string
  shipment_id?: string | null
  kind: CommitKind
  date_before?: string | null
  date_after?: string | null
  lines?: { po_line_id: string; qty: number }[]
  reason?: string | null
  created_by: string
}

export type PoIssue = {
  id: string
  po_id: string
  po_line_id: string | null
  kind: IssueKind
  qty: number | null
  description: string
  status: 'mo' | 'da_xu_ly'
  resolution: string | null
  created_by_name: string | null
  created_at: string
  resolved_by_name: string | null
  resolved_at: string | null
}

type U = { name: string | null; email: string } | null
const who = (u: U) => (u ? u.name || u.email : null)

export const poTrackingRepo = {
  async logCommits(rows: CommitLogInsert[]): Promise<void> {
    if (rows.length === 0) return
    const { error } = await db()
      .from('supply_po_commit_log')
      .insert(rows.map((r) => ({ ...r, lines: r.lines ?? [] })))
    if (error) throw new Error(error.message)
  },

  async commitLog(poId: string): Promise<CommitLogRow[]> {
    const { data, error } = await db()
      .from('supply_po_commit_log')
      .select('*, creator:users!supply_po_commit_log_created_by_fkey(name, email)')
      .eq('po_id', poId)
      .order('created_at')
    if (error) throw new Error(error.message)
    return ((data ?? []) as unknown as (CommitLogRow & { creator: U })[]).map(
      ({ creator, ...r }) => ({
        ...r,
        lines: (r.lines ?? []).map((l) => ({
          po_line_id: l.po_line_id,
          qty: Number(l.qty),
        })),
        created_by_name: who(creator),
      }),
    )
  },

  async insertIssue(row: {
    po_id: string
    po_line_id: string | null
    kind: IssueKind
    qty: number | null
    description: string
    created_by: string
  }): Promise<string> {
    const { data, error } = await db()
      .from('supply_po_issues')
      .insert(row)
      .select('id')
      .single()
    if (error) throw new Error(error.message)
    return (data as { id: string }).id
  },

  async findIssue(
    id: string,
  ): Promise<{ id: string; po_id: string; status: string } | null> {
    const { data, error } = await db()
      .from('supply_po_issues')
      .select('id, po_id, status')
      .eq('id', id)
      .maybeSingle()
    if (error) throw new Error(error.message)
    return data as { id: string; po_id: string; status: string } | null
  },

  /** Đủ trường để Kho làm theo quyết định (trả NCC từ khu chờ — B2/B3). */
  async findIssueFull(id: string): Promise<{
    id: string
    po_id: string
    po_line_id: string | null
    status: string
    resolution: string | null
    description: string
  } | null> {
    const { data, error } = await db()
      .from('supply_po_issues')
      .select('id, po_id, po_line_id, status, resolution, description')
      .eq('id', id)
      .maybeSingle()
    if (error) throw new Error(error.message)
    return (data as Awaited<ReturnType<typeof poTrackingRepo.findIssueFull>>) ?? null
  },

  /** Sự cố của nhiều đơn một lượt — màn Hàng chờ. */
  /**
   * Câu mô tả của mọi sự cố CÒN MỞ (cột Lệch của Đã về, 06/12/2026) —
   * không lọc theo đơn bằng `.in` vì Đã về nạp tới 500 đơn (URL quá dài);
   * sự cố mở toàn hệ thống chỉ vài chục.
   */
  async openIssueDescriptions(): Promise<string[]> {
    const { data, error } = await db()
      .from('supply_po_issues')
      .select('description')
      .eq('status', 'mo')
      .limit(5000)
    if (error) throw new Error(error.message)
    return (data ?? []).map((r) => (r as { description: string }).description)
  },

  /**
   * Sự cố MÃ NGOÀI ĐƠN (B2, 06/12/2026) kèm mã đơn + NCC — lô ngoài đơn không có
   * dòng đơn nên Hàng chờ chỉ nối được lô ↔ đơn qua câu mô tả (mã phiếu đầu câu).
   */
  async ngoaiDonIssues(): Promise<
    {
      po_id: string
      description: string
      po_code: string | null
      supplier_name: string | null
    }[]
  > {
    const { data, error } = await db()
      .from('supply_po_issues')
      .select(
        'po_id, description, po:supply_purchase_orders(code, supplier:supply_suppliers(name))',
      )
      .like('description', '[%] Mã ngoài đơn %')
      .order('created_at', { ascending: false })
      .limit(3000)
    if (error) throw new Error(error.message)
    type P = { code: string; supplier: { name: string } | { name: string }[] | null }
    const one = <T>(v: T | T[] | null | undefined): T | null =>
      Array.isArray(v) ? (v[0] ?? null) : (v ?? null)
    return (
      (data ?? []) as unknown as {
        po_id: string
        description: string
        po: P | P[] | null
      }[]
    ).map((r) => {
      const po = one(r.po)
      return {
        po_id: r.po_id,
        description: r.description,
        po_code: po?.code ?? null,
        supplier_name: one(po?.supplier)?.name ?? null,
      }
    })
  },

  async issuesOfPos(poIds: string[]): Promise<PoIssue[]> {
    if (poIds.length === 0) return []
    const { data, error } = await db()
      .from('supply_po_issues')
      .select(
        '*, creator:users!supply_po_issues_created_by_fkey(name, email), resolver:users!supply_po_issues_resolved_by_fkey(name, email)',
      )
      .in('po_id', poIds)
      .order('created_at', { ascending: false })
      .limit(5000)
    if (error) throw new Error(error.message)
    return ((data ?? []) as unknown as (PoIssue & { creator: U; resolver: U })[]).map(
      ({ creator, resolver, ...r }) => ({
        ...r,
        qty: r.qty == null ? null : Number(r.qty),
        created_by_name: who(creator),
        resolved_by_name: who(resolver),
      }),
    )
  },

  /** Đóng sự cố — chỉ khi đang mở (điều kiện ở WHERE: hai người bấm cùng lúc không ghi đè nhau). */
  async resolveIssue(
    id: string,
    userId: string,
    resolution: string,
    poLineId?: string,
  ): Promise<boolean> {
    const { data, error } = await db()
      .from('supply_po_issues')
      .update({
        status: 'da_xu_ly',
        resolution,
        resolved_by: userId,
        resolved_at: new Date().toISOString(),
        ...(poLineId ? { po_line_id: poLineId } : {}),
      }) // prettier-ignore
      .eq('id', id)
      .eq('status', 'mo')
      .select('id')
    if (error) throw new Error(error.message)
    return (data ?? []).length > 0
  },

  /**
   * Phiếu nhập bị ĐẢO → sự cố Kho ghi kèm phiếu đó (câu mở đầu `[PNK-…]`) còn mở
   * thì đóng luôn: hàng đã ghi ngược ra khỏi kho, Cung ứng không còn gì để quyết
   * (kiểm thử E3, 06/12/2026 — trước đó chúng treo "chờ quyết" mãi). Sửa số lượng
   * = đảo rồi lập lại, phiếu mới tự ghi lại sự cố của nó.
   */
  async closeIssuesOfReversedDoc(
    docCode: string,
    revCode: string,
    userId: string,
  ): Promise<number> {
    const { data, error } = await db()
      .from('supply_po_issues')
      .update({
        status: 'da_xu_ly',
        resolution: `Phiếu ${docCode} đã đảo bởi ${revCode} — hàng không còn trong kho`,
        resolved_by: userId,
        resolved_at: new Date().toISOString(),
      })
      .eq('status', 'mo')
      .like('description', `[${docCode}]%`)
      .select('id')
    if (error) throw new Error(error.message)
    return (data ?? []).length
  },

  /**
   * DÒNG ĐÃ VỀ ĐỦ → ĐÓNG SỰ CỐ CHỜ GIAO BÙ (06/12/2026). NCC giao bù đủ (hàng ở
   * khu chờ không tính là đã về — lib/po-khu-cho) thì sự cố còn MỞ của dòng đó
   * hết việc chờ: thiếu → "NCC đã giao bù"; hỏng / sai → "NCC đổi hàng" để Kho
   * thấy việc trả lô lỗi về NCC (`viecKhoTheoQuyet` → xuat_tra). Không đụng sự
   * cố của chính phiếu vừa ghi (phần lỗi của lượt giao này còn chờ quyết).
   */
  async closeIssuesWhenLineFull(input: {
    poId: string
    lineIds: string[]
    docCode: string
    userId: string
  }): Promise<number> {
    if (input.lineIds.length === 0) return 0
    const { data, error } = await db()
      .from('supply_po_issues')
      .select('id, kind, description')
      .eq('po_id', input.poId)
      .eq('status', 'mo')
      .in('po_line_id', input.lineIds)
      .in('kind', ['thieu_so_luong', 'hong_loi', 'sai_quy_cach'])
    if (error) throw new Error(error.message)
    let n = 0
    for (const i of (data ?? []) as { id: string; kind: string; description: string }[]) {
      if (i.description.startsWith(`[${input.docCode}]`)) continue
      const resolution =
        i.kind === 'thieu_so_luong'
          ? `NCC đã giao bù — dòng đã về đủ ở ${input.docCode}`
          : `NCC đổi hàng — đã giao bù đủ ở ${input.docCode}, Kho trả lô lỗi về NCC`
      const { error: e } = await db()
        .from('supply_po_issues')
        .update({
          status: 'da_xu_ly',
          resolution,
          resolved_by: input.userId,
          resolved_at: new Date().toISOString(),
        })
        .eq('id', i.id)
        .eq('status', 'mo')
      if (e) throw new Error(e.message)
      n++
    }
    return n
  },

  async issues(poId: string): Promise<PoIssue[]> {
    const { data, error } = await db()
      .from('supply_po_issues')
      .select(
        '*, creator:users!supply_po_issues_created_by_fkey(name, email), resolver:users!supply_po_issues_resolved_by_fkey(name, email)',
      )
      .eq('po_id', poId)
      .order('created_at', { ascending: false })
    if (error) throw new Error(error.message)
    return ((data ?? []) as unknown as (PoIssue & { creator: U; resolver: U })[]).map(
      ({ creator, resolver, ...r }) => ({
        ...r,
        qty: r.qty == null ? null : Number(r.qty),
        created_by_name: who(creator),
        resolved_by_name: who(resolver),
      }),
    )
  },
}
