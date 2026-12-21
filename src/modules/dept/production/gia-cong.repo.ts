import { db } from '@/server/db'
import type { DongPhieuSo, KieuChuyen, LoaiPhieu } from '@/lib/gia-cong-so'

/** Phiếu gia công (0324) + điểm gia công (supply_suppliers.is_outsource). */

type One<T> = T | T[] | null
const first = <T>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)
const n = (v: unknown) => (v == null ? 0 : Number(v))
const tenDiem = (s: { name: string; short_name: string | null } | null) =>
  s ? s.short_name?.trim() || s.name : '?'

/** Bảng nhỏ nhưng đừng để trần 1.000 dòng của PostgREST cắt im lặng. */
const TRANG = 1000

export type KhoanSo = {
  id: string
  production_order_id: string
  lsx_code: string
  lsx_status: string
  product_code: string
  cluster_name: string | null
  stage_from: string
  stage_to: string
  supplier_id: string
  supplier_name: string
  qty: number | null
  due_date: string | null
  auto_created: boolean
}

export type PhieuDau = {
  id: string
  doc_no: string
  kind: LoaiPhieu
  move_kind: KieuChuyen | null
  supplier_id: string
  supplier_name: string
  to_supplier_id: string | null
  to_supplier_name: string | null
  entry_date: string
  partner_name: string | null
  paper_no: string | null
  note: string | null
  created_by: string | null
  created_by_name: string | null
  created_at: string
}

export type PhieuDong = {
  id: string
  plan_id: string
  to_plan_id: string | null
  production_order_id: string
  qty: number
  defect_qty: number
  /** Trả nguyên (B3, 0328) — chỉ phiếu nhận. */
  returned_qty: number
  return_reason: string | null
  signed_qty: number | null
  note: string | null
}

export type DiemDayDu = {
  id: string
  name: string
  short_name: string | null
  label: string
  contact_name: string | null
  contact_phone: string | null
  note: string | null
  is_active: boolean
}

const PLAN_SELECT =
  'id, production_order_id, product_code, cluster_name, stage_from, stage_to, supplier_id, qty, due_date, auto_created, lsx:production_orders(code, status), supplier:supply_suppliers(name, short_name)'

type PlanRaw = Omit<KhoanSo, 'lsx_code' | 'lsx_status' | 'supplier_name' | 'qty'> & {
  qty: number | string | null
  lsx: One<{ code: string; status: string }>
  supplier: One<{ name: string; short_name: string | null }>
}
const unwrapPlan = (r: PlanRaw): KhoanSo => ({
  id: r.id,
  production_order_id: r.production_order_id,
  lsx_code: first(r.lsx)?.code ?? '?',
  lsx_status: first(r.lsx)?.status ?? '',
  product_code: r.product_code,
  cluster_name: r.cluster_name,
  stage_from: r.stage_from,
  stage_to: r.stage_to,
  supplier_id: r.supplier_id,
  supplier_name: tenDiem(first(r.supplier)),
  qty: r.qty == null ? null : Number(r.qty),
  due_date: r.due_date,
  auto_created: r.auto_created,
})

const DOC_COLS =
  'id, doc_no, kind, move_kind, supplier_id, to_supplier_id, entry_date, partner_name, paper_no, note, created_by, created_at, sup:supply_suppliers!production_outsource_docs_supplier_id_fkey(name, short_name), to_sup:supply_suppliers!production_outsource_docs_to_supplier_id_fkey(name, short_name), creator:users!production_outsource_docs_created_by_fkey(name)'

type DocRaw = Omit<PhieuDau, 'supplier_name' | 'to_supplier_name' | 'created_by_name'> & {
  sup: One<{ name: string; short_name: string | null }>
  to_sup: One<{ name: string; short_name: string | null }>
  creator: One<{ name: string | null }>
}
const unwrapDoc = (r: DocRaw): PhieuDau => ({
  id: r.id,
  doc_no: r.doc_no,
  kind: r.kind,
  move_kind: r.move_kind,
  supplier_id: r.supplier_id,
  supplier_name: tenDiem(first(r.sup)),
  to_supplier_id: r.to_supplier_id,
  to_supplier_name: r.to_supplier_id ? tenDiem(first(r.to_sup)) : null,
  entry_date: r.entry_date,
  partner_name: r.partner_name,
  paper_no: r.paper_no,
  note: r.note,
  created_by: r.created_by,
  created_by_name: first(r.creator)?.name ?? null,
  created_at: r.created_at,
})

