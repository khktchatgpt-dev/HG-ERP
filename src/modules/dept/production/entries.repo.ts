import { db } from '@/server/db'
import { theoLo } from '@/server/theo-lo'

/** Đọc HẾT một truy vấn theo trang 1.000 dòng (PostgREST cắt ở max-rows, `.limit()` lớn hơn không vượt được). */
async function docHet<T>(
  q: () => {
    range(
      a: number,
      b: number,
    ): PromiseLike<{ data: unknown; error: { message: string } | null }>
  },
): Promise<T[]> {
  const out: T[] = []
  for (let tu = 0; ; tu += 1000) {
    const { data, error } = await q().range(tu, tu + 999)
    if (error) throw new Error(error.message)
    const rows = (data ?? []) as T[]
    out.push(...rows)
    if (rows.length < 1000) break
  }
  return out
}

/**
 * production_entries (0084) — sổ số liệu của thống kê xưởng:
 * 1 bản ghi = 1 lần báo sản lượng cho 1 chi tiết ở 1 công đoạn trong 1 ngày.
 * Đây là NGUỒN SỐ duy nhất — trạng thái nằm ở production_jobs.
 *
 * Từ 13/11/2026 (Sổ đã ghi, Q3–Q4) sổ SỬA ĐƯỢC tại chỗ — Đạt · Lỗi · Người làm
 * · Lý do/Ghi chú — tới khi chốt sổ ngày của tổ (`update`, service gác). Ghi
 * nhầm chi tiết / lệnh / công đoạn / ngày vẫn là xoá rồi nhập lại.
 */

export type ProductionEntry = {
  id: string
  production_order_id: string
  component_id: string
  stage: string
  team_department_id: string | null
  /** Phiếu báo sản lượng chứa dòng này (0172) — null = bản ghi lẻ trước PBS. */
  doc_id: string | null
  entry_date: string
  qty: number
  kg: number | null
  defect_qty: number
  /** Hỏng nhưng cứu được (0206) — không trừ tổng cần, sửa xong ghi lại vào qty. */
  rework_qty: number
  /** Mã lý do (production_defect_codes.code) — dùng chung cho phế và sửa lại. */
  defect_code: string | null
  defect_reason: string | null
  machine_note: string | null
  /** Ô riêng theo công đoạn (0207): {field_key: value}. */
  stage_meta: Record<string, string | number> | null
  /** "Người làm" trực tiếp (0090) — text tự do như sổ giấy. */
  worker_name: string | null
  /** 'tran' (hàng trần) | 'dang_may' (hàng đang mây) — 0090. */
  finish_state: string | null
  note: string | null
  created_by: string | null
  created_at: string
}

export type ProductionEntryJoined = ProductionEntry & {
  team_name: string | null
  created_by_name: string | null
  component_name: string | null
  component_cluster: string | null
  component_kind: 'part' | 'assembly' | null
  component_line_id: string | null
  lsx_code: string | null
}

/** Dòng sổ cho Sổ đã ghi — thêm số/SP, ĐM kg và trạng thái lệnh. */
export type ReviewEntry = ProductionEntryJoined & {
  component_qty_per_unit: number | null
  component_dm_kg: number | null
  /** Thứ tự trong Bảng chi tiết — Sổ đã ghi xếp dòng theo đây (cùng giờ ghi thì DB trả lộn xộn). */
  component_sort: number | null
  lsx_status: string | null
}

/** Dòng sổ gọn cho màn Phiếu đã ghi — xem `listPhieuLines`. */
export type PhieuLine = {
  id: string
  doc_id: string | null
  qty: number
  kg: number | null
  defect_qty: number
  rework_qty: number
  created_at: string
  component_name: string | null
  component_cluster: string | null
  component_sort: number | null
  product_code: string | null
}

/** Cỡ trang khi đọc nhiều dòng — bằng max-rows mặc định của PostgREST. */
const TRANG = 1000

