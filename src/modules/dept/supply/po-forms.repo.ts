import { db } from '@/server/db'
import type { FormCol, PoForm } from '@/lib/po-form'
import { isPoTemplate, type PoTemplate } from '@/lib/po-template'
import type { Json } from '@/lib/database.types'

export type PoFormRow = PoForm & { updated_at: string; updated_by_name: string | null }
export type PoFormSnapshot = {
  form_id: string | null
  form_name: string
  columns: FormCol[]
}

const SEL =
  'id, base_template, name, is_base, columns, updated_at, nguoi:users!supply_po_forms_updated_by_fkey(name, email)'

/** Bảng chưa áp (mã lên trước DB) — đọc thì coi như chưa có mẫu tự sửa nào. */
const chuaCoBang = (e: { code?: string }) => e.code === '42P01' || e.code === 'PGRST205'

const cot = (raw: unknown): FormCol[] =>
  Array.isArray(raw)
    ? raw.flatMap((c) =>
        c && typeof c === 'object' && typeof (c as FormCol).key === 'string'
          ? [
              {
                key: (c as FormCol).key,
                ...(typeof (c as FormCol).label === 'string'
                  ? { label: (c as FormCol).label }
                  : {}),
                ...((c as FormCol).kind === 'text' || (c as FormCol).kind === 'number'
                  ? { kind: (c as FormCol).kind }
                  : {}),
              },
            ]
          : [],
      )
    : []

type Nguoi = { name: string | null; email: string }
type Raw = Omit<PoFormRow, 'columns' | 'base_template' | 'updated_by_name'> & {
  base_template: string
  columns: unknown
  nguoi: Nguoi | Nguoi[] | null
}
function doc({ nguoi, ...r }: Raw): PoFormRow[] {
  if (!isPoTemplate(r.base_template)) return []
  const n = Array.isArray(nguoi) ? nguoi[0] : nguoi
  return [
    {
      ...r,
      base_template: r.base_template,
      columns: cot(r.columns),
      updated_by_name: n ? n.name || n.email : null,
    },
  ]
}

export const poFormsRepo = {
  /** Mẫu đang dùng: bộ cột đã sửa của mẫu có sẵn + mẫu phòng tự đặt. */
  async list(): Promise<PoFormRow[]> {
    const { data, error } = await db()
      .from('supply_po_forms')
      .select(SEL)
      .eq('is_active', true)
      .order('name')
    if (error) {
      if (chuaCoBang(error)) return []
      throw new Error(error.message)
    }
    return ((data ?? []) as unknown as Raw[]).flatMap(doc)
  },

  async insert(row: {
    base_template: PoTemplate
    name: string
    is_base: boolean
    columns: FormCol[]
    user_id: string
  }): Promise<{ id: string } | 'trung'> {
    const { user_id, columns, ...r } = row
    const { data, error } = await db()
      .from('supply_po_forms')
      .insert({
        ...r,
        columns: columns as Json,
        created_by: user_id,
        updated_by: user_id,
      })
      .select('id')
      .single()
    if (error?.code === '23505') return 'trung'
    if (error || !data) throw new Error(error?.message ?? 'Không lưu được mẫu đơn')
    return data
  },

  async patch(
    id: string,
    p: { name?: string; columns?: FormCol[]; is_active?: boolean },
    userId: string,
  ): Promise<'ok' | 'trung'> {
    const { columns, ...r } = p
    const { error } = await db()
      .from('supply_po_forms')
      .update({
        ...r,
        ...(columns ? { columns: columns as Json } : {}),
        updated_by: userId,
      })
      .eq('id', id)
    if (error?.code === '23505') return 'trung'
    if (error) throw new Error(error.message)
    return 'ok'
  },

  /** Chỉ dùng cho dòng "bộ cột đã sửa của mẫu có sẵn" — xoá là về bộ cột gốc. */
  async removeBase(t: PoTemplate): Promise<void> {
    const { error } = await db()
      .from('supply_po_forms')
      .delete()
      .eq('is_base', true)
      .eq('base_template', t)
    if (error) throw new Error(error.message)
  },

  async snapshot(poId: string): Promise<PoFormSnapshot | null> {
    const { data, error } = await db()
      .from('supply_po_form_snapshots')
      .select('form_id, form_name, columns')
      .eq('po_id', poId)
      .maybeSingle()
    if (error) {
      if (chuaCoBang(error)) return null
      throw new Error(error.message)
    }
    return data ? { ...data, columns: cot(data.columns) } : null
  },

  async saveSnapshot(poId: string, s: PoFormSnapshot | null): Promise<void> {
    const t = db().from('supply_po_form_snapshots')
    const { error } = s
      ? await t.upsert({ po_id: poId, ...s, columns: s.columns as Json })
      : await t.delete().eq('po_id', poId)
    if (error && !(s == null && chuaCoBang(error))) throw new Error(error.message)
  },
}
