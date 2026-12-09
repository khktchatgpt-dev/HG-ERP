import { db } from '@/server/db'
import type { DonViKhac, LoaiHeSo } from '@/lib/don-vi-khac'

/**
 * ĐƠN VỊ KHÁC của vật tư (0314) — "1 unit = factor ĐVT kho". Sổ vẫn ghi theo ĐVT kho;
 * bảng này chỉ để đổi khi gõ / khi in.
 */
export const materialUnitsRepo = {
  async list(materialId: string): Promise<DonViKhac[]> {
    const { data, error } = await db()
      .from('warehouse_material_units')
      .select('unit, factor, loai')
      .eq('material_id', materialId)
      .order('factor', { ascending: false })
    if (error) throw new Error(error.message)
    // numeric về qua PostgREST là chuỗi.
    return (data ?? []).map((r) => ({
      unit: r.unit as string,
      factor: Number(r.factor),
      loai: r.loai as LoaiHeSo,
    }))
  },

  /**
   * MỌI mã có đơn vị khác → danh sách của nó. Bảng nhỏ (chỉ mã đã khai), nên màn Xuất
   * hàng nạp cả bảng một lượt thay vì hỏi từng mã khi thêm dòng.
   */
  async listAll(): Promise<Record<string, DonViKhac[]>> {
    const out: Record<string, DonViKhac[]> = {}
    // Đọc theo trang: PostgREST cắt mỗi lượt ở 1.000 dòng, im lặng.
    for (let tu = 0; ; tu += 1000) {
      const { data, error } = await db()
        .from('warehouse_material_units')
        .select('material_id, unit, factor, loai')
        .order('factor', { ascending: false })
        .order('id')
        .range(tu, tu + 999)
      if (error) throw new Error(error.message)
      for (const r of data ?? [])
        (out[r.material_id] ??= []).push({
          unit: r.unit,
          factor: Number(r.factor),
          loai: r.loai as LoaiHeSo,
        })
      if ((data ?? []).length < 1000) return out
    }
  },

  /**
   * Thay TRỌN danh sách của một mã (form gửi cả bảng). Xoá rồi ghi lại — bảng nhỏ (vài
   * dòng một mã) và không bảng nào khác trỏ vào id dòng, nên không cần so từng dòng.
   */
  async replace(materialId: string, ds: DonViKhac[], userId: string): Promise<void> {
    const del = await db()
      .from('warehouse_material_units')
      .delete()
      .eq('material_id', materialId)
    if (del.error) throw new Error(del.error.message)
    if (!ds.length) return
    const ins = await db()
      .from('warehouse_material_units')
      .insert(ds.map((d) => ({ material_id: materialId, unit: d.unit, factor: d.factor, loai: d.loai ?? 'uoc_luong', created_by: userId }))) // prettier-ignore
    if (ins.error) throw new Error(ins.error.message)
  },

  /**
   * ĐƠN VỊ XUẤT LẦN TRƯỚC của từng mã (Q2, 0316): dòng XUẤT mới nhất của mã — gõ theo
   * Con thì lần sau màn chọn sẵn Con; gõ theo ĐVT kho thì không ghi gì (về ĐVT kho).
   * Chỉ hỏi cho các mã đã khai đơn vị khác (bảng nhỏ), lấy 2.000 dòng xuất gần nhất.
   */
  async donViXuatGanNhat(ids: string[]): Promise<Record<string, string>> {
    if (!ids.length) return {}
    const { data, error } = await db()
      .from('warehouse_movements')
      .select('material_id, unit_entered')
      .in('material_id', ids)
      .eq('direction', 'out')
      .order('created_at', { ascending: false })
      .limit(2000)
    if (error) throw new Error(error.message)
    const out: Record<string, string> = {}
    const da = new Set<string>()
    for (const r of data ?? []) {
      if (da.has(r.material_id)) continue
      da.add(r.material_id)
      if (r.unit_entered) out[r.material_id] = r.unit_entered
    }
    return out
  },

  /**
   * Đơn vị đặt của các dòng đơn mua (`line_unit`) kèm cặp số thứ hai (`qty2`/`unit2`)
   * và ĐVT kho của mã — để phiếu nhập kiểm "đơn đặt theo Cây, kho tính Kg" trước khi ghi
   * sổ và so hệ số của lô với danh mục (09/12/2026).
   */
  async dongDonVi(poLineIds: string[]): Promise<
    { id: string; line_unit: string | null; qty_ordered: number; qty2: number | null; unit2: string | null; material_id: string; code: string; dvt: string }[] // prettier-ignore
  > {
    if (!poLineIds.length) return []
    const { data, error } = await db()
      .from('supply_purchase_order_lines')
      .select(
        'id, line_unit, qty_ordered, qty2, unit2, material_id, mat:warehouse_materials(code, unit)',
      )
      .in('id', poLineIds)
    if (error) throw error
    return (data ?? []).map((r) => {
      const m = r.mat as unknown as { code: string | null; unit: string | null } | null
      return {
        id: r.id,
        line_unit: r.line_unit,
        qty_ordered: Number(r.qty_ordered),
        qty2: r.qty2 == null ? null : Number(r.qty2),
        unit2: r.unit2,
        material_id: r.material_id as string,
        code: m?.code ?? '',
        dvt: m?.unit ?? '',
      }
    })
  },
}
