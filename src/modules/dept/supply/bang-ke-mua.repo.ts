import { db } from '@/server/db'
import { theoLo } from '@/server/theo-lo'

/**
 * RÀ BẢNG KÊ MUA — data access của phần SỬA (bản vẽ 4, 23/12/2026). Ghi hai bảng
 * 0329 (`supply_product_needs`, `supply_product_need_materials`) và nhật ký 0330.
 * Phần ĐỌC để tính màn nằm ở `vat-tu-lenh.repo`.
 */

type Row = Record<string, unknown>
type One<T> = T | T[] | null
const first = <T>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)
const str = (v: unknown): string | null => (v == null || v === '' ? null : String(v))
const num = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

export type NeedGoc = {
  id: string
  product_id: string
  group_name: string
  name: string
  spec: string | null
  unit: string | null
  qty_per_product: number | null
  buy_unit: string | null
  per_buy_unit: number | null
  no_compare: boolean
  no_compare_reason: string | null
  note: string | null
  reviewed_at: string | null
  updated_at: string
  updated_by: string | null
}

/** Các cột sửa được của một dòng bảng kê (bước 2) — vắng cột nào là giữ nguyên cột đó. */
export type TruongPatch = {
  name?: string
  spec?: string | null
  unit?: string
  qty_per_product?: number | null
  buy_unit?: string | null
  per_buy_unit?: number | null
  no_compare?: boolean
  no_compare_reason?: string | null
  note?: string | null
}

/** Dòng mới của bảng kê (bước 3) — đủ mọi cột người thêm khai. */
export type NeedMoi = Required<TruongPatch> & {
  product_id: string
  group_name: string
  sort_order: number
  reviewed_at: string | null
  reviewed_by: string | null
  actor: string
}

/** Dòng bảng kê của một sản phẩm, rút gọn — để xếp thứ tự và dò dòng trùng. */
export type DongSp = {
  id: string
  /** Tên nhóm ghi trên dòng — để biết bảng kê của sản phẩm đang có loại nào. */
  nhom: string
  ten: string
  quyCach: string | null
  sort_order: number
}

export type NoiGoc = {
  need_id: string
  id: string
  code: string
  goiY: boolean
}

export type VatTuGoc = { id: string; code: string; is_active: boolean }

export type NhatKyGoc = {
  need_id: string
  changes: string[]
  actor_id: string | null
  created_at: string
}

const NEED_COLS =
  'id, product_id, group_name, name, spec, unit, qty_per_product, buy_unit, per_buy_unit, no_compare, no_compare_reason, note, reviewed_at, updated_at, updated_by'

