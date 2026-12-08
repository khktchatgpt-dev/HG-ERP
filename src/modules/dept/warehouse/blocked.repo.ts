import { db } from '@/server/db'
import { theoLo } from '@/server/theo-lo'

/**
 * HÀNG MẮC (Đợt 3 §2.3) — lượng đang ở trạng thái KHOÁ.
 *
 * Màn này chỉ tồn tại được vì hàng không đạt NAY VÀO SỔ (0194). Trước đó nó
 * bị loại ngoài sổ: 200 cây nhôm sai hợp kim nằm thật ngoài sân mà không bảng
 * nào đếm được, không ai nhắc, và không ai chấm được chất lượng NCC.
 *
 * HAI NGUỒN, HAI VIỆC — cố ý:
 *   · LƯỢNG lấy từ view `v_warehouse_stock_by_bin` (số đúng, đã trừ mọi lần
 *     mở khoá / trả / huỷ).
 *   · CÂU CHUYỆN (lý do khoá, tuổi, phiếu gốc, NCC) lấy từ DÒNG NHẬP khoá
 *     gần nhất của mã đó.
 *
 * Không gộp làm một vì chúng trả lời hai câu khác nhau, và ghép nhầm thì ra
 * một con số cũ đi kèm một lý do mới.
 */

export type BlockedLot = {
  material_id: string
  material_code: string | null
  material_name: string | null
  material_unit: string | null
  bin_id: string | null
  bin_code: string | null
  /** Lượng CÒN đang khoá — từ view, không phải từ dòng nhập. */
  qty: number
  /** Lý do khoá nguyên văn, lấy từ ghi chú dòng nhập. Null = không ai ghi. */
  reason: string | null
  /** Lúc bị khoá — nền của cột TUỔI, lý do màn này tồn tại. */
  blocked_at: string | null
  doc_id: string | null
  doc_code: string | null
  po_line_id: string | null
  po_id: string | null
  po_code: string | null
  supplier_id: string | null
  supplier_name: string | null
}

function num(v: unknown): number {
  return Number(v ?? 0)
}

function one(v: unknown): Record<string, unknown> | null {
  const x = Array.isArray(v) ? v[0] : v
  return (x as Record<string, unknown> | null) ?? null
}

/*
 * ĐỌC HẾT, KHÔNG `.limit(N)` (08/12/2026). PostgREST trả tối đa 1.000 dòng một
 * lượt và IM LẶNG — `.limit(5000)` / `.limit(2000)` trước đây không nới được trần
 * đó. Hỏng nặng nhất ở ②: dòng xếp MỚI NHẤT trước nên phần bị cắt là dòng CŨ —
 * đúng những lô nằm lâu nhất, thứ cột Tuổi sinh ra để chỉ mặt, sẽ mất lý do và
 * ngày khoá. Ba truy vấn nay cũng NÉM khi DB lỗi thay vì trả màn rỗng câm.
 */
export async function blockedLots(): Promise<BlockedLot[]> {
  // ① Lượng còn khoá, theo (mã × khu). View gom theo (mã, khu, trạng thái) nên
  //    trong một trạng thái cặp (mã, khu) không trùng — xếp theo nó là trang ổn định.
  const rows: Record<string, unknown>[] = []
  for (let tu = 0; ; tu += 1000) {
    const { data, error } = await db()
      .from('v_warehouse_stock_by_bin')
      .select('material_id, bin_id, bin_code, qty')
      .eq('stock_status', 'blocked')
      .gt('qty', 0)
      .order('material_id')
      .order('bin_id')
      .range(tu, tu + 999)
    if (error) throw new Error(`blockedLots: ${error.message}`)
    const trang = (data as Record<string, unknown>[] | null) ?? []
    rows.push(...trang)
    if (trang.length < 1000) break
  }
  if (rows.length === 0) return []

  const matIds = [...new Set(rows.map((r) => r.material_id as string))]

  // ② Câu chuyện: dòng NHẬP khoá của các mã đó, mới nhất trước. `theoLo` chia lô
  //    id (bẫy độ dài URL) và đọc hết từng trang; một mã chỉ nằm trong một lô nên
  //    "lần đầu gặp là mới nhất" vẫn đúng sau khi nối các lô.
  const mv = await theoLo<Record<string, unknown>>(matIds, (lo) =>
    db()
      .from('warehouse_movements')
      .select(
        `material_id, note, created_at, doc_id, po_line_id,
         doc:warehouse_docs(code),
         po_line:supply_purchase_order_lines(po_id, po:supply_purchase_orders(code, supplier_id, supplier:supply_suppliers(name)))`,
      )
      .in('material_id', lo)
      .eq('direction', 'in')
      .eq('stock_status', 'blocked')
      .order('created_at', { ascending: false })
      .order('id'),
  )

  /** material_id → dòng khoá GẦN NHẤT (đã order desc nên lần đầu gặp là mới nhất). */
  const story = new Map<string, Record<string, unknown>>()
  for (const r of mv) {
    const id = r.material_id as string
    if (!story.has(id)) story.set(id, r)
  }

  // ③ Tên vật tư.
  const mats = await theoLo<{ id: string; code: string; name: string; unit: string }>(
    matIds,
    (lo) =>
      db()
        .from('warehouse_materials')
        .select('id, code, name, unit')
        .in('id', lo)
        .order('id'),
  )
  const matById = new Map(mats.map((m) => [m.id, m]))

  return rows.map((r) => {
    const id = r.material_id as string
    const m = matById.get(id)
    const s = story.get(id)
    const doc = s ? one(s.doc) : null
    const poLine = s ? one(s.po_line) : null
    const po = poLine ? one(poLine.po) : null
    const sup = po ? one(po.supplier) : null
    return {
      material_id: id,
      material_code: m?.code ?? null,
      material_name: m?.name ?? null,
      material_unit: m?.unit ?? null,
      bin_id: (r.bin_id as string | null) ?? null,
      bin_code: (r.bin_code as string | null) ?? null,
      qty: num(r.qty),
      reason: (s?.note as string | null) ?? null,
      blocked_at: (s?.created_at as string | null) ?? null,
      doc_id: (s?.doc_id as string | null) ?? null,
      doc_code: (doc?.code as string | null) ?? null,
      po_line_id: (s?.po_line_id as string | null) ?? null,
      po_id: (poLine?.po_id as string | null) ?? null,
      po_code: (po?.code as string | null) ?? null,
      supplier_id: (po?.supplier_id as string | null) ?? null,
      supplier_name: (sup?.name as string | null) ?? null,
    } satisfies BlockedLot
  })
}

/**
 * GỠ LƯỢT GHI VỪA RỒI của chính lời gọi này (06/12/2026) — dùng khi ghi xong
 * kiểm lại thấy rổ nguồn ÂM: một người khác vừa rút cùng lô giữa lúc mình kiểm
 * và lúc mình ghi (bấm trùng hai tab / hai người). Không có khoá DB, nên ghi
 * rồi kiểm lại, sai thì gỡ đúng phiếu mình vừa tạo — như rollback của giao dịch,
 * không phải sửa sổ: phiếu này chưa từng là trạng thái cuối mà ai đọc được.
 */
export async function goPhieuVuaGhi(docId: string): Promise<void> {
  const { error } = await db().from('warehouse_movements').delete().eq('doc_id', docId)
  if (error) throw new Error(error.message)
  const { error: e2 } = await db().from('warehouse_docs').delete().eq('id', docId)
  if (e2) throw new Error(e2.message)
}