const COLS =
  'id, production_order_id, component_id, stage, team_department_id, doc_id, entry_date, qty, kg, defect_qty, rework_qty, defect_code, defect_reason, machine_note, stage_meta, worker_name, finish_state, note, created_by, created_at'
const SELECT_JOINED = `${COLS}, team:departments(name), actor:users(name), component:production_components(name, kind, cluster, production_order_line_id), lsx:production_orders(code)`

type One<T> = T | T[] | null
type Raw = ProductionEntry & {
  team: One<{ name: string }>
  actor: One<{ name: string | null }>
  component: One<{
    name: string
    kind: 'part' | 'assembly' | null
    cluster: string | null
    production_order_line_id: string | null
  }>
  lsx: One<{ code: string }>
}

const first = <T>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

function unwrap(rows: Raw[] | null): ProductionEntryJoined[] {
  return (rows ?? []).map((r) => {
    const comp = first(r.component)
    return {
      ...r,
      team: undefined,
      actor: undefined,
      component: undefined,
      lsx: undefined,
      qty: Number(r.qty),
      kg: r.kg == null ? null : Number(r.kg),
      defect_qty: Number(r.defect_qty),
      rework_qty: Number(r.rework_qty ?? 0),
      team_name: first(r.team)?.name ?? null,
      created_by_name: first(r.actor)?.name ?? null,
      component_name: comp?.name ?? null,
      component_kind: comp?.kind ?? null,
      component_cluster: comp?.cluster ?? null,
      component_line_id: comp?.production_order_line_id ?? null,
      lsx_code: first(r.lsx)?.code ?? null,
    } as unknown as ProductionEntryJoined
  })
}