export const bangKeMuaRepo = {
  async needs(ids: string[]): Promise<NeedGoc[]> {
    const rows = await theoLo<Row>(ids, (lo) =>
      db().from('supply_product_needs').select(NEED_COLS).in('id', lo).order('id'),
    )
    return rows.map((r) => ({
      id: String(r.id),
      product_id: String(r.product_id),
      group_name: String(r.group_name ?? ''),
      name: String(r.name ?? ''),
      spec: str(r.spec),
      unit: str(r.unit),
      qty_per_product: num(r.qty_per_product),
      buy_unit: str(r.buy_unit),
      per_buy_unit: num(r.per_buy_unit),
      no_compare: r.no_compare === true,
      no_compare_reason: str(r.no_compare_reason),
      note: str(r.note),
      reviewed_at: str(r.reviewed_at),
      updated_at: String(r.updated_at),
      updated_by: str(r.updated_by),
    }))
  },

  /** Mọi dòng bảng kê của MỘT sản phẩm (bảng kê một sản phẩm chỉ vài chục dòng). */
  async dongCuaSp(productId: string): Promise<DongSp[]> {
    const { data, error } = await db()
      .from('supply_product_needs')
      .select('id, group_name, name, spec, sort_order')
      .eq('product_id', productId)
      .order('sort_order')
      .order('id')
    if (error) throw new Error(error.message)
    return (data ?? []).map((r) => ({
      id: String(r.id),
      nhom: String(r.group_name ?? ''),
      ten: String(r.name ?? ''),
      quyCach: str(r.spec),
      sort_order: num(r.sort_order) ?? 0,
    }))
  },

  /** Chèn một dòng gõ tay (`source = 'manual'`); trả id dòng mới. */
  async chenDong(d: NeedMoi): Promise<string> {
    const { actor, ...cot } = d
    const { data, error } = await db()
      .from('supply_product_needs')
      .insert({ ...cot, source: 'manual', created_by: actor, updated_by: actor })
      .select('id')
    if (error) throw new Error(error.message)
    const id = data?.[0]?.id
    if (!id) throw new Error('Không chèn được dòng bảng kê')
    return String(id)
  },

  /**
   * XOÁ một dòng, chỉ khi nó còn đúng mốc sửa người bấm đã thấy (`phienBan`); bỏ
   * `phienBan` = xoá thẳng (dọn dòng vừa chèn hỏng giữa chừng). Mã nối của dòng đi theo
   * (0329 cascade); nhật ký ở lại, `need_id` thành rỗng (0330). Trả false khi không xoá
   * được dòng nào.
   */
  async xoaDong(id: string, phienBan?: string): Promise<boolean> {
    let q = db().from('supply_product_needs').delete().eq('id', id)
    if (phienBan != null) q = q.eq('updated_at', phienBan)
    const { data, error } = await q.select('id')
    if (error) throw new Error(error.message)
    return (data?.length ?? 0) > 0
  },

  /** Mã đang nối với các dòng, kèm mã chữ để kể lại trong nhật ký. */
  async noi(needIds: string[]): Promise<NoiGoc[]> {
    const rows = await theoLo<Row>(needIds, (lo) =>
      db()
        .from('supply_product_need_materials')
        .select('id, need_id, material_id, is_suggestion, mat:warehouse_materials(code)')
        .in('need_id', lo)
        .order('id'),
    )
    return rows.map((r) => ({
      need_id: String(r.need_id),
      id: String(r.material_id),
      code: String(first(r.mat as One<Row>)?.code ?? '?'),
      goiY: r.is_suggestion === true,
    }))
  },

  async vatTu(ids: string[]): Promise<VatTuGoc[]> {
    const rows = await theoLo<Row>(ids, (lo) =>
      db()
        .from('warehouse_materials')
        .select('id, code, is_active')
        .in('id', lo)
        .order('id'),
    )
    return rows.map((r) => ({
      id: String(r.id),
      code: String(r.code ?? '?'),
      is_active: r.is_active !== false,
    }))
  },

  /**
   * GIÀNH PHIÊN BẢN: chỉ ghi khi dòng còn đúng mốc sửa người bấm đã thấy
   * (`updated_at = phienBan`). Trả mốc mới; null = có người vừa sửa trước. Trigger
   * `set_updated_at` đổi mốc ở mọi lượt ghi nên bấm trùng lần hai cũng trượt.
   * Các trường đổi của CHÍNH dòng này đi cùng câu lệnh — ghi hay không là một nhịp.
   */
  async giuPhienBan(
    id: string,
    phienBan: string,
    patch: TruongPatch & {
      updated_by: string
      reviewed_at?: string | null
      reviewed_by?: string | null
    },
  ): Promise<string | null> {
    const { data, error } = await db()
      .from('supply_product_needs')
      .update(patch)
      .eq('id', id)
      .eq('updated_at', phienBan)
      .select('updated_at')
    if (error) throw new Error(error.message)
    return data?.[0] ? String(data[0].updated_at) : null
  },

  /** Ghi dấu đã rà / bỏ đã rà (không kiểm phiên bản — đã giành ở bước trước). */
  async danhDauRa(
    id: string,
    patch: { updated_by: string; reviewed_at: string | null; reviewed_by: string | null },
  ): Promise<void> {
    const { error } = await db().from('supply_product_needs').update(patch).eq('id', id)
    if (error) throw new Error(error.message)
  },

  /**
   * Ghi trường chung (đơn vị, quy đổi, không so) lên dòng của sản phẩm KHÁC dùng chung
   * vật tư — không kiểm phiên bản: lượt lưu đã giành ở dòng đang sửa.
   */
  async suaDong(id: string, patch: TruongPatch & { updated_by: string }): Promise<void> {
    const { error } = await db().from('supply_product_needs').update(patch).eq('id', id)
    if (error) throw new Error(error.message)
  },

  /** Ghi người sửa lên các dòng khác vừa đổi mã — mốc sửa của chúng đổi theo. */
  async cham(ids: string[], actor: string): Promise<void> {
    if (ids.length === 0) return
    const { error } = await db()
      .from('supply_product_needs')
      .update({ updated_by: actor })
      .in('id', ids)
    if (error) throw new Error(error.message)
  },

  /**
   * Nối mã vào dòng như mã ĐÃ CHỌN. Mã đang là gợi ý thì đổi thành đã chọn —
   * upsert chỉ ghi `is_suggestion`, giữ nguyên `spec_match` của dòng nối cũ.
   */
  async ganMa(cap: { need_id: string; material_id: string }[]): Promise<void> {
    if (cap.length === 0) return
    const { error } = await db()
      .from('supply_product_need_materials')
      .upsert(
        cap.map((c) => ({ ...c, is_suggestion: false })),
        { onConflict: 'need_id,material_id' },
      )
    if (error) throw new Error(error.message)
  },

  async goMa(needId: string, materialIds: string[]): Promise<void> {
    if (materialIds.length === 0) return
    const { error } = await db()
      .from('supply_product_need_materials')
      .delete()
      .eq('need_id', needId)
      .in('material_id', materialIds)
    if (error) throw new Error(error.message)
  },

  /**
   * Ghi nhật ký (0330). NUỐT LỖI có chủ ý: việc người bấm đã thành; thiếu vết thì
   * ghi log máy chủ, không báo "lưu hỏng" để họ bấm lại.
   */
  async ghiNhatKy(
    rows: {
      /** null = dòng đã xoá: vết chỉ còn tên dòng và sản phẩm. */
      need_id: string | null
      product_id: string
      need_name: string
      changes: string[]
      actor_id: string
    }[],
  ): Promise<void> {
    if (rows.length === 0) return
    try {
      const { error } = await db().from('supply_product_need_log').insert(rows)
      if (error) throw new Error(error.message)
    } catch (e) {
      console.error('[bang-ke-mua] không ghi được nhật ký sửa:', e)
    }
  },

  /** Nhật ký của các dòng, mới trước. null = đọc hỏng (bảng chưa có) — màn ẩn khối lịch sử. */
  async nhatKy(needIds: string[]): Promise<NhatKyGoc[] | null> {
    try {
      const rows = await theoLo<Row>(needIds, (lo) =>
        db()
          .from('supply_product_need_log')
          .select('id, need_id, changes, actor_id, created_at')
          .in('need_id', lo)
          .order('created_at', { ascending: false })
          .order('id'),
      )
      return rows.map((r) => ({
        need_id: String(r.need_id),
        changes: Array.isArray(r.changes) ? r.changes.map(String) : [],
        actor_id: str(r.actor_id),
        created_at: String(r.created_at),
      }))
    } catch (e) {
      console.error('[bang-ke-mua] không đọc được nhật ký sửa:', e)
      return null
    }
  },

  async tenNguoi(ids: string[]): Promise<Map<string, string>> {
    const rows = await theoLo<Row>(ids, (lo) =>
      db().from('users').select('id, name').in('id', lo).order('id'),
    )
    return new Map(rows.map((r) => [String(r.id), String(r.name ?? '')]))
  },
}
