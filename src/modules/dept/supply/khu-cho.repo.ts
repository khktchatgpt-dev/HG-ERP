import { db } from '@/server/db'
import {
  dongDonCua,
  khuChoTheoDong,
  refDongDon,
  truKhuCho,
  type DongSoKhoa,
  type SoDongDon,
} from '@/lib/po-khu-cho'

type Row = DongSoKhoa & { created_at?: string }

/**
 * Lượng đang ở KHU CHỜ theo dòng đơn — xem `lib/po-khu-cho`. Hai nguồn dòng sổ
 * blocked: gắn `po_line_id` (nhận / trả / đảo) và DCK mở khoá ghi dòng đơn ở
 * `ref_no`. Chia mẻ 300 id để URL PostgREST không quá dài.
 */
export async function khuChoCuaDong(lineIds: string[]): Promise<Map<string, number>> {
  const ids = [...new Set(lineIds.filter(Boolean))]
  const rows: Row[] = []
  for (let i = 0; i < ids.length; i += 300) {
    const lo = ids.slice(i, i + 300)
    const [a, b] = await Promise.all([
      db()
        .from('warehouse_movements')
        .select('po_line_id, ref_no, direction, qty')
        .in('po_line_id', lo)
        .eq('stock_status', 'blocked')
        .limit(10000),
      db()
        .from('warehouse_movements')
        .select('po_line_id, ref_no, direction, qty')
        .in('ref_no', lo.map(refDongDon))
        .is('po_line_id', null)
        .eq('stock_status', 'blocked')
        .limit(10000),
    ])
    if (a.error) throw new Error(a.error.message)
    if (b.error) throw new Error(b.error.message)
    rows.push(...((a.data ?? []) as Row[]), ...((b.data ?? []) as Row[]))
  }
  return khuChoTheoDong(rows)
}

/**
 * Áp khu chờ lên các dòng đọc từ `supply_po_line_status`. Dòng phải có `id`;
 * muốn qty_open đúng thì select kèm `qty_ordered, qty_received, closed_short_at`.
 */
export async function apKhuCho<T extends SoDongDon & { id: string }>(
  rows: T[],
): Promise<(T & { qty_khu_cho: number })[]> {
  if (rows.length === 0) return []
  const k = await khuChoCuaDong(rows.map((r) => r.id))
  return rows.map((r) => truKhuCho(r, k.get(r.id) ?? 0))
}

/**
 * Khu chờ theo dòng đơn của MỘT vật tư, dòng nhận khoá sớm nhất trước — nguồn
 * chia lượng mở khoá (`chiaMoKhoa`).
 */
export async function khuChoCuaVatTu(materialId: string): Promise<[string, number][]> {
  const { data, error } = await db()
    .from('warehouse_movements')
    .select('po_line_id, ref_no, direction, qty, created_at')
    .eq('material_id', materialId)
    .eq('stock_status', 'blocked')
    .or('po_line_id.not.is.null,ref_no.like.po_line:*')
    .order('created_at')
    .limit(5000)
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as Row[]
  const net = khuChoTheoDong(rows)
  const thuTu: string[] = []
  for (const r of rows) {
    const id = dongDonCua(r)
    if (id && !thuTu.includes(id)) thuTu.push(id)
  }
  return thuTu.filter((id) => net.has(id)).map((id) => [id, net.get(id)!])
}

/**
 * Hàng VÀO khu chờ theo phiếu nhập (trang một đơn của Kho, B2 07/12/2026): mỗi
 * phiếu nhận bao nhiêu của từng dòng vào sổ `blocked`. Lịch sử, không phải số
 * đang treo — số đang treo vẫn là `khuChoCuaDong`.
 */
export async function khuChoVaoTheoPhieu(
  lineIds: string[],
): Promise<Record<string, Record<string, number>>> {
  const ids = [...new Set(lineIds.filter(Boolean))]
  const out: Record<string, Record<string, number>> = {}
  for (let i = 0; i < ids.length; i += 300) {
    const { data, error } = await db()
      .from('warehouse_movements')
      .select('po_line_id, doc_id, qty')
      .in('po_line_id', ids.slice(i, i + 300))
      .eq('stock_status', 'blocked')
      .eq('direction', 'in')
      .not('doc_id', 'is', null)
      .limit(10000)
    if (error) throw new Error(error.message)
    for (const r of (data ?? []) as {
      po_line_id: string
      doc_id: string
      qty: unknown
    }[]) {
      const d = (out[r.doc_id] ??= {})
      d[r.po_line_id] = (d[r.po_line_id] ?? 0) + (Number(r.qty) || 0)
    }
  }
  return out
}
