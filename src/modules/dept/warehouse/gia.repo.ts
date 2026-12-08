import { db } from '@/server/db'
import { theoLo } from '@/server/theo-lo'
import type { DongNhapGia } from '@/lib/kho-sua-gia'

/**
 * Dữ liệu điền / sửa đơn giá dòng nhập (giá trị tồn B2, 0309). Đổi giá luôn qua
 * hàm `warehouse_set_unit_cost` — cập nhật có điều kiện + nhật ký trong một giao dịch.
 */

type RawNhap = {
  id: string
  material_id: string
  qty: unknown
  unit_cost: unknown
  po_line_id: string | null
  created_at: string
  doc_id: string | null
  doc:
    | {
        code: string
        kind: string
        doc_date: string | null
        reversal_of_doc_id: string | null
      }
    | {
        code: string
        kind: string
        doc_date: string | null
        reversal_of_doc_id: string | null
      }[]
    | null
}

const SEL =
  'id, material_id, qty, unit_cost, po_line_id, created_at, doc_id, doc:warehouse_docs(code, kind, doc_date, reversal_of_doc_id)'

const one = <T>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

function dongOf(r: RawNhap): DongNhapGia & { material_id: string } {
  const doc = one(r.doc)
  return {
    id: r.id,
    material_id: r.material_id,
    qty: Number(r.qty ?? 0),
    unit_cost: r.unit_cost == null ? null : Number(r.unit_cost),
    po_line_id: r.po_line_id,
    // Ngày chứng từ; dòng không phiếu (mồi 07/2026) lấy ngày ghi (UTC → đủ để so tháng chốt).
    ngay: doc?.doc_date ?? r.created_at.slice(0, 10),
    doc_id: r.doc_id,
    doc_code: doc?.code ?? null,
    doc_kind: doc?.kind ?? null,
    la_dao: !!doc?.reversal_of_doc_id,
  }
}

export type NhatKyGia = {
  id: string
  movement_id: string
  old_cost: number | null
  new_cost: number
  reason: string
  note: string | null
  changed_at: string
  changed_by: string | null
}

export const giaRepo = {
  /** Mọi dòng NHẬP của một mã, mới trước. */
  async dongNhapCuaMa(materialId: string): Promise<DongNhapGia[]> {
    const { data, error } = await db()
      .from('warehouse_movements')
      .select(SEL)
      .eq('material_id', materialId)
      .eq('direction', 'in')
      .order('created_at', { ascending: false })
      .limit(500)
    if (error) throw new Error(`giaRepo.dongNhapCuaMa: ${error.message}`)
    return ((data ?? []) as unknown as RawNhap[]).map(dongOf)
  },

  /** Dòng nhập CHƯA có giá, không theo đơn, của các mã — cho "Điền giá nhiều mã". */
  async dongThieuGia(
    materialIds: string[],
  ): Promise<(DongNhapGia & { material_id: string })[]> {
    const rows = await theoLo<RawNhap>(materialIds, (lo) =>
      db()
        .from('warehouse_movements')
        .select(SEL)
        .in('material_id', lo)
        .eq('direction', 'in')
        .is('unit_cost', null)
        .is('po_line_id', null),
    )
    return rows.map(dongOf)
  },

  async motDong(id: string): Promise<(DongNhapGia & { material_id: string }) | null> {
    const { data, error } = await db()
      .from('warehouse_movements')
      .select(SEL)
      .eq('id', id)
      .eq('direction', 'in')
      .maybeSingle()
    if (error) throw new Error(`giaRepo.motDong: ${error.message}`)
    return data ? dongOf(data as unknown as RawNhap) : null
  },

  /** Nhật ký sửa giá của một mã, mới trước (≤ 20). */
  async nhatKy(materialId: string): Promise<NhatKyGia[]> {
    const { data, error } = await db()
      .from('warehouse_price_log')
      .select(
        'id, movement_id, old_cost, new_cost, reason, note, changed_at, who:users(name)',
      )
      .eq('material_id', materialId)
      .order('changed_at', { ascending: false })
      .limit(20)
    if (error) {
      // Chưa áp 0309 → coi như chưa có nhật ký, màn vẫn mở.
      if (error.code === '42P01' || error.code === 'PGRST205') return []
      throw new Error(`giaRepo.nhatKy: ${error.message}`)
    }
    return (data ?? []).map((r) => ({
      id: r.id as string,
      movement_id: r.movement_id as string,
      old_cost: r.old_cost == null ? null : Number(r.old_cost),
      new_cost: Number(r.new_cost),
      reason: r.reason as string,
      note: (r.note as string | null) ?? null,
      changed_at: r.changed_at as string,
      changed_by:
        one(r.who as { name: string } | { name: string }[] | null)?.name ?? null,
    }))
  },

  /** Đổi giá có điều kiện + ghi nhật ký. false = giá đã bị người khác đổi / dòng không hợp lệ. */
  async datGia(p: {
    movement_id: string
    gia_cu: number | null
    gia_moi: number
    ly_do: string
    ghi_chu: string | null
    user_id: string
  }): Promise<boolean> {
    const { data, error } = await db().rpc('warehouse_set_unit_cost', {
      p_movement: p.movement_id,
      // null = điền giá còn thiếu — kiểu sinh tự động không ghi được tham số null.
      p_old: p.gia_cu as unknown as number,
      p_new: p.gia_moi,
      p_reason: p.ly_do,
      p_note: p.ghi_chu as unknown as string,
      p_user: p.user_id,
    })
    if (error) throw new Error(`giaRepo.datGia: ${error.message}`)
    return data === true
  },
}
