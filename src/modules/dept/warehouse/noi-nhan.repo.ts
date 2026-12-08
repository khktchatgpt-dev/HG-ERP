import { db } from '@/server/db'
import { theoLo } from '@/server/theo-lo'
import type { DongSoXuat, NhomNoiNhan, NoiNhan } from '@/lib/kho-noi-nhan'

/**
 * Danh mục NƠI NHẬN (0311) + nguồn của Sổ xuất theo nơi nhận. Mọi truy vấn kiểm
 * `error` — sổ rỗng câm là "nơi này chưa xuất gì" mà không ai biết là lỗi đọc.
 */
const ok = <T>(
  r: { data: T | null; error: { message: string } | null },
  viec: string,
): T => {
  if (r.error) throw new Error(`noiNhanRepo.${viec}: ${r.error.message}`)
  return r.data as T
}

export const noiNhanRepo = {
  async list(): Promise<NoiNhan[]> {
    const rows = ok<
      { id: string; name: string; grp: string; department_id: string | null }[]
    >(
      await db()
        .from('warehouse_recipients')
        .select('id, name, grp, department_id')
        .eq('active', true)
        .order('name'),
      'list',
    )
    return rows as NoiNhan[]
  },

  async findByName(name: string): Promise<NoiNhan | null> {
    // Danh mục nhỏ (vài chục dòng) — so trong bộ nhớ, khỏi lo ký tự đặc biệt của ilike.
    const k = name.trim().toLowerCase()
    return (await this.list()).find((r) => r.name.trim().toLowerCase() === k) ?? null
  },

  async findById(id: string): Promise<NoiNhan | null> {
    return ok<NoiNhan | null>(
      await db()
        .from('warehouse_recipients')
        .select('id, name, grp, department_id')
        .eq('id', id)
        .maybeSingle(),
      'findById',
    )
  },

  async insert(p: {
    name: string
    grp: NhomNoiNhan
    created_by: string
  }): Promise<NoiNhan> {
    return ok<NoiNhan>(
      await db()
        .from('warehouse_recipients')
        .insert({ name: p.name, grp: p.grp, created_by: p.created_by })
        .select('id, name, grp, department_id')
        .single(),
      'insert',
    )
  },

  /** Nơi dùng gần đây (60 ngày): id → lần cuối, xếp mới nhất trước — hàng "Hay dùng". */
  async gan(): Promise<string[]> {
    const tu = new Date(Date.now() - 60 * 86_400_000).toISOString().slice(0, 10)
    const rows = ok<{ recipient_id: string | null; created_at: string }[]>(
      await db()
        .from('warehouse_docs')
        .select('recipient_id, created_at')
        .not('recipient_id', 'is', null)
        .eq('status', 'posted')
        .is('reversal_of_doc_id', null)
        .gte('doc_date', tu)
        .order('created_at', { ascending: false })
        .limit(500),
      'gan',
    )
    const thuTu: string[] = []
    for (const r of rows)
      if (r.recipient_id && !thuTu.includes(r.recipient_id)) thuTu.push(r.recipient_id)
    return thuTu
  },

  /**
   * Phiếu mang nơi nhận trong kỳ — id, loại, ngày, nơi nhận (không kèm dòng).
   *
   * ĐỌC HẾT KỲ, lặp trang (08/12/2026). Trước là `.limit(5000)` một lượt, mà
   * PostgREST cắt im lặng ở 1.000 dòng: sổ một nơi nhận mặc định mở từ 01/01, và
   * vì xếp mới nhất trước nên phần bị cắt là phiếu ĐẦU KỲ — sổ thiếu dòng, tổng
   * xuất hụt mà không ai biết. `id` là khoá phụ: nhiều phiếu chung một ngày, chỉ
   * xếp theo ngày thì hai trang có thể chồng / sót nhau.
   */
  async phieuTrongKy(
    tu: string,
    den: string,
    recipientId?: string,
  ): Promise<
    { id: string; code: string; kind: string; doc_date: string; recipient_id: string }[]
  > {
    type Phieu = {
      id: string
      code: string
      kind: string
      doc_date: string
      recipient_id: string
    }
    const out: Phieu[] = []
    for (let from = 0; ; from += 1000) {
      const q = db()
        .from('warehouse_docs')
        .select('id, code, kind, doc_date, recipient_id')
        .not('recipient_id', 'is', null)
        .eq('status', 'posted')
        .is('reversal_of_doc_id', null)
        .gte('doc_date', tu)
        .lte('doc_date', den)
      const rows = ok<Phieu[]>(
        await (recipientId ? q.eq('recipient_id', recipientId) : q)
          .order('doc_date', { ascending: false })
          .order('id')
          .range(from, from + 999),
        'phieuTrongKy',
      )
      out.push(...rows)
      if (rows.length < 1000) break
    }
    return out
  },

  /** Dòng sổ của các phiếu — kèm vật tư; `da_dao` do `docIdsDaDao`. */
  async dongCuaPhieu(
    docs: { id: string; code: string; kind: string; doc_date: string }[],
    daDao: Set<string>,
  ): Promise<DongSoXuat[]> {
    if (docs.length === 0) return []
    const byId = new Map(docs.map((d) => [d.id, d]))
    const mv = await theoLo<{
      id: string
      doc_id: string
      material_id: string
      qty: number
      direction: string
      note: string | null
    }>(
      docs.map((d) => d.id),
      (lo) =>
        db()
          .from('warehouse_movements')
          .select('id, doc_id, material_id, qty, direction, note')
          .in('doc_id', lo),
    )
    const mids = [...new Set(mv.map((m) => m.material_id))]
    const mats = await theoLo<{ id: string; code: string; name: string; unit: string }>(
      mids,
      (lo) =>
        db().from('warehouse_materials').select('id, code, name, unit').in('id', lo),
    )
    const mat = new Map(mats.map((m) => [m.id, m]))
    const out: DongSoXuat[] = []
    for (const m of mv) {
      const d = byId.get(m.doc_id)
      const v = mat.get(m.material_id)
      if (!d || !v) continue
      const hoan = d.kind === 'receipt'
      out.push({
        doc_id: d.id,
        doc_code: d.code,
        doc_date: d.doc_date,
        kind: hoan ? 'return' : 'issue',
        material_id: v.id,
        code: v.code,
        name: v.name,
        unit: v.unit,
        qty: hoan ? -Number(m.qty) : Number(m.qty),
        don_gia: null,
        note: m.note,
        da_dao: daDao.has(d.id),
      })
    }
    return out.sort(
      (a, b) =>
        b.doc_date.localeCompare(a.doc_date) ||
        b.doc_code.localeCompare(a.doc_code) ||
        a.name.localeCompare(b.name, 'vi'),
    )
  },

  /** Trong `ids`, phiếu nào đã bị một phiếu đảo trỏ tới. */
  async docIdsDaDao(ids: string[]): Promise<Set<string>> {
    if (ids.length === 0) return new Set()
    const rows = await theoLo<{ reversal_of_doc_id: string }>(ids, (lo) =>
      db()
        .from('warehouse_docs')
        .select('reversal_of_doc_id')
        .in('reversal_of_doc_id', lo),
    )
    return new Set(rows.map((r) => r.reversal_of_doc_id))
  },
}