const LINE_COLS =
  'id, plan_id, to_plan_id, production_order_id, qty, defect_qty, returned_qty, return_reason, signed_qty, note'
const unwrapLine = (r: Record<string, unknown>): PhieuDong => ({
  id: r.id as string,
  plan_id: r.plan_id as string,
  to_plan_id: (r.to_plan_id as string | null) ?? null,
  production_order_id: r.production_order_id as string,
  qty: n(r.qty),
  defect_qty: n(r.defect_qty),
  returned_qty: n(r.returned_qty),
  return_reason: (r.return_reason as string | null) ?? null,
  signed_qty: r.signed_qty == null ? null : Number(r.signed_qty),
  note: (r.note as string | null) ?? null,
})

export const giaCongRepo = {
  async nextDocNo(): Promise<string> {
    const { data, error } = await db().rpc('next_doc_code', { p_kind: 'PGC' })
    if (error) throw new Error(error.message)
    return data as string
  },

  /** Mọi phương án MỞ (mọi lệnh) — nguồn của Sổ gia công. */
  async listOpenPlans(): Promise<KhoanSo[]> {
    const out: KhoanSo[] = []
    for (let from = 0; ; from += TRANG) {
      const { data, error } = await db()
        .from('production_outsource_plans')
        .select(PLAN_SELECT)
        .eq('status', 'open')
        .order('created_at')
        .range(from, from + TRANG - 1)
      if (error) throw error
      out.push(...((data ?? []) as unknown as PlanRaw[]).map(unwrapPlan))
      if (!data || data.length < TRANG) return out
    }
  },

  /** Mọi phương án của một lệnh (cả đã đóng) — đạt gia công vào sổ lệnh (B2 bước 3a). */
  /** Lệnh (trong `ids`) có ít nhất một phương án làm ngoài — để chỉ tải số cho lệnh đó. */
  async lsxCoPhuongAn(ids: string[]): Promise<string[]> {
    if (!ids.length) return []
    const { data, error } = await db()
      .from('production_outsource_plans')
      .select('production_order_id')
      .in('production_order_id', ids)
    if (error) throw error
    return [...new Set((data ?? []).map((r) => r.production_order_id as string))]
  },

  async plansOfLsx(lsxId: string): Promise<KhoanSo[]> {
    const { data, error } = await db()
      .from('production_outsource_plans')
      .select(PLAN_SELECT)
      .eq('production_order_id', lsxId)
    if (error) throw error
    return ((data ?? []) as unknown as PlanRaw[]).map(unwrapPlan)
  },

  async plansByIds(ids: string[]): Promise<(KhoanSo & { status: string })[]> {
    if (!ids.length) return []
    const { data, error } = await db()
      .from('production_outsource_plans')
      .select(`${PLAN_SELECT}, status`)
      .in('id', ids)
    if (error) throw error
    return ((data ?? []) as unknown as (PlanRaw & { status: string })[]).map((r) => ({
      ...unwrapPlan(r),
      status: r.status,
    }))
  },

  /** Phương án mở của một điểm cho (lệnh × mã × phạm vi × khoảng) — tìm trước khi tự tạo. */
  async findOpenPlan(k: {
    production_order_id: string
    product_code: string
    cluster_name: string | null
    stage_from: string
    stage_to: string
    supplier_id: string
  }): Promise<string | null> {
    let q = db()
      .from('production_outsource_plans')
      .select('id')
      .eq('status', 'open')
      .eq('production_order_id', k.production_order_id)
      .eq('product_code', k.product_code)
      .eq('stage_from', k.stage_from)
      .eq('stage_to', k.stage_to)
      .eq('supplier_id', k.supplier_id)
    q =
      k.cluster_name == null
        ? q.is('cluster_name', null)
        : q.eq('cluster_name', k.cluster_name)
    const { data, error } = await q.limit(1)
    if (error) throw error
    return data?.[0]?.id ?? null
  },

  /** Tự tạo phương án (Q2 / B2-6). Trả id. */
  async insertAutoPlan(row: {
    production_order_id: string
    product_code: string
    cluster_name: string | null
    stage_from: string
    stage_to: string
    supplier_id: string
    created_by: string
  }): Promise<string> {
    const { data, error } = await db()
      .from('production_outsource_plans')
      .insert({ ...row, auto_created: true, updated_by: row.created_by })
      .select('id')
      .single()
    if (error) throw error
    return data.id
  },

  /** Dòng phiếu chạm vào các phương án (đi hay đến), đủ để tính số (lib/gia-cong-so). */
  async linesForPlans(planIds: string[] | 'all'): Promise<DongPhieuSo[]> {
    if (planIds !== 'all' && !planIds.length) return []
    const out: DongPhieuSo[] = []
    for (let from = 0; ; from += TRANG) {
      let q = db()
        .from('production_outsource_lines')
        .select(
          'plan_id, to_plan_id, qty, defect_qty, returned_qty, return_reason, signed_qty, doc:production_outsource_docs!inner(doc_no, kind, move_kind, entry_date)',
        )
        .order('id')
        .range(from, from + TRANG - 1)
      if (planIds !== 'all') {
        const ds = planIds.join(',')
        q = q.or(`plan_id.in.(${ds}),to_plan_id.in.(${ds})`)
      }
      const { data, error } = await q
      if (error) throw error
      for (const r of data ?? []) {
        const d = first(
          r.doc as unknown as One<{
            doc_no: string
            kind: LoaiPhieu
            move_kind: KieuChuyen | null
            entry_date: string
          }>,
        )
        if (!d) continue
        out.push({
          kind: d.kind,
          move_kind: d.move_kind,
          entry_date: d.entry_date,
          plan_id: r.plan_id,
          to_plan_id: r.to_plan_id,
          qty: n(r.qty),
          defect_qty: n(r.defect_qty),
          returned_qty: n(r.returned_qty),
          signed_qty: r.signed_qty == null ? null : Number(r.signed_qty),
          doc_no: d.doc_no,
          return_reason: (r.return_reason as string | null) ?? null,
        })
      }
      if (!data || data.length < TRANG) return out
    }
  },

  async insertDoc(row: {
    doc_no: string
    kind: LoaiPhieu
    move_kind: KieuChuyen | null
    supplier_id: string
    to_supplier_id: string | null
    entry_date: string
    partner_name: string | null
    paper_no: string | null
    note: string | null
    created_by: string
  }): Promise<string> {
    const { data, error } = await db()
      .from('production_outsource_docs')
      .insert({ ...row, updated_by: row.created_by })
      .select('id')
      .single()
    if (error) throw error
    return data.id
  },

  async insertLines(rows: Omit<PhieuDong, 'id'>[], docId: string): Promise<void> {
    const { error } = await db()
      .from('production_outsource_lines')
      .insert(rows.map((r) => ({ ...r, doc_id: docId })))
    if (error) throw error
  },

  async deleteDoc(id: string): Promise<void> {
    const { error } = await db().from('production_outsource_docs').delete().eq('id', id)
    if (error) throw error
  },

  async findDoc(idOrNo: string): Promise<PhieuDau | null> {
    const col = /^[0-9a-f-]{36}$/i.test(idOrNo) ? 'id' : 'doc_no'
    const { data, error } = await db()
      .from('production_outsource_docs')
      .select(DOC_COLS)
      .eq(col, idOrNo)
      .maybeSingle()
    if (error) throw error
    return data ? unwrapDoc(data as unknown as DocRaw) : null
  },

  async linesOfDoc(docId: string): Promise<PhieuDong[]> {
    const { data, error } = await db()
      .from('production_outsource_lines')
      .select(LINE_COLS)
      .eq('doc_id', docId)
      .order('created_at')
    if (error) throw error
    return (data ?? []).map((r) => unwrapLine(r as Record<string, unknown>))
  },

  /** Phiếu gần nhất của các phương án (trang khoản / tab Phiếu ở Hồ sơ lệnh). */
  async docsForPlans(planIds: string[], limit = 200): Promise<PhieuDau[]> {
    if (!planIds.length) return []
    const ds = planIds.join(',')
    const { data, error } = await db()
      .from('production_outsource_lines')
      .select('doc_id')
      .or(`plan_id.in.(${ds}),to_plan_id.in.(${ds})`)
      .limit(5000)
    if (error) throw error
    const ids = [...new Set((data ?? []).map((r) => r.doc_id))]
    if (!ids.length) return []
    const { data: docs, error: e2 } = await db()
      .from('production_outsource_docs')
      .select(DOC_COLS)
      .in('id', ids.slice(0, 1000))
      .order('entry_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit)
    if (e2) throw e2
    return ((docs ?? []) as unknown as DocRaw[]).map(unwrapDoc)
  },

  async updateDoc(
    id: string,
    patch: {
      entry_date: string
      partner_name: string | null
      paper_no: string | null
      note: string | null
      updated_by: string
    },
  ): Promise<void> {
    const { error } = await db()
      .from('production_outsource_docs')
      .update(patch)
      .eq('id', id)
    if (error) throw error
  },

  async updateLine(
    id: string,
    patch: {
      qty: number
      defect_qty: number
      returned_qty: number
      return_reason: string | null
      signed_qty: number | null
      note: string | null
    },
  ): Promise<void> {
    const { error } = await db()
      .from('production_outsource_lines')
      .update(patch)
      .eq('id', id)
    if (error) throw error
  },

  async deleteLines(ids: string[]): Promise<void> {
    if (!ids.length) return
    const { error } = await db().from('production_outsource_lines').delete().in('id', ids)
    if (error) throw error
  },

  /** Nhật ký sửa — NUỐT LỖI: sửa vẫn thành, chỉ thiếu vết. */
  async insertLog(row: {
    doc_id: string
    changes: string[]
    reason: string | null
    actor_id: string
  }): Promise<void> {
    const { error } = await db().from('production_outsource_doc_log').insert(row)
    if (error) console.error('production_outsource_doc_log', error)
  },

  async listLog(
    docId: string,
  ): Promise<
    { at: string; who: string | null; changes: string[]; reason: string | null }[] | null
  > {
    const { data, error } = await db()
      .from('production_outsource_doc_log')
      .select('created_at, changes, reason, actor:users(name)')
      .eq('doc_id', docId)
      .order('created_at', { ascending: false })
    if (error) {
      console.error('listLog gia công', error)
      return null
    }
    return (data ?? []).map((r) => ({
      at: r.created_at,
      who: first(r.actor as unknown as One<{ name: string | null }>)?.name ?? null,
      changes: Array.isArray(r.changes) ? (r.changes as string[]) : [],
      reason: r.reason,
    }))
  },

  /** Phiếu ghi trong kỳ kèm dòng (tab "Phiếu đã ghi" của sổ gia công). */
  async listDocsSince(tu: string): Promise<(PhieuDau & { lines: PhieuDong[] })[]> {
    const { data, error } = await db()
      .from('production_outsource_docs')
      .select(`${DOC_COLS}, lines:production_outsource_lines(${LINE_COLS})`)
      .gte('entry_date', tu)
      .order('entry_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(1000)
    if (error) throw error
    return (
      (data ?? []) as unknown as (DocRaw & { lines: Record<string, unknown>[] })[]
    ).map((r) => ({ ...unwrapDoc(r), lines: (r.lines ?? []).map(unwrapLine) }))
  },

  // ─── Điểm (Màn 5) ────────────────────────────────────────────────────────────

  async listDiemAll(): Promise<DiemDayDu[]> {
    const { data, error } = await db()
      .from('supply_suppliers')
      .select('id, name, short_name, contact_name, contact_phone, note, is_active')
      .eq('is_outsource', true)
      .order('name')
    if (error) throw error
    return (data ?? []).map((s) => ({ ...s, label: tenDiem(s) }))
  },

  async findDiem(id: string): Promise<(DiemDayDu & { is_outsource: boolean }) | null> {
    const { data, error } = await db()
      .from('supply_suppliers')
      .select(
        'id, name, short_name, contact_name, contact_phone, note, is_active, is_outsource',
      )
      .eq('id', id)
      .maybeSingle()
    if (error) throw error
    return data ? { ...data, label: tenDiem(data) } : null
  },

  async updateDiem(
    id: string,
    patch: Partial<{
      name: string
      short_name: string
      contact_name: string | null
      contact_phone: string | null
      note: string | null
      is_active: boolean
      is_outsource: boolean
      status: string
      updated_by: string
    }>,
  ): Promise<void> {
    const { error } = await db().from('supply_suppliers').update(patch).eq('id', id)
    if (error) throw error
  },

  /** Phương án MỞ của các điểm (đếm + lệnh cho câu chặn ngừng dùng). */
  async openPlansOfSupplier(supplierId: string): Promise<KhoanSo[]> {
    const { data, error } = await db()
      .from('production_outsource_plans')
      .select(PLAN_SELECT)
      .eq('status', 'open')
      .eq('supplier_id', supplierId)
    if (error) throw error
    return ((data ?? []) as unknown as PlanRaw[]).map(unwrapPlan)
  },
}
