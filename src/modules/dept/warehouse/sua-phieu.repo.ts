import { db } from '@/server/db'

/**
 * Dữ liệu cho "Sửa số lượng" tại chỗ — phiếu nhập (09/12/2026), phiếu xuất
 * (12/12/2026) —, "Sửa thông tin" phiếu xuất (12/12/2026) + lịch sử sửa (0317).
 * File riêng: `stock.repo.ts` có ký tự NUL, grep không thấy — đừng dồn thêm vào đó.
 */

export type DongSoSua = {
  id: string
  material_id: string
  direction: 'in' | 'out'
  /** 'daily' / 'lsx' = phiếu xuất người lập; 'adjust' / 'po' / … = máy sinh (12/12/2026). */
  ref_type: string
  qty: number
  qty_rejected: number
  stock_status: string
  bin_id: string | null
  qty_entered: number | null
  factor_entered: number | null
  qty2_actual: number | null
  po_line_id: string | null
  purchase_request_line_id: string | null
  code: string
  name: string
  unit: string
}

export type LichSuSua = {
  id: string
  /** Lượt sửa số lượng hay sửa thông tin đầu phiếu — đọc từ `changes.loai` (12/12/2026). */
  loai: 'so-luong' | 'thong-tin'
  luc: string
  nguoi: string | null
  ly_do: string | null
  tom_tat: string
}

const n = (v: unknown) => (v == null ? null : Number(v))

export const suaPhieuRepo = {
  async dongPhieu(docId: string): Promise<DongSoSua[]> {
    const { data, error } = await db()
      .from('warehouse_movements')
      .select(
        'id, material_id, direction, ref_type, qty, qty_rejected, stock_status, bin_id, qty_entered, factor_entered, qty2_actual, po_line_id, purchase_request_line_id, material:warehouse_materials(code, name, unit)',
      )
      .eq('doc_id', docId)
      .order('created_at')
      .order('id')
      .limit(5000)
    if (error) throw new Error(error.message)
    return (data ?? []).map((r) => {
      const m = (Array.isArray(r.material) ? r.material[0] : r.material) as {
        code?: string
        name?: string
        unit?: string
      } | null
      return {
        id: r.id,
        material_id: r.material_id,
        direction: r.direction as 'in' | 'out',
        ref_type: String(r.ref_type ?? ''),
        qty: Number(r.qty),
        qty_rejected: Number(r.qty_rejected ?? 0),
        stock_status: String(r.stock_status ?? 'ok'),
        bin_id: r.bin_id ?? null,
        qty_entered: n(r.qty_entered),
        factor_entered: n(r.factor_entered),
        qty2_actual: n(r.qty2_actual),
        po_line_id: r.po_line_id ?? null,
        purchase_request_line_id: r.purchase_request_line_id ?? null,
        code: m?.code ?? '',
        name: m?.name ?? '',
        unit: m?.unit ?? '',
      }
    })
  },

  /** Ngày khoá sổ (= `den` của tháng chốt mới nhất, 0300); chưa chốt thì null. */
  async ngayKhoa(): Promise<string | null> {
    const { data, error } = await db()
      .from('warehouse_periods')
      .select('den')
      .order('thang', { ascending: false })
      .limit(1)
    if (error) throw new Error(error.message)
    return (data?.[0]?.den as string | undefined) ?? null
  },

  async doiSo(
    id: string,
    p: { qty: number; qty_entered?: number | null; qty2_actual?: number | null },
  ): Promise<void> {
    const { error } = await db().from('warehouse_movements').update(p).eq('id', id)
    if (error) throw new Error(error.message)
  },

  /** Số về 0 = bỏ dòng sổ (qty > 0 là ràng buộc DB); price_log đi theo (cascade). */
  async xoaDong(id: string): Promise<void> {
    const { error } = await db().from('warehouse_movements').delete().eq('id', id)
    if (error) throw new Error(error.message)
  },

  /** Đầu phiếu xuất cho "Sửa thông tin": nơi nhận (0311) + bên nhận in trên phiếu + ghi chú. */
  async dauXuat(docId: string): Promise<{
    recipient_id: string | null
    noi_ten: string | null
    counterparty: string | null
    note: string | null
  } | null> {
    const { data, error } = await db()
      .from('warehouse_docs')
      .select('recipient_id, counterparty, note, noi:warehouse_recipients(name)')
      .eq('id', docId)
      .maybeSingle()
    if (error) throw new Error(error.message)
    if (!data) return null
    const noi = (Array.isArray(data.noi) ? data.noi[0] : data.noi) as {
      name?: string
    } | null
    return {
      recipient_id: data.recipient_id ?? null,
      noi_ten: noi?.name ?? null,
      counterparty: data.counterparty ?? null,
      note: data.note ?? null,
    }
  },

  /** Chỉ ba cột không đổi tồn, không đổi giá; trigger khoá kỳ 0300 chỉ canh ngày + trạng thái. */
  async doiDau(
    docId: string,
    p: { recipient_id: string | null; counterparty: string | null; note: string | null },
  ): Promise<void> {
    const { error } = await db().from('warehouse_docs').update(p).eq('id', docId)
    if (error) throw new Error(error.message)
  },

  async ghiLichSu(row: {
    doc_id: string
    edited_by: string
    reason: string | null
    changes: unknown
    summary: string
  }): Promise<void> {
    const { error } = await db()
      .from('warehouse_doc_edit_log')
      .insert(row as never)
    if (error) throw new Error(error.message)
  },

  async lichSu(docId: string): Promise<LichSuSua[]> {
    const { data, error } = await db()
      .from('warehouse_doc_edit_log')
      .select('id, edited_at, reason, summary, changes, nguoi:users(name, email)')
      .eq('doc_id', docId)
      .order('edited_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map((r) => {
      const u = (Array.isArray(r.nguoi) ? r.nguoi[0] : r.nguoi) as {
        name?: string | null
        email?: string | null
      } | null
      const c = r.changes as { loai?: unknown } | null
      return {
        id: r.id,
        loai: c && !Array.isArray(c) && c.loai === 'thong-tin' ? 'thong-tin' : 'so-luong',
        luc: r.edited_at,
        nguoi: u?.name ?? u?.email ?? null,
        ly_do: r.reason,
        tom_tat: r.summary,
      }
    })
  },
}