export const entriesRepo = {
  async findById(id: string): Promise<ProductionEntry | null> {
    const { data } = await db()
      .from('production_entries')
      .select(COLS)
      .eq('id', id)
      .maybeSingle()
    return (data as ProductionEntry | null) ?? null
  },

  /**
   * Sổ của một lệnh KÈM trạng thái phiếu (0176) — để tách "đã xác nhận" (số
   * chính thức) khỏi "chờ duyệt" (tạm tính) theo luật Bước 3. Dòng lẻ không có
   * phiếu (`doc_id` null, bản ghi trước 0172) coi như đã xác nhận: chúng có từ
   * thời chưa có luồng duyệt, loại bỏ là mất số liệu lịch sử.
   */
  async listByLsxWithStatus(
    productionOrderId: string,
  ): Promise<(ProductionEntry & { doc_status: string })[]> {
    type Row = ProductionEntry & {
      doc: { status: string } | { status: string }[] | null
    }
    // PostgREST cắt ở 1000 dòng mỗi lần (`.limit(20000)` không vượt được) — đọc hết bằng range.
    const data = await theoLo<Row>([productionOrderId], (lo) =>
      db()
        .from('production_entries')
        .select(`${COLS}, doc:production_entry_docs(status)`)
        .in('production_order_id', lo)
        .order('created_at', { ascending: true })
        .order('id'),
    )
    return (data as unknown as Row[]).map((r) => {
      const doc = Array.isArray(r.doc) ? r.doc[0] : r.doc
      return {
        ...r,
        doc: undefined,
        qty: Number(r.qty),
        kg: r.kg == null ? null : Number(r.kg),
        defect_qty: Number(r.defect_qty),
        rework_qty: Number(r.rework_qty ?? 0),
        doc_status: doc?.status ?? 'da_xac_nhan',
      } as unknown as ProductionEntry & { doc_status: string }
    })
  },

  /**
   * Như trên nhưng cho NHIỀU lệnh — màn ghi sản lượng mở theo TỔ chứ không
   * theo lệnh (21/09), nên một lượt tải phải trải qua mọi lệnh đang chạy.
   * Gọi vòng lặp từng lệnh ở đó là 8 truy vấn cho 8 lệnh.
   */
  async listByLsxWithStatusBulk(
    ids: string[],
  ): Promise<(ProductionEntry & { doc_status: string })[]> {
    if (!ids.length) return []
    type Row = ProductionEntry & {
      doc: { status: string } | { status: string }[] | null
    }
    const data = await theoLo<Row>(ids, (lo) =>
      db()
        .from('production_entries')
        .select(`${COLS}, doc:production_entry_docs(status)`)
        .in('production_order_id', lo)
        .order('created_at', { ascending: true })
        .order('id'),
    )
    return (data as unknown as Row[]).map((r) => {
      const doc = Array.isArray(r.doc) ? r.doc[0] : r.doc
      return {
        ...r,
        doc: undefined,
        qty: Number(r.qty),
        kg: r.kg == null ? null : Number(r.kg),
        defect_qty: Number(r.defect_qty),
        rework_qty: Number(r.rework_qty ?? 0),
        doc_status: doc?.status ?? 'da_xac_nhan',
      } as unknown as ProductionEntry & { doc_status: string }
    })
  },

  async listByLsx(productionOrderId: string): Promise<ProductionEntry[]> {
    const data = await theoLo<ProductionEntry>([productionOrderId], (lo) =>
      db()
        .from('production_entries')
        .select(COLS)
        .in('production_order_id', lo)
        .order('created_at', { ascending: true })
        .order('id'),
    )
    return data.map((r) => ({
      ...r,
      qty: Number(r.qty),
      kg: r.kg == null ? null : Number(r.kg),
      defect_qty: Number(r.defect_qty),
      rework_qty: Number(r.rework_qty ?? 0),
    }))
  },

  /** Sổ của NHIỀU lệnh — bảng tổng/báo cáo, tránh N query. */
  async listByLsxBulk(ids: string[]): Promise<ProductionEntry[]> {
    if (!ids.length) return []
    const data = await theoLo<ProductionEntry>(ids, (lo) =>
      db()
        .from('production_entries')
        .select(COLS)
        .in('production_order_id', lo)
        .order('created_at', { ascending: true })
        .order('id'),
    )
    return data.map((r) => ({
      ...r,
      qty: Number(r.qty),
      kg: r.kg == null ? null : Number(r.kg),
      defect_qty: Number(r.defect_qty),
      rework_qty: Number(r.rework_qty ?? 0),
    }))
  },

  /** Sổ trong khoảng ngày [from, to] — báo cáo tuần/chất lượng khu GĐ. */
  async listRange(fromDate: string, toDate: string): Promise<ProductionEntry[]> {
    const data = await docHet<ProductionEntry>(() =>
      db()
        .from('production_entries')
        .select(COLS)
        .gte('entry_date', fromDate)
        .lte('entry_date', toDate)
        .order('entry_date')
        .order('id'),
    )
    return data.map((r) => ({
      ...r,
      qty: Number(r.qty),
      kg: r.kg == null ? null : Number(r.kg),
      defect_qty: Number(r.defect_qty),
      rework_qty: Number(r.rework_qty ?? 0),
    }))
  },

  /** Sổ GẦN ĐÂY của 1 TỔ (từ ngày `since`) — màn tổ trưởng xem quá trình tổ mình. */
  async listRecentByTeam(
    teamDepartmentId: string,
    sinceDate: string,
  ): Promise<ProductionEntryJoined[]> {
    const { data } = await db()
      .from('production_entries')
      .select(SELECT_JOINED)
      .eq('team_department_id', teamDepartmentId)
      .gte('entry_date', sinceDate)
      .order('entry_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(200)
    return unwrap(data as unknown as Raw[] | null)
  },

  /** Sổ toàn xưởng 1 ngày (kèm tên tổ/người/chi tiết/lệnh). */
  async listByDate(date: string): Promise<ProductionEntryJoined[]> {
    const { data } = await db()
      .from('production_entries')
      .select(SELECT_JOINED)
      .eq('entry_date', date)
      .order('created_at', { ascending: false })
      .limit(2000)
    return unwrap(data as unknown as Raw[] | null)
  },

  async insertMany(rows: Omit<ProductionEntry, 'id' | 'created_at'>[]): Promise<void> {
    if (!rows.length) return
    const { error } = await db().from('production_entries').insert(rows)
    if (error) throw new Error(error.message)
  },

  async delete(id: string): Promise<void> {
    const { error } = await db().from('production_entries').delete().eq('id', id)
    if (error) throw new Error(error.message)
  },

  /** Sửa số trên MỘT dòng sổ (Sổ đã ghi) — service gác chốt sổ / lệnh đóng / người ghi. */
  async update(
    id: string,
    fields: Partial<
      Pick<
        ProductionEntry,
        | 'qty'
        | 'kg'
        | 'defect_qty'
        | 'rework_qty'
        | 'defect_code'
        | 'defect_reason'
        | 'worker_name'
        | 'note'
      >
    >,
  ): Promise<void> {
    const { error } = await db().from('production_entries').update(fields).eq('id', id)
    if (error) throw new Error(error.message)
  },

  /**
   * Đổi NGÀY GHI SỔ / TỔ cho mọi dòng của một phiếu — dòng mang bản chép hai cột này
   * của đầu phiếu (sổ tổng, năng suất đọc thẳng dòng), nên sửa đầu phiếu phải sửa cả đây.
   */
  async patchByDoc(
    docId: string,
    fields: Partial<Pick<ProductionEntry, 'entry_date' | 'team_department_id'>>,
  ): Promise<void> {
    if (!Object.keys(fields).length) return
    const { error } = await db()
      .from('production_entries')
      .update(fields)
      .eq('doc_id', docId)
    if (error) throw new Error(error.message)
  },

  /**
   * Nhiều dòng theo id, kèm ĐM kg + tên chi tiết — lượt Lưu thay đổi (trang phiếu,
   * ngăn sửa nhanh của Sổ công đoạn). Tên để nhật ký sửa nói được "dòng nào".
   */
  async listByIdsWithDm(
    ids: string[],
  ): Promise<(ProductionEntry & { dm_kg: number | null; component_name: string | null })[]> {
    if (!ids.length) return []
    const { data } = await db()
      .from('production_entries')
      .select(`${COLS}, component:production_components(dm_kg, name)`)
      .in('id', ids)
      .limit(2000)
    type Row = ProductionEntry & {
      component: One<{ dm_kg: number | string | null; name: string | null }>
    }
    return ((data ?? []) as unknown as Row[]).map((r) => {
      const c = first(r.component)
      return {
        ...r,
        component: undefined,
        qty: Number(r.qty),
        kg: r.kg == null ? null : Number(r.kg),
        defect_qty: Number(r.defect_qty),
        rework_qty: Number(r.rework_qty ?? 0),
        dm_kg: c?.dm_kg == null ? null : Number(c.dm_kg),
        component_name: c?.name ?? null,
      } as unknown as ProductionEntry & {
        dm_kg: number | null
        component_name: string | null
      }
    })
  },

  /**
   * SỔ ĐÃ GHI: dòng sổ trong khoảng ngày, lọc theo tổ hoặc một phiếu, kèm tên
   * chi tiết / số mỗi SP / lệnh. Số phải làm · luỹ kế · khả dụng KHÔNG tính ở
   * đây — service lấy từ Hồ sơ lệnh để một ô ra một số.
   */
  async listForReview(f: {
    from: string
    to: string
    teamId?: string | null
    docId?: string | null
    /** Một công đoạn (Sổ công đoạn, 14/11/2026). */
    stage?: string | null
  }): Promise<ReviewEntry[]> {
    const trang = (from: number) => {
      let q = db()
        .from('production_entries')
        .select(
          `${COLS}, team:departments(name), actor:users(name), component:production_components(name, kind, cluster, production_order_line_id, qty_per_unit, dm_kg, sort_order), lsx:production_orders(code, status)`,
        )
        .gte('entry_date', f.from)
        .lte('entry_date', f.to)
      if (f.teamId) q = q.eq('team_department_id', f.teamId)
      if (f.docId) q = q.eq('doc_id', f.docId)
      if (f.stage) q = q.eq('stage', f.stage)
      return q
        .order('entry_date', { ascending: false })
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, from + TRANG - 1)
    }
    // Đọc từng trang 1.000 dòng: PostgREST cắt ở max-rows, `.limit(5000)` cũ vẫn chỉ
    // ra 1.000 — một tháng của Sổ công đoạn vượt được mức đó (sổ wicker: ~800/tháng).
    const data: unknown[] = []
    for (let i = 0; i < 20; i++) {
      const { data: page } = await trang(i * TRANG)
      data.push(...(page ?? []))
      if (!page || page.length < TRANG) break
    }
    type Extra = {
      component: One<{
        qty_per_unit: number | string | null
        dm_kg: number | string | null
        sort_order: number | null
      }>
      lsx: One<{ status: string }>
    }
    const raw = (data ?? []) as unknown as (Raw & Extra)[]
    const base = unwrap(raw)
    const num = (v: number | string | null | undefined) => (v == null ? null : Number(v))
    return base.map((b, i) => {
      const c = first(raw[i].component)
      return {
        ...b,
        component_qty_per_unit: num(c?.qty_per_unit),
        component_dm_kg: num(c?.dm_kg),
        component_sort: c?.sort_order ?? null,
        lsx_status: first(raw[i].lsx)?.status ?? null,
      }
    })
  },

  /**
   * Dòng sổ GỌN của một khoảng ngày cho màn Phiếu đã ghi (08/12/2026): chỉ số +
   * tên chi tiết / cụm + mã hàng của dòng lệnh. Không kéo tổ, người, lệnh (đã có ở
   * phiếu) nên một tháng 1.352 dòng vẫn nhẹ. Đọc từng trang, lỗi thì ném.
   */
  async listPhieuLines(fromDate: string, toDate: string): Promise<PhieuLine[]> {
    type R = {
      id: string
      doc_id: string | null
      qty: number | string
      kg: number | string | null
      defect_qty: number | string
      rework_qty: number | string | null
      created_at: string
      component: One<{
        name: string
        cluster: string | null
        sort_order: number | null
        line: One<{ product_code: string }>
      }>
    }
    const data = await docHet<R>(() =>
      db()
        .from('production_entries')
        .select(
          'id, doc_id, qty, kg, defect_qty, rework_qty, created_at, component:production_components(name, cluster, sort_order, line:production_order_lines(product_code))',
        )
        .gte('entry_date', fromDate)
        .lte('entry_date', toDate)
        .order('entry_date')
        .order('id'),
    )
    return data.map((r) => {
      const c = first(r.component)
      return {
        id: r.id,
        doc_id: r.doc_id,
        qty: Number(r.qty),
        kg: r.kg == null ? null : Number(r.kg),
        defect_qty: Number(r.defect_qty),
        rework_qty: Number(r.rework_qty ?? 0),
        created_at: r.created_at,
        component_name: c?.name ?? null,
        component_cluster: c?.cluster ?? null,
        component_sort: c?.sort_order ?? null,
        product_code: first(c?.line ?? null)?.product_code ?? null,
      }
    })
  },

  /** Dòng của MỘT phiếu (0172) — trang in PBS. */
  async listByDoc(docId: string): Promise<ProductionEntryJoined[]> {
    const { data } = await db()
      .from('production_entries')
      .select(SELECT_JOINED)
      .eq('doc_id', docId)
      .order('created_at', { ascending: true })
      .limit(500)
    return unwrap(data as unknown as Raw[] | null)
  },

  /** Xoá NGUYÊN PHIẾU (0172) — mọi dòng thuộc doc_id, trước khi xoá header. */
  async deleteByDoc(docId: string): Promise<void> {
    const { error } = await db().from('production_entries').delete().eq('doc_id', docId)
    if (error) throw new Error(error.message)
  },

  /** LSX đã có sổ chưa — khoá ghi đè bảng chi tiết (components.service). */
  async existsForLsx(productionOrderId: string): Promise<boolean> {
    const { data } = await db()
      .from('production_entries')
      .select('id')
      .eq('production_order_id', productionOrderId)
      .limit(1)
    return !!data?.length
  },
}
