import { db } from '@/server/db'
import type { PhieuSan } from '@/lib/phieu-cong'

/**
 * production_entry_docs (0172) — header PHIẾU BÁO SẢN LƯỢNG (PBS): 1 phiếu =
 * 1 lượt Ghi sổ (lệnh × công đoạn × tổ × ngày); dòng phiếu là
 * production_entries.doc_id. Số phiếu cấp qua next_doc_code('PBS') (0164).
 */

/**
 * Trạng thái phiếu (0176) — luồng xác nhận của tổ trưởng:
 *   nhap → cho_xac_nhan → da_xac_nhan; nhánh lỗi → tu_choi → (sửa) → gửi lại.
 * 'tu_choi' gộp luôn "cần điều chỉnh": cùng nghĩa phiếu bị trả về cho thống kê.
 * Luật CHUYỂN trạng thái nằm ở service (Bước 4), không phải ở repo.
 */
export type EntryDocStatus = 'nhap' | 'cho_xac_nhan' | 'da_xac_nhan' | 'tu_choi'

export type EntryDoc = {
  id: string
  doc_no: string
  production_order_id: string
  stage: string
  team_department_id: string | null
  entry_date: string
  status: EntryDocStatus
  /** Tổ trưởng đã xác nhận (bắt buộc khi status = 'da_xac_nhan' — check DB). */
  confirmed_by: string | null
  confirmed_at: string | null
  /** Lý do trả phiếu về (bắt buộc khi status = 'tu_choi' — check DB). */
  reject_reason: string | null
  note: string | null
  created_by: string | null
  created_at: string
  /** GIỜ CÔNG đầu phiếu (0296) — trống ở nháp và ở phiếu trước 11/11/2026. */
  shift: number | null
  worker_count: number | null
  hours_per_worker: number | null
  /** Cột sinh = worker_count × hours_per_worker. */
  labor_hours: number | null
}

export type EntryDocJoined = EntryDoc & {
  team_name: string | null
  created_by_name: string | null
  lsx_code: string | null
}

const COLS =
  'id, doc_no, production_order_id, stage, team_department_id, entry_date, status, confirmed_by, confirmed_at, reject_reason, note, created_by, created_at, shift, worker_count, hours_per_worker, labor_hours'

/** numeric của Postgres có thể về dạng chuỗi — ép về số một chỗ. */
function nums<T extends Partial<EntryDoc>>(r: T): T {
  const n = (v: unknown) => (v == null ? null : Number(v))
  return {
    ...r,
    hours_per_worker: n(r.hours_per_worker),
    labor_hours: n(r.labor_hours),
  }
}
// BẪY embed: bảng có HAI FK sang users (created_by + confirmed_by từ 0176) —
// `users(name)` trần là PostgREST báo "more than one relationship" và supabase-js
// nuốt lỗi thành data null → mọi list phiếu RỖNG âm thầm. Phải chỉ đích danh FK.
const SELECT_JOINED = `${COLS}, team:departments(name), actor:users!production_entry_docs_created_by_fkey(name), lsx:production_orders(code)`

type One<T> = T | T[] | null
type Raw = EntryDoc & {
  team: One<{ name: string }>
  actor: One<{ name: string | null }>
  lsx: One<{ code: string }>
}

const first = <T>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

function unwrap(rows: Raw[] | null): EntryDocJoined[] {
  return (rows ?? []).map(
    (r) =>
      ({
        ...nums(r),
        team: undefined,
        actor: undefined,
        lsx: undefined,
        team_name: first(r.team)?.name ?? null,
        created_by_name: first(r.actor)?.name ?? null,
        lsx_code: first(r.lsx)?.code ?? null,
      }) as unknown as EntryDocJoined,
  )
}

export const entryDocsRepo = {
  /** Cấp SỐ PHIẾU qua bộ đếm chứng từ chung (0164) — 'PBS-2026-0001'. */
  async nextDocNo(): Promise<string> {
    const { data, error } = await db().rpc('next_doc_code', { p_kind: 'PBS' })
    if (error) throw new Error(error.message)
    return data as string
  },

  /**
   * Tạo phiếu. Bốn trường của luồng xác nhận (0176) để TUỲ CHỌN vì DB đã có
   * mặc định `status = 'nhap'` và ba trường kia chỉ điền khi tổ trưởng thao
   * tác — caller không phải khai lại thứ nó chưa biết.
   */
  async insert(
    row: Omit<
      EntryDoc,
      | 'id'
      | 'created_at'
      | 'status'
      | 'confirmed_by'
      | 'confirmed_at'
      | 'reject_reason'
      | 'labor_hours'
    > &
      // confirmed_* khai được ngay lúc tạo: chế độ "không cần tổ trưởng xác
      // nhận" (27/08) ghi thẳng da_xac_nhan, và check DB 0176 bắt phiếu chính
      // thức phải có chủ + mốc giờ.
      Partial<Pick<EntryDoc, 'status' | 'confirmed_by' | 'confirmed_at'>> & {
        /** Phiếu NHẬP BÙ số cũ (0301) — chỉ đường Dán sổ Excel ghi; cột có mặc định false. */
        nhap_bu?: boolean
      },
  ): Promise<EntryDoc> {
    const { data, error } = await db()
      .from('production_entry_docs')
      // `nhap_bu` (0301) chưa có trong database.types.ts tới khi áp migration +
      // "sync types"; bỏ cast này khi đó.
      .insert(row as never)
      .select(COLS)
      .single()
    if (error) throw new Error(error.message)
    return nums(data as EntryDoc)
  },

  /** Phiếu của MỘT lệnh — tab Phiếu ở màn tiến độ lệnh, mới nhất trước. */
  async listByLsx(productionOrderId: string): Promise<EntryDocJoined[]> {
    const { data } = await db()
      .from('production_entry_docs')
      .select(SELECT_JOINED)
      .eq('production_order_id', productionOrderId)
      .order('created_at', { ascending: false })
      .limit(500)
    return unwrap(data as unknown as Raw[] | null)
  },

  /** Số phiếu của MỘT lệnh — nút "Bảng chi tiết" ở Ghi sản lượng nói "khoá, n phiếu". */
  async countByLsx(productionOrderId: string): Promise<number> {
    const { count } = await db()
      .from('production_entry_docs')
      .select('id', { count: 'exact', head: true })
      .eq('production_order_id', productionOrderId)
    return count ?? 0
  },

  /** Sửa header phiếu — đường chuyển trạng thái (service gác luật). */
  async patch(
    id: string,
    fields: Partial<
      Pick<
        EntryDoc,
        | 'status'
        | 'confirmed_by'
        | 'confirmed_at'
        | 'reject_reason'
        | 'shift'
        | 'worker_count'
        | 'hours_per_worker'
        // Trang phiếu (08/12/2026, Bước 4): đầu phiếu sửa được ngày · tổ · ghi chú.
        | 'entry_date'
        | 'team_department_id'
        | 'note'
      >
    >,
  ): Promise<void> {
    const { error } = await db().from('production_entry_docs').update(fields).eq('id', id)
    if (error) throw new Error(error.message)
  },

  async findById(id: string): Promise<EntryDocJoined | null> {
    const { data } = await db()
      .from('production_entry_docs')
      .select(SELECT_JOINED)
      .eq('id', id)
      .maybeSingle()
    return data ? unwrap([data as unknown as Raw])[0] : null
  },

  /** Theo SỐ phiếu ('PBS-2026-0016') — Sổ đã ghi mở thẳng một phiếu (`?phieu=`). */
  async findByNo(docNo: string): Promise<EntryDocJoined | null> {
    const { data } = await db()
      .from('production_entry_docs')
      .select(SELECT_JOINED)
      .eq('doc_no', docNo)
      .maybeSingle()
    return data ? unwrap([data as unknown as Raw])[0] : null
  },

  /**
   * MỘT phiếu theo số, đủ cho trang phiếu `/thongke/phieu/<số>`: thêm cờ nhập bù và
   * trạng thái lệnh (lệnh đóng → phiếu chỉ xem).
   */
  async findFullByNo(
    docNo: string,
  ): Promise<(EntryDocJoined & { nhap_bu: boolean; lsx_status: string | null }) | null> {
    type R = Omit<Raw, 'lsx'> & {
      nhap_bu: boolean | null
      lsx: One<{ code: string; status: string }>
    }
    const { data, error } = await db()
      .from('production_entry_docs')
      .select(
        `${COLS}, nhap_bu, team:departments(name), actor:users!production_entry_docs_created_by_fkey(name), lsx:production_orders(code, status)`,
      )
      .eq('doc_no', docNo)
      .maybeSingle()
    if (error) throw new Error(error.message)
    if (!data) return null
    const r = data as unknown as R
    return {
      ...unwrap([r])[0],
      nhap_bu: !!r.nhap_bu,
      lsx_status: first(r.lsx)?.status ?? null,
    }
  },

  /**
   * Phiếu KỀ theo thứ tự lập (số phiếu cấp tăng dần theo lúc lập) — nút ‹ › của trang
   * phiếu. Không theo bộ lọc của danh sách: trang phiếu không biết người xem đã lọc gì.
   */
  async neighbors(doc: {
    created_at: string
  }): Promise<{ truoc: string | null; sau: string | null }> {
    const ke = async (sau: boolean) => {
      const q = db().from('production_entry_docs').select('doc_no')
      const { data } = await (
        sau ? q.gt('created_at', doc.created_at) : q.lt('created_at', doc.created_at)
      )
        .order('created_at', { ascending: sau })
        .limit(1)
      return (data?.[0]?.doc_no as string | undefined) ?? null
    }
    const [truoc, sau] = await Promise.all([ke(false), ke(true)])
    return { truoc, sau }
  },

  /** Nhiều phiếu theo id — Sổ đã ghi gom dòng dưới phiếu của chúng. */
  async listByIds(ids: string[]): Promise<EntryDocJoined[]> {
    if (!ids.length) return []
    const { data } = await db()
      .from('production_entry_docs')
      .select(SELECT_JOINED)
      .in('id', ids)
      .limit(2000)
    return unwrap(data as unknown as Raw[] | null)
  },

  /** Trạng thái phiếu trong khoảng ngày — ma trận tuần chấm ô còn nháp. */
  async listStatusRange(
    fromDate: string,
    toDate: string,
  ): Promise<
    {
      id: string
      entry_date: string
      team_department_id: string | null
      status: EntryDocStatus
    }[]
  > {
    const { data } = await db()
      .from('production_entry_docs')
      .select('id, entry_date, team_department_id, status')
      .gte('entry_date', fromDate)
      .lte('entry_date', toDate)
      .limit(5000)
    return (data ?? []) as {
      id: string
      entry_date: string
      team_department_id: string | null
      status: EntryDocStatus
    }[]
  },

  /**
   * Phiếu trong khoảng ngày KÈM giờ công (0296) — màn Năng suất (11/11/2026).
   * Giờ công thuộc phiếu: mỗi phiếu cộng giờ đúng một lần (lib/nang-suat).
   */
  async listGioCongRange(
    fromDate: string,
    toDate: string,
  ): Promise<
    {
      id: string
      entry_date: string
      stage: string
      team_department_id: string | null
      status: EntryDocStatus
      labor_hours: number | null
    }[]
  > {
    const { data, error } = await db()
      .from('production_entry_docs')
      .select('id, entry_date, stage, team_department_id, status, labor_hours')
      .gte('entry_date', fromDate)
      .lte('entry_date', toDate)
      .limit(20000)
    if (error) throw new Error(error.message)
    return (data ?? []).map((r) => ({
      id: r.id as string,
      entry_date: r.entry_date as string,
      stage: r.stage as string,
      team_department_id: (r.team_department_id as string | null) ?? null,
      status: r.status as EntryDocStatus,
      labor_hours: r.labor_hours == null ? null : Number(r.labor_hours),
    }))
  },

  /** Phiếu CHÍNH THỨC gần nhất trước một ngày — "lần ghi cuối dd/mm" của dòng trống kỳ. */
  async lastOfficialBefore(
    beforeDate: string,
  ): Promise<{ stage: string; team_department_id: string | null; entry_date: string }[]> {
    const { data, error } = await db()
      .from('production_entry_docs')
      .select('stage, team_department_id, entry_date')
      .eq('status', 'da_xac_nhan')
      .lt('entry_date', beforeDate)
      .order('entry_date', { ascending: false })
      .limit(2000)
    if (error) throw new Error(error.message)
    return (data ?? []) as {
      stage: string
      team_department_id: string | null
      entry_date: string
    }[]
  },

  /** Phiếu của MỘT ngày (mọi lệnh) — sổ đã ghi nhóm theo phiếu. */
  async listByDate(date: string): Promise<EntryDocJoined[]> {
    const { data } = await db()
      .from('production_entry_docs')
      .select(SELECT_JOINED)
      .eq('entry_date', date)
      .order('created_at', { ascending: false })
      .limit(1000)
    return unwrap(data as unknown as Raw[] | null)
  },

  /**
   * Phiếu của một KHOẢNG ngày sổ kèm tổ · người ghi · lệnh — màn Phiếu đã ghi
   * (08/12/2026). Đọc từng trang: PostgREST cắt ở 1.000 dòng, mà ba tháng dày nhất
   * (T9–T11/2026) đã 818 phiếu. Lỗi thì NÉM — danh sách rỗng âm thầm là thứ màn này
   * sinh ra để chữa.
   */
  async listJoinedRange(
    fromDate: string,
    toDate: string,
  ): Promise<(EntryDocJoined & { nhap_bu: boolean; lsx_status: string | null })[]> {
    // Omit rồi khai lại `lsx`: giao (&) hai kiểu `lsx` thì TS suy ra bản hẹp, mất `status`.
    type R = Omit<Raw, 'lsx'> & {
      nhap_bu: boolean | null
      lsx: One<{ code: string; status: string }>
    }
    const out: R[] = []
    for (let tu = 0; ; tu += 1000) {
      const { data, error } = await db()
        .from('production_entry_docs')
        .select(
          `${COLS}, nhap_bu, team:departments(name), actor:users!production_entry_docs_created_by_fkey(name), lsx:production_orders(code, status)`,
        )
        .gte('entry_date', fromDate)
        .lte('entry_date', toDate)
        .order('entry_date', { ascending: false })
        .order('created_at', { ascending: false })
        .order('id')
        .range(tu, tu + 999)
      if (error) throw new Error(error.message)
      const rows = (data ?? []) as unknown as R[]
      out.push(...rows)
      if (rows.length < 1000) break
    }
    const base = unwrap(out)
    return base.map((b, i) => ({
      ...b,
      nhap_bu: !!out[i].nhap_bu,
      lsx_status: first(out[i].lsx)?.status ?? null,
    }))
  },

  /**
   * Phiếu ỨNG VIÊN để một lượt ghi thêm cộng vào (08/12/2026, Bước 5 — `lib/phieu-cong`):
   * một khoảng ngày ở MỘT công đoạn, thu hẹp thêm theo lệnh / tổ khi máy chủ ghi. Ca,
   * nhập bù, trạng thái do `timPhieuCong` lọc — MỘT hàm cho cả máy chủ lẫn màn.
   *
   * NÉM khi lỗi: đọc hỏng mà trả rỗng thì lượt ghi lặng lẽ lập phiếu thứ hai, đúng thứ
   * bước này sinh ra để chữa.
   */
  async listPhieuSan(o: {
    from: string
    to: string
    stage: string
    lsxId?: string
    teamId?: string | null
  }): Promise<PhieuSan[]> {
    // Chuỗi select để kiểu `string`: `nhap_bu` (0301) chưa có trong database.types.ts.
    const cot: string =
      'id, doc_no, production_order_id, stage, team_department_id, entry_date, shift, status, nhap_bu, worker_count, hours_per_worker, note, created_at'
    let q = db()
      .from('production_entry_docs')
      .select(cot)
      .eq('stage', o.stage)
      .gte('entry_date', o.from)
      .lte('entry_date', o.to)
    if (o.lsxId) q = q.eq('production_order_id', o.lsxId)
    if (o.teamId) q = q.eq('team_department_id', o.teamId)
    const { data, error } = await q.order('created_at').limit(1000)
    if (error) throw new Error(error.message)
    type R = {
      id: string
      doc_no: string
      production_order_id: string
      stage: string
      team_department_id: string | null
      entry_date: string
      shift: number | null
      status: string
      nhap_bu: boolean | null
      worker_count: number | null
      hours_per_worker: number | string | null
      note: string | null
      created_at: string
    }
    return ((data ?? []) as unknown as R[]).map((r) => ({
      id: r.id,
      doc_no: r.doc_no,
      lsx_id: r.production_order_id,
      stage: r.stage,
      team_id: r.team_department_id,
      entry_date: r.entry_date,
      shift: r.shift,
      status: r.status,
      nhap_bu: !!r.nhap_bu,
      worker_count: r.worker_count,
      hours_per_worker: r.hours_per_worker == null ? null : Number(r.hours_per_worker),
      note: r.note,
      created_at: r.created_at,
    }))
  },

  async delete(id: string): Promise<void> {
    const { error } = await db().from('production_entry_docs').delete().eq('id', id)
    if (error) throw new Error(error.message)
  },
}
