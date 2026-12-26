import { db } from '@/server/db'
import { docHetTheoId } from '@/server/doc-het'
import { tiLeChoBo, type LsxSplit } from '@/lib/po-lsx-split'
import { poLineAmount, type PriceBasis } from '@/lib/po-line'
import { docEventAt } from '@/lib/date-vn'
import { DAU_SUA_PHIEU, dieuChinhCua, suaLaiTu } from '@/lib/da-ve'
import { phieuCuaSuCo } from '@/lib/kho-lech-nhan'
import { apKhuCho } from './khu-cho.repo'

/**
 * Repo phần giao Kho ↔ Cung ứng: đọc PO đang mở để nhập theo đơn (FR-WMS-02)
 * + cập nhật trạng thái partial/received từ sổ kho (BR-08).
 * CRUD PO/NCC nằm ở pos.repo.ts / suppliers (supply.repo cùng module).
 */

export type OpenPo = {
  id: string
  code: string
  status: string
  supplier_name: string
  /** null = PO ngoài LSX (0076). */
  lsx_code: string | null
  /** Hẹn giao (đồng bộ theo đợt sớm nhất 0152) — trang Đơn NCC của Kho cần. */
  expected_at: string | null
}

export type PoLineStatus = {
  id: string
  po_id: string
  /** null = DÒNG TỰ DO (0134) — nghiệm thu ngoài sổ kho, không có movement. */
  material_id: string | null
  qty_ordered: number
  qty_received: number
  /** QC loại cộng dồn (BR-08 — đã tính trong qty_received). */
  qty_rejected: number
  /** Thiếu THẬT so với đặt (đối chiếu/in ấn) — GIỮ NGUYÊN nghĩa dù đã chốt thiếu. */
  qty_missing: number
  /**
   * Phần còn CHỜ VỀ (0154): = max(qty_missing, 0), riêng dòng ĐÃ CHỐT THIẾU = 0.
   * Mọi chỗ hỏi "còn chờ bao nhiêu" (trạng thái đơn, đề xuất mua, prefill PNK)
   * đọc cột này, KHÔNG đọc qty_missing.
   */
  qty_open: number
  /**
   * Đang ở KHU CHỜ (hỏng / sai / dư chờ Cung ứng quyết — 06/12/2026). ĐÃ TRỪ
   * khỏi qty_received / qty_missing / qty_open: hàng hỏng không tính là đã về,
   * NCC còn nợ phần đó. Hàng thật đang nằm trong kho = qty_received + qty_khu_cho.
   */
  qty_khu_cho: number
  /** Mốc Cung ứng chốt "phần thiếu không giao nữa" — null = dòng còn mở. */
  closed_short_at: string | null
  material_code: string
  material_name: string
  material_unit: string
  /** Dung sai nhận vượt % của vật tư (0156) — nuôi guard OVER_RECEIPT. */
  over_tolerance_pct: number
}

/** PO nhận hàng được: đã đặt trở đi, chưa về đủ / chưa huỷ. */
export const RECEIVABLE = [
  'approved',
  'ordered',
  'confirmed',
  'in_transit',
  'partial',
] as const

export const supplyRepo = {
  async listOpenPos(): Promise<OpenPo[]> {
    const { data } = await db()
      .from('supply_purchase_orders')
      .select(
        // FK đích danh — 0125 thêm bảng nối supply_po_extra_lsx nên embed
        // production_orders không hint là mơ hồ, PostgREST trả rỗng.
        'id, code, status, expected_at, supplier:supply_suppliers(name), lsx:production_orders!supply_purchase_orders_production_order_id_fkey(code)',
      )
      .in('status', [...RECEIVABLE])
      .order('created_at', { ascending: false })
      .limit(200)
    return ((data as Record<string, unknown>[] | null) ?? []).map((r) => {
      const sp = Array.isArray(r.supplier) ? r.supplier[0] : r.supplier
      const lx = Array.isArray(r.lsx) ? r.lsx[0] : r.lsx
      return {
        id: r.id as string,
        code: r.code as string,
        status: r.status as string,
        supplier_name: (sp as { name?: string } | null)?.name ?? '?',
        lsx_code: (lx as { code?: string } | null)?.code ?? null,
        expected_at: (r.expected_at as string | null) ?? null,
      }
    })
  },

  /**
   * Tiến độ VỀ KHO theo DÒNG cho cả trang đơn — 1 truy vấn gộp, không N+1.
   * Đếm dòng (xong = còn thiếu ≤ 0) chứ không cộng số lượng: 500 con + 3 kg là
   * con số vô nghĩa. Nuôi cột "Về kho x/y dòng" của màn theo dõi (0126).
   */
  async lineDoneByPoIds(
    ids: string[],
  ): Promise<Map<string, { done: number; total: number }>> {
    const out = new Map<string, { done: number; total: number }>()
    if (ids.length === 0) return out
    // qty_open (0154): dòng ĐÃ CHỐT THIẾU đếm là "xong" — không còn ai chờ nó về.
    type R = { id: string; po_id: string; qty_open: number }
    // Cột của VIEW luôn mang kiểu "có thể null" — id / po_id của dòng đơn thì không.
    const rows = await docHetTheoId(ids, (lo, from, to) =>
      db()
        .from('supply_po_line_status')
        .select('id, po_id, qty_ordered, qty_received, qty_open, closed_short_at')
        .in('po_id', lo)
        .order('id')
        .range(from, to),
    )
    for (const r of await apKhuCho(rows as R[])) {
      const cur = out.get(r.po_id) ?? { done: 0, total: 0 }
      cur.total++
      if (Number(r.qty_open ?? 0) <= 0) cur.done++
      out.set(r.po_id, cur)
    }
    return out
  },

  /**
   * Mã LSX PHỤ (0125 — đơn mua chung) theo đơn: trang Đơn NCC của Kho nhóm
   * theo LSX phải thấy đơn mua hộ ở MỌI lệnh nó phục vụ, không riêng lệnh chính.
   */
  async extraLsxCodesByPoIds(poIds: string[]): Promise<Map<string, string[]>> {
    const out = new Map<string, string[]>()
    if (poIds.length === 0) return out
    const { data } = await db()
      .from('supply_po_extra_lsx')
      .select('po_id, lsx:production_orders(code)')
      .in('po_id', poIds)
    for (const r of (data ?? []) as {
      po_id: string
      lsx: { code: string } | { code: string }[] | null
    }[]) {
      const lx = Array.isArray(r.lsx) ? r.lsx[0] : r.lsx
      if (!lx?.code) continue
      out.set(r.po_id, [...(out.get(r.po_id) ?? []), lx.code])
    }
    return out
  },

  /** PO chứa các dòng này (K1 phiếu đảo: từ movements lần về đơn để refresh). */
  async poIdsByLineIds(lineIds: string[]): Promise<string[]> {
    if (lineIds.length === 0) return []
    const { data } = await db()
      .from('supply_purchase_order_lines')
      .select('po_id')
      .in('id', lineIds)
    return [...new Set(((data ?? []) as { po_id: string }[]).map((r) => r.po_id))]
  },

  /** Đơn chứa các dòng đơn này (không trùng). */
  async poIdsOfLines(lineIds: string[]): Promise<string[]> {
    if (lineIds.length === 0) return []
    const { data, error } = await db()
      .from('supply_purchase_order_lines')
      .select('po_id')
      .in('id', lineIds)
    if (error) throw new Error(error.message)
    return [...new Set(((data ?? []) as { po_id: string }[]).map((r) => r.po_id))]
  },

  /** Dòng PO + đã nhận/còn thiếu — từ view supply_po_line_status (BR-08). */
  async lineStatus(poId: string): Promise<PoLineStatus[]> {
    const { data } = await db()
      .from('supply_po_line_status')
      .select(
        'id, po_id, material_id, qty_ordered, qty_received, qty_rejected, qty_missing, qty_open, closed_short_at',
      )
      .eq('po_id', poId)
      .order('sort_order')
    const lines = await apKhuCho(
      (data ?? []) as Omit<
        PoLineStatus,
        | 'material_code'
        | 'material_name'
        | 'material_unit'
        | 'qty_khu_cho'
        | 'over_tolerance_pct'
      >[],
    )
    if (lines.length === 0) return []

    // Dòng tự do (material_id null) không có gì để tra trong danh mục.
    const ids = [
      ...new Set(lines.map((l) => l.material_id).filter((x): x is string => x != null)),
    ]
    const { data: mats } = await db()
      .from('warehouse_materials')
      .select('id, code, name, unit, over_tolerance_pct')
      .in('id', ids)
    type M = {
      id: string
      code: string
      name: string
      unit: string
      over_tolerance_pct: number | null
    }
    const byId = new Map(((mats ?? []) as M[]).map((m) => [m.id, m]))
    return lines.map((l) => {
      const m = l.material_id ? byId.get(l.material_id) : undefined
      return {
        ...l,
        qty_ordered: Number(l.qty_ordered ?? 0),
        qty_received: Number(l.qty_received ?? 0),
        qty_rejected: Number(l.qty_rejected ?? 0),
        qty_missing: Number(l.qty_missing ?? 0),
        qty_open: Number(l.qty_open ?? 0),
        material_code: m?.code ?? '?',
        material_name: m?.name ?? '?',
        material_unit: m?.unit ?? '',
        over_tolerance_pct: Number(m?.over_tolerance_pct ?? 0),
      }
    })
  },

  /**
   * Tính lại trạng thái PO sau khi nhập kho / TRẢ HÀNG NCC (0080) / CHỐT THIẾU
   * (0154): mọi dòng qty_open ≤ 0 → received, ngược lại partial (view là nguồn
   * đối chiếu — §7). Dùng qty_open chứ không qty_missing: dòng Cung ứng đã chốt
   * "phần thiếu không giao nữa" coi như xong — không thì đơn kẹt 'partial'
   * vĩnh viễn chờ thứ không bao giờ về.
   * 'received' nằm trong danh sách cập nhật để phiếu trả kéo PO quay lại
   * partial (NCC giao bù); vẫn không đè cancelled/pending_approval.
   */
  async refreshStatusFromReceipts(poId: string): Promise<'partial' | 'received' | null> {
    const lines = await this.lineStatus(poId)
    /*
     * Sổ kho chỉ quyết theo DÒNG VẬT TƯ KHO. Dòng tự do (material_id null —
     * gỗ/gia công 0134) nghiệm thu ngoài sổ, không bao giờ có movement: tính cả
     * chúng thì đơn hỗn hợp không bao giờ đạt "về đủ" (kẹt 'partial' vĩnh viễn,
     * trong khi nút nghiệm thu tay lại bị chặn vì đơn "còn dòng vật tư kho").
     * Đơn TOÀN dòng tự do → null: trạng thái do người nghiệm thu quyết, không
     * phải sổ kho.
     */
    const stockLines = lines.filter((l) => l.material_id != null)
    if (stockLines.length === 0) return null
    /*
     * CHƯA VỀ GÌ (đảo hết phiếu nhập — 05/12/2026): sổ kho không còn hàng nào
     * của đơn thì 'partial' là nói dối. Đơn đang 'partial' hoặc 'received' (đã về đủ rồi đảo hết) lùi về 'confirmed'
     * (NCC đã xác nhận, chờ giao) để lại hạ về nháp / sửa dòng / huỷ được như
     * trước khi nhận; trạng thái khác giữ nguyên (không đoán).
     */
    // Hàng chỉ nằm ở khu chờ vẫn là NCC ĐÃ GIAO tới (đơn "đang về", không lùi về chờ giao).
    const veGi = stockLines.some(
      (l) => l.qty_received > 0 || l.qty_rejected > 0 || l.qty_khu_cho > 0,
    )
    if (!veGi) {
      const { error } = await db()
        .from('supply_purchase_orders')
        .update({ status: 'confirmed' })
        .eq('id', poId)
        .in('status', ['partial', 'received'])
      if (error) throw new Error(error.message)
      return null
    }
    const done = stockLines.every((l) => l.qty_open <= 0)
    const status = done ? 'received' : 'partial'
    const { error } = await db()
      .from('supply_purchase_orders')
      .update({ status })
      .eq('id', poId)
      .in('status', [...RECEIVABLE, 'received'])
    if (error) throw new Error(error.message)
    return status
  },

  /**
   * PHIẾU KHO của một đơn (timeline GĐ3 plan-po-giao-nhan): gom movements gắn
   * dòng đơn theo doc — mỗi phiếu một mốc "PNK-… nhận 98 / PXK-… trả 5".
   * direction out + po_line = phiếu TRẢ NCC (0080).
   */
  /**
   * ĐÃ VỀ THEO ĐỢT, phần CÓ CHỨNG TỪ (0153): PNK nối `shipment_id` → cộng
   * movement theo (đợt × dòng đơn). Đây là số THẬT; phiếu không nối đợt (giao
   * đột xuất, đơn trước 0152) không có ở đây — tầng hiển thị suy diễn nốt.
   * Cộng cả qty_rejected: "NCC đã chở tới" gồm cả phần QC loại, cùng cách đếm
   * với logic tự chuyển đợt sang 'received' ở stock.service.
   */
  async receiptsByShipment(poId: string): Promise<Map<string, Map<string, number>>> {
    /*
      Lọc theo ĐỢT CỦA ĐƠN NÀY ngay trong truy vấn (27/09/2026). Bản cũ lấy mọi
      phiếu nhập nối đợt của CẢ HỆ THỐNG với `.limit(2000)` rồi mới lọc theo đơn
      — khi tổng số dòng vượt 2000, đợt của đơn mới hơn rơi khỏi cửa sổ IM LẶNG
      và "đợt này về mấy" ra 0.
    */
    const { data: ships } = await db()
      .from('supply_po_shipments')
      .select('id')
      .eq('po_id', poId)
    const shipIds = new Set(((ships ?? []) as { id: string }[]).map((r) => r.id))
    const out = new Map<string, Map<string, number>>()
    if (shipIds.size === 0) return out
    const { data, error } = await db()
      .from('warehouse_movements')
      .select(
        'po_line_id, qty, qty_rejected, direction, doc:warehouse_docs!inner(shipment_id, kind)',
      )
      .eq('doc.kind', 'receipt')
      .in('doc.shipment_id', [...shipIds])
      .not('po_line_id', 'is', null)
    if (error) throw new Error(error.message)
    type R = {
      po_line_id: string
      qty: number
      qty_rejected: number | null
      direction: 'in' | 'out'
      doc: { shipment_id: string | null } | { shipment_id: string | null }[] | null
    }
    for (const r of (data ?? []) as R[]) {
      if (r.direction !== 'in') continue
      const doc = Array.isArray(r.doc) ? r.doc[0] : r.doc
      const sid = doc?.shipment_id
      if (!sid || !shipIds.has(sid)) continue
      const per = out.get(sid) ?? new Map<string, number>()
      per.set(
        r.po_line_id,
        (per.get(r.po_line_id) ?? 0) + Number(r.qty) + Number(r.qty_rejected ?? 0),
      )
      out.set(sid, per)
    }
    return out
  },

  /**
   * Phiếu kho của một đơn. `at` = NGÀY CHỨNG TỪ (`doc_date` — ngày hàng về thật),
   * `entered_at` = lúc ghi vào máy. Kho hay nhập máy trễ ("hàng về chiều tối,
   * sáng sau mới nhập"; đơn Visa/Kim Phát về 27/09 nhập 30/09) — trước đây chip
   * "Về đủ" và dòng thời gian lấy giờ ghi sổ nên báo sai ngày hàng về.
   */
  async docsByPo(poId: string): Promise<
    {
      doc_id: string
      code: string
      /** `reversal` = phiếu ĐẢO một phiếu khác (xuất ngược) — KHÔNG phải trả NCC. */
      kind: 'receipt' | 'return' | 'reversal' | 'adjustment'
      qty_total: number
      /**
       * ĐVT của các dòng phiếu. Nhiều hơn một thì qty_total là phép cộng VÔ NGHĨA
       * (kg + cái + cây) — màn không bày tổng mà nói số ĐVT (06/12/2026).
       */
      units: string[]
      at: string
      entered_at: string
      /** Phiếu đảo: mã phiếu bị nó đảo. */
      reversal_of: string | null
      /** Phiếu đã bị đảo: mã phiếu đảo nó — số trên phiếu này không còn hiệu lực. */
      reversed_by: string | null
      /** Phiếu nhập lập lại để sửa phiếu nào ("Sửa lại PNK-…"). */
      fix_of: string | null
      /** `adjustment`: điều chỉnh chênh lệch của phiếu nào (C). `qty_total` CÓ DẤU (− = trừ). */
      adjust_of: string | null
      /** Phiếu ĐẢO trong hộp "Sửa phiếu" (A) — chờ lập lại phiếu nhập mới thay nó. */
      for_fix: boolean
      /** Người ghi phiếu (B5 "Kho đã nhận", 06/12/2026). */
      nguoi_lap: string | null
      /** Số phiếu giao / hoá đơn NCC Kho ghi lúc nhận. */
      so_ncc: string | null
    }[]
  > {
    const { data: lineRows } = await db()
      .from('supply_purchase_order_lines')
      .select('id')
      .eq('po_id', poId)
    const lineIds = ((lineRows ?? []) as { id: string }[]).map((r) => r.id)
    if (lineIds.length === 0) return []
    const COT =
      'doc_id, direction, qty, qty_rejected, created_at, material:warehouse_materials(unit), doc:warehouse_docs(code, doc_date, note, reason, reversal_of_doc_id, supplier_doc_no, actor:users!warehouse_docs_created_by_fkey(name))'
    const { data: theoDong } = await db()
      .from('warehouse_movements')
      .select(COT)
      .in('po_line_id', lineIds)
      .not('doc_id', 'is', null)
      .limit(2000)
    /*
      Phiếu theo đơn CHỈ có mã ngoài đơn (B2, 06/12/2026) không có dòng sổ gắn
      dòng đơn — tìm qua sự cố ngoài đơn của đơn (câu mở đầu bằng mã phiếu), kèm
      phiếu đảo của chúng. Phiếu đã có dòng đơn thì đã nằm ở trên, không cộng lại.
    */
    const daCo = new Set(((theoDong ?? []) as { doc_id: string }[]).map((r) => r.doc_id))
    const { data: suCoNgoai } = await db()
      .from('supply_po_issues')
      .select('description')
      .eq('po_id', poId)
      .like('description', '[%] Mã ngoài đơn %')
    const maNgoai = [
      ...new Set(
        ((suCoNgoai ?? []) as { description: string }[])
          .map((i) => phieuCuaSuCo(i.description))
          .filter((c): c is string => !!c),
      ),
    ]
    let ngoaiDon: unknown[] = []
    if (maNgoai.length > 0) {
      const { data: goc } = await db()
        .from('warehouse_docs')
        .select('id')
        .in('code', maNgoai)
      const gocIds = ((goc ?? []) as { id: string }[]).map((d) => d.id)
      const { data: dao } = gocIds.length
        ? await db().from('warehouse_docs').select('id').in('reversal_of_doc_id', gocIds)
        : { data: [] }
      const ids = [
        ...gocIds,
        ...((dao ?? []) as { id: string }[]).map((d) => d.id),
      ].filter((id) => !daCo.has(id))
      if (ids.length > 0) {
        const { data: mv } = await db()
          .from('warehouse_movements')
          .select(COT)
          .in('doc_id', ids)
          .limit(500)
        ngoaiDon = mv ?? []
      }
    }
    const data = [...(theoDong ?? []), ...ngoaiDon]
    type Doc = {
      code: string
      doc_date: string | null
      note: string | null
      reason: string | null
      reversal_of_doc_id: string | null
      supplier_doc_no: string | null
      actor: { name: string | null } | { name: string | null }[] | null
    }
    type R = {
      doc_id: string
      direction: 'in' | 'out'
      qty: unknown
      qty_rejected: unknown
      created_at: string
      material: { unit: string | null } | { unit: string | null }[] | null
      doc: Doc | Doc[] | null
    }
    const byDoc = new Map<
      string,
      {
        doc_id: string
        code: string
        kind: 'receipt' | 'return' | 'reversal' | 'adjustment'
        qty_total: number
        units: string[]
        doc_date: string | null
        entered_at: string
        reversal_of_id: string | null
        fix_of: string | null
        adjust_of: string | null
        for_fix: boolean
        nguoi_lap: string | null
        so_ncc: string | null
      }
    >()
    for (const r of (data ?? []) as unknown as R[]) {
      const d = Array.isArray(r.doc) ? r.doc[0] : r.doc
      const adjustOf = dieuChinhCua(d?.note)
      const cur = byDoc.get(r.doc_id) ?? {
        doc_id: r.doc_id,
        code: d?.code ?? '?',
        kind: d?.reversal_of_doc_id
          ? ('reversal' as const)
          : adjustOf
            ? ('adjustment' as const)
            : r.direction === 'in'
              ? ('receipt' as const)
              : ('return' as const),
        qty_total: 0,
        units: [] as string[],
        doc_date: d?.doc_date ?? null,
        entered_at: r.created_at,
        reversal_of_id: d?.reversal_of_doc_id ?? null,
        fix_of: suaLaiTu(d?.note),
        adjust_of: adjustOf,
        for_fix: !!d?.reversal_of_doc_id && !!d?.reason?.includes(DAU_SUA_PHIEU),
        nguoi_lap: (Array.isArray(d?.actor) ? d?.actor[0] : d?.actor)?.name ?? null,
        so_ncc: d?.supplier_doc_no?.trim() || null,
      }
      // "Đã nhận" cùng công thức BR-08: đạt + QC loại (NCC đã giao số đó).
      // Phiếu điều chỉnh mang DẤU — "−270" mới nói đúng là trừ bớt số đã nhận.
      cur.qty_total +=
        r.direction === 'in'
          ? Number(r.qty ?? 0) + Number(r.qty_rejected ?? 0)
          : adjustOf
            ? -Number(r.qty ?? 0)
            : Number(r.qty ?? 0)
      const dvt = (Array.isArray(r.material) ? r.material[0] : r.material)?.unit?.trim()
      if (dvt && !cur.units.includes(dvt)) cur.units.push(dvt)
      if (r.created_at < cur.entered_at) cur.entered_at = r.created_at
      byDoc.set(r.doc_id, cur)
    }
    // Phiếu đảo nằm cùng dòng đơn với phiếu gốc nên có sẵn trong `byDoc` — nối hai chiều.
    const reversedBy = new Map<string, string>()
    for (const x of byDoc.values())
      if (x.reversal_of_id) reversedBy.set(x.reversal_of_id, x.code)
    return [...byDoc.values()]
      .map(({ doc_date, reversal_of_id, ...x }) => ({
        ...x,
        at: docEventAt(doc_date, x.entered_at),
        reversal_of: reversal_of_id ? (byDoc.get(reversal_of_id)?.code ?? null) : null,
        reversed_by: reversedBy.get(x.doc_id) ?? null,
      }))
      .sort(
        (a, b) => a.at.localeCompare(b.at) || a.entered_at.localeCompare(b.entered_at),
      )
  },

  /** Ảnh phiếu giao NCC đính vào đơn (B4/B5, 06/12/2026) — tên tệp mở đầu mã phiếu nhập. */
  async anhPhieuGiao(poId: string): Promise<{ id: string; filename: string }[]> {
    const { data } = await db()
      .from('files')
      .select('id, filename')
      .eq('purchase_order_id', poId)
      .eq('doc_type', 'delivery_note')
      .is('deleted_at', null)
      .order('created_at')
      .limit(200)
    return (data ?? []) as { id: string; filename: string }[]
  },

  /**
   * KPI GIAO HÀNG của một NCC (P5.2) — tự tính từ lịch sử, thay chấm tay.
   * Toàn bộ là ĐẾM đơn/dòng, KHÔNG cộng số lượng chéo đơn vị (500 con + 3 kg
   * là con số vô nghĩa — nguyên tắc sẵn của dự án):
   *   - đúng hẹn: đơn received có hẹn giao mà ngày NHẬN CUỐI ≤ hẹn.
   *   - QC loại / chốt thiếu: đếm DÒNG từng dính.
   *   - trả hàng: đếm ĐƠN có phiếu trả (movement out gắn dòng đơn).
   */
  async supplierDeliveryKpis(supplierId: string): Promise<{
    po_total: number
    po_received: number
    po_with_expected: number
    po_on_time: number
    po_returned: number
    lines_total: number
    lines_rejected: number
    lines_closed_short: number
  }> {
    const { data: pos } = await db()
      .from('supply_purchase_orders')
      .select('id, status, expected_at')
      .eq('supplier_id', supplierId)
      // Đơn ĐÃ THÀNH cam kết với NCC — nháp/chờ duyệt/huỷ không đo được NCC.
      .in('status', [...RECEIVABLE, 'received'])
      .limit(1000)
    type P = { id: string; status: string; expected_at: string | null }
    const poRows = (pos ?? []) as P[] satisfies P[]
    const out = {
      po_total: poRows.length,
      po_received: poRows.filter((p) => p.status === 'received').length,
      po_with_expected: 0,
      po_on_time: 0,
      po_returned: 0,
      lines_total: 0,
      lines_rejected: 0,
      lines_closed_short: 0,
    }
    if (poRows.length === 0) return out

    const { data: lines } = await db()
      .from('supply_po_line_status')
      .select('id, po_id, qty_rejected, closed_short_at, last_received_at')
      .in(
        'po_id',
        poRows.map((p) => p.id),
      )
      .limit(10000)
    type L = {
      id: string
      po_id: string
      qty_rejected: unknown
      closed_short_at: string | null
      last_received_at: string | null
    }
    const lineRows = (lines ?? []) as L[] satisfies L[]
    out.lines_total = lineRows.length
    out.lines_rejected = lineRows.filter((l) => Number(l.qty_rejected ?? 0) > 0).length
    out.lines_closed_short = lineRows.filter((l) => l.closed_short_at != null).length

    // Đúng hẹn: ngày nhận CUỐI của đơn (max last_received_at các dòng) ≤ hẹn giao.
    const lastByPo = new Map<string, string>()
    for (const l of lineRows) {
      if (!l.last_received_at) continue
      const cur = lastByPo.get(l.po_id)
      if (!cur || l.last_received_at > cur) lastByPo.set(l.po_id, l.last_received_at)
    }
    for (const p of poRows) {
      if (p.status !== 'received' || !p.expected_at) continue
      const last = lastByPo.get(p.id)
      if (!last) continue // received tay (dòng tự do) — không có mốc sổ kho, bỏ khỏi mẫu số
      out.po_with_expected++
      if (last.slice(0, 10) <= p.expected_at.slice(0, 10)) out.po_on_time++
    }

    // Trả hàng: đơn có movement OUT gắn dòng đơn (phiếu trả 0080).
    if (lineRows.length > 0) {
      const lineToPo = new Map(lineRows.map((l) => [l.id, l.po_id]))
      const { data: returns } = await db()
        .from('warehouse_movements')
        .select('po_line_id')
        .eq('direction', 'out')
        .in('po_line_id', [...lineToPo.keys()])
        .limit(5000)
      const poWithReturn = new Set<string>()
      for (const r of (returns ?? []) as { po_line_id: string }[]) {
        const poId = lineToPo.get(r.po_line_id)
        if (poId) poWithReturn.add(poId)
      }
      out.po_returned = poWithReturn.size
    }
    return out
  },

  /**
   * PO trả hàng NCC được (⑤): đã có hàng về — partial hoặc received.
   * Kèm tên NCC để phiếu xuất trả ghi đúng người nhận (mẫu 02-VT).
   */
  async listReturnablePos(): Promise<
    { id: string; code: string; status: string; supplier_name: string }[]
  > {
    const { data } = await db()
      .from('supply_purchase_orders')
      .select('id, code, status, supplier:supply_suppliers(name)')
      .in('status', ['partial', 'received'])
      .order('created_at', { ascending: false })
      .limit(200)
    return ((data as Record<string, unknown>[] | null) ?? []).map((r) => {
      const sp = Array.isArray(r.supplier) ? r.supplier[0] : r.supplier
      return {
        id: r.id as string,
        code: r.code as string,
        status: r.status as string,
        supplier_name: (sp as { name?: string } | null)?.name ?? '?',
      }
    })
  },

  /**
   * Đã đặt / chờ duyệt của MỘT BỘ LSX gộp theo vật tư (đề xuất mua §P1, Cách 2):
   *  - ordered = Σ còn CHỜ VỀ (qty_open — 0154, dòng chốt thiếu không đếm) của
   *    PO ĐÃ DUYỆT (RECEIVABLE). Không dùng qty_ordered để khỏi đếm trùng phần
   *    đã về — hàng đã về nằm trong tồn (on_hand) rồi.
   *  - pending = Σ qty_ordered của PO còn chờ GĐ duyệt (chỉ cảnh báo, không trừ).
   * `excludePoId` = PO đang sửa (không tự đếm chính nó).
   *
   * NHẬN CẢ BỘ LỆNH và dedupe theo PO — hai lý do, đều là lỗi thật nếu làm khác:
   *  1. ĐƠN MUA CHUNG (0125): đơn của lệnh A có mua hộ lệnh B (bảng nối
   *     supply_po_extra_lsx). Bản cũ chỉ nhìn cột production_order_id nên khi
   *     lập đơn riêng cho B không thấy phần đã được mua hộ → đề xuất ĐẶT TRÙNG
   *     thứ đã đặt rồi.
   *  2. Gọi từng lệnh rồi CỘNG các map (cách cũ của route needs) sẽ đếm đơn gộp
   *     HAI lần khi cả A lẫn B cùng nằm trong bộ đang tính.
   *
   * ĐƠN GỘP NHIỀU LỆNH (10/10/2026): mỗi dòng chỉ đếm PHẦN của bộ đang tính
   * (`tiLeChoBo` — theo phần chia 0185; dòng chưa chia thuộc lệnh chính). Bản
   * trước đếm TRỌN dòng cho mọi lệnh của đơn: bảng kê lệnh 09 thấy "đã đặt
   * 1.350" trong khi 800 trong đó là của lệnh 08 — lệnh 09 bị báo đủ mà thiếu.
   */
  async orderedPendingByLsxSet(
    productionOrderIds: string[],
    excludePoId?: string | null,
  ): Promise<Map<string, { ordered: number; pending: number }>> {
    const out = new Map<string, { ordered: number; pending: number }>()
    if (productionOrderIds.length === 0) return out
    type P = { id: string; status: string; production_order_id: string | null }
    const [main, extra] = await Promise.all([
      db()
        .from('supply_purchase_orders')
        .select('id, status, production_order_id')
        .in('production_order_id', productionOrderIds),
      db()
        .from('supply_po_extra_lsx')
        .select('po:supply_purchase_orders!inner(id, status, production_order_id)')
        .in('production_order_id', productionOrderIds),
    ])
    const pos = new Map<string, P>()
    const take = (p: P | null | undefined) => {
      if (!p || pos.has(p.id)) return
      if (excludePoId && p.id === excludePoId) return
      pos.set(p.id, p)
    }
    for (const p of (main.data as P[] | null) ?? []) take(p)
    for (const r of (extra.data as { po: P | P[] | null }[] | null) ?? []) {
      take(Array.isArray(r.po) ? r.po[0] : r.po)
    }
    const committed = [...pos.values()].filter((p) => (RECEIVABLE as readonly string[]).includes(p.status)).map((p) => p.id) // prettier-ignore
    const pending = [...pos.values()].filter((p) => p.status === 'pending_approval').map((p) => p.id) // prettier-ignore
    const ids = [...committed, ...pending]
    if (ids.length === 0) return out

    // Bộ lệnh ĐẦY ĐỦ của từng đơn + phần chia từng dòng — để biết bao nhiêu
    // của dòng thuộc về bộ đang tính.
    const [allExtra, splitRes, statusRes, pendRes] = await Promise.all([
      db()
        .from('supply_po_extra_lsx')
        .select('po_id, production_order_id')
        .in('po_id', ids),
      db()
        .from('supply_po_line_lsx')
        .select(
          'line_id, production_order_id, qty, line:supply_purchase_order_lines!inner(po_id)',
        )
        .in('line.po_id', ids),
      committed.length
        ? db().from('supply_po_line_status').select('id, po_id, material_id, qty_ordered, qty_received, qty_open, closed_short_at').in('po_id', committed) // prettier-ignore
        : Promise.resolve({ data: [] }),
      pending.length
        ? db().from('supply_purchase_order_lines').select('id, po_id, material_id, qty_ordered').in('po_id', pending) // prettier-ignore
        : Promise.resolve({ data: [] }),
    ])
    const lsxOfPo = new Map<string, string[]>()
    for (const p of pos.values()) lsxOfPo.set(p.id, p.production_order_id ? [p.production_order_id] : []) // prettier-ignore
    for (const e of (allExtra.data as
      { po_id: string; production_order_id: string }[] | null) ?? []) {
      lsxOfPo.get(e.po_id)?.push(e.production_order_id)
    }
    const splits = new Map<string, LsxSplit[]>()
    for (const r of (splitRes.data as
      { line_id: string; production_order_id: string; qty: number }[] | null) ?? []) {
      const cur = splits.get(r.line_id) ?? []
      cur.push({ production_order_id: r.production_order_id, qty: Number(r.qty) || 0 })
      splits.set(r.line_id, cur)
    }
    const share = (lineId: string, poId: string, qtyOrdered: number) =>
      tiLeChoBo(
        { qty_ordered: qtyOrdered, main_lsx_id: pos.get(poId)?.production_order_id ?? null, allocations: splits.get(lineId) }, // prettier-ignore
        lsxOfPo.get(poId) ?? [],
        productionOrderIds,
      )
    const bump = (mid: string, k: 'ordered' | 'pending', v: number) => {
      if (!(v > 0)) return
      const e = out.get(mid) ?? { ordered: 0, pending: 0 }
      e[k] += v
      out.set(mid, e)
    }
    // qty_open (0154): dòng đã CHỐT THIẾU không còn "đang đặt" — phần NCC bỏ phải
    // được đề xuất mua lại chỗ khác, không để số ảo đè lên suggest.
    type St = { id: string; po_id: string; material_id: string; qty_ordered: number; qty_open: number } // prettier-ignore
    for (const r of await apKhuCho((statusRes.data as St[] | null) ?? [])) {
      const open = Math.max(Number(r.qty_open) || 0, 0)
      bump(
        r.material_id,
        'ordered',
        open * share(r.id, r.po_id, Number(r.qty_ordered) || 0),
      )
    }
    type Pl = { id: string; po_id: string; material_id: string; qty_ordered: number }
    for (const r of (pendRes.data as Pl[] | null) ?? []) {
      const q = Number(r.qty_ordered) || 0
      bump(r.material_id, 'pending', q * share(r.id, r.po_id, q))
    }
    return out
  },

  /**
   * Đã đặt / chờ duyệt trên MỌI PO đang mở (cả theo LSX lẫn ngoài LSX) — gộp
   * theo vật tư. Nguồn "vị thế tồn" cho mua bù tồn (nghiệp vụ ①): ordered =
   * Σ qty_open của PO đã duyệt (0154 — dòng chốt thiếu không đếm); pending =
   * Σ qty_ordered PO chờ duyệt (cảnh báo).
   */
  async orderedPendingAll(): Promise<Map<string, { ordered: number; pending: number }>> {
    const out = new Map<string, { ordered: number; pending: number }>()
    const { data: pos } = await db()
      .from('supply_purchase_orders')
      .select('id, status')
      .in('status', [...RECEIVABLE, 'pending_approval'])
      .limit(2000)
    const committed: string[] = []
    const pending: string[] = []
    for (const p of (pos as { id: string; status: string }[] | null) ?? []) {
      if (p.status === 'pending_approval') pending.push(p.id)
      else committed.push(p.id)
    }
    const bump = (mid: string, k: 'ordered' | 'pending', v: number) => {
      const e = out.get(mid) ?? { ordered: 0, pending: 0 }
      e[k] += v
      out.set(mid, e)
    }
    if (committed.length > 0) {
      // qty_open (0154): dòng đã CHỐT THIẾU không còn "đang đặt" — phần NCC bỏ
      // phải được đề xuất mua lại chỗ khác, không để số ảo đè lên suggest.
      const { data } = await db()
        .from('supply_po_line_status')
        .select('id, material_id, qty_ordered, qty_received, qty_open, closed_short_at')
        .in('po_id', committed)
      type R = { id: string; material_id: string; qty_open: number }
      for (const r of await apKhuCho((data as R[] | null) ?? [])) {
        bump(r.material_id, 'ordered', Math.max(Number(r.qty_open) || 0, 0))
      }
    }
    if (pending.length > 0) {
      const { data } = await db()
        .from('supply_purchase_order_lines')
        .select('material_id, qty_ordered')
        .in('po_id', pending)
      for (const r of (data as { material_id: string; qty_ordered: number }[] | null) ??
        []) {
        bump(r.material_id, 'pending', Number(r.qty_ordered) || 0)
      }
    }
    return out
  },

  /**
   * ĐANG VỀ theo vật tư — như `orderedPendingAll` nhưng KÈM ngày về sớm nhất
   * và đơn tương ứng, cho màn "Kho & tồn" của Cung ứng (02/09/2026).
   *
   * Người mua nhìn "đã đặt 500" mà không biết BAO GIỜ về thì vẫn phải mở từng
   * đơn ra tra — nên số lượng và ngày phải đi cùng nhau trên một dòng. Ngày lấy
   * là `expected_at` SỚM NHẤT trong các đơn còn mở của mã đó: đó là mốc quyết
   * định "có kịp không", đơn về sau không cứu được deadline gần.
   *
   * Đơn CHƯA HẸN NGÀY (`expected_at` null) vẫn tính vào `ordered` nhưng không
   * cho ngày — cố tình để trống thay vì đẩy xuống cuối: người mua phải thấy
   * "đã đặt mà chưa có ngày" là một trạng thái, không phải dữ liệu thiếu.
   *
   * `materialIds` rỗng = mọi vật tư (dùng cho KPI); có danh sách thì lọc luôn
   * ở SQL để trang chỉ kéo phần mình hiện.
   */
  async openOrderInfoByMaterial(
    materialIds?: string[],
    /** Bỏ qua đơn này (đơn đang sửa không là hàng đang về của chính nó). */
    truPoId?: string,
  ): Promise<
    Map<
      string,
      {
        ordered: number
        pending: number
        eta: string | null
        po_code: string | null
        po_id: string | null
        po_count: number
      }
    >
  > {
    type Info = {
      ordered: number
      pending: number
      eta: string | null
      po_code: string | null
      po_id: string | null
      po_count: number
    }
    const out = new Map<string, Info>()
    if (materialIds && materialIds.length === 0) return out

    const { data: pos } = await db()
      .from('supply_purchase_orders')
      .select('id, code, status, expected_at')
      .in('status', [...RECEIVABLE, 'pending_approval'])
      .limit(2000)
    type Po = { id: string; code: string; status: string; expected_at: string | null }
    const poById = new Map(
      ((pos as Po[] | null) ?? []).filter((p) => p.id !== truPoId).map((p) => [p.id, p]),
    )
    const committed = [...poById.values()]
      .filter((p) => p.status !== 'pending_approval')
      .map((p) => p.id)
    const pending = [...poById.values()]
      .filter((p) => p.status === 'pending_approval')
      .map((p) => p.id)

    const seenPo = new Map<string, Set<string>>()
    const touch = (mid: string): Info => {
      const e = out.get(mid) ?? {
        ordered: 0,
        pending: 0,
        eta: null,
        po_code: null,
        po_id: null,
        po_count: 0,
      }
      out.set(mid, e)
      return e
    }
    const countPo = (mid: string, poId: string) => {
      const s = seenPo.get(mid) ?? new Set<string>()
      s.add(poId)
      seenPo.set(mid, s)
    }

    if (committed.length > 0) {
      let q = db()
        .from('supply_po_line_status')
        .select(
          'id, material_id, po_id, qty_ordered, qty_received, qty_open, closed_short_at',
        )
        .in('po_id', committed.slice(0, 400))
      if (materialIds) q = q.in('material_id', materialIds)
      const { data } = await q.limit(10000)
      type R = { id: string; material_id: string | null; po_id: string; qty_open: number }
      for (const r of await apKhuCho((data as R[] | null) ?? [])) {
        if (!r.material_id) continue // dòng tự do (gõ tay) không gắn mã nào
        const open = Math.max(Number(r.qty_open) || 0, 0)
        if (open <= 0) continue // đã về đủ / đã chốt thiếu — không còn đang về
        const e = touch(r.material_id)
        e.ordered += open
        countPo(r.material_id, r.po_id)
        const po = poById.get(r.po_id)
        // Ngày SỚM NHẤT thắng; đơn chưa hẹn không đè lên đơn đã có ngày.
        if (po?.expected_at && (e.eta == null || po.expected_at < e.eta)) {
          e.eta = po.expected_at
          e.po_code = po.code
          e.po_id = po.id
        } else if (e.po_code == null && po) {
          e.po_code = po.code
          e.po_id = po.id
        }
      }
    }

    if (pending.length > 0) {
      let q = db()
        .from('supply_purchase_order_lines')
        .select('material_id, po_id, qty_ordered')
        .in('po_id', pending.slice(0, 400))
      if (materialIds) q = q.in('material_id', materialIds)
      const { data } = await q.limit(10000)
      for (const r of (data as
        { material_id: string | null; po_id: string; qty_ordered: unknown }[] | null) ??
        []) {
        if (!r.material_id) continue
        const e = touch(r.material_id)
        e.pending += Number(r.qty_ordered) || 0
        countPo(r.material_id, r.po_id)
        // Đơn CHỜ DUYỆT cũng phải chỉ được ra đơn nào: thấy "2.800 chờ duyệt"
        // mà không có mã đơn thì người mua không biết đi giục ai. Chỉ điền khi
        // chưa có đơn đã duyệt nào — đơn chắc chắn vẫn là mốc chính.
        if (e.po_code == null) {
          const po = poById.get(r.po_id)
          if (po) {
            e.po_code = po.code
            e.po_id = po.id
          }
        }
      }
    }

    for (const [mid, s] of seenPo) {
      const e = out.get(mid)
      if (e) e.po_count = s.size
    }
    return out
  },

  async findPoCode(poId: string): Promise<string | null> {
    const { data } = await db()
      .from('supply_purchase_orders')
      .select('code')
      .eq('id', poId)
      .maybeSingle()
    return (data as { code: string } | null)?.code ?? null
  },

  /**
   * code + status + NGƯỜI PHỤ TRÁCH của PO — guard nhập kho theo đơn (chỉ
   * RECEIVABLE) và để báo hàng về cho đúng người (0128: chủ đơn là
   * `assigned_to`, đơn cũ chưa backfill thì rơi về `created_by`).
   */
  /**
   * Đầu vào của luật "dòng nào phải ghi kg cân" (`lib/can-kg`): mẫu đơn + cách
   * tính giá / đơn vị 2 của từng dòng. Server dùng để CHẶN thật — form chỉ nói trước.
   */
  async kgRuleInputs(poId: string): Promise<{
    template: string | null
    lines: { id: string; price_basis: string | null; unit2: string | null }[]
  }> {
    const [{ data: po }, { data: lines }] = await Promise.all([
      db().from('supply_purchase_orders').select('template').eq('id', poId).maybeSingle(),
      db()
        .from('supply_purchase_order_lines')
        .select('id, price_basis, unit2')
        .eq('po_id', poId),
    ])
    return {
      template: (po as { template: string | null } | null)?.template ?? null,
      lines:
        (lines as
          { id: string; price_basis: string | null; unit2: string | null }[] | null) ??
        [],
    }
  },

  async poStatus(poId: string): Promise<{
    code: string
    status: string
    assigned_to: string | null
    created_by: string | null
  } | null> {
    const { data } = await db()
      .from('supply_purchase_orders')
      .select('code, status, assigned_to, created_by')
      .eq('id', poId)
      .maybeSingle()
    return (
      (data as {
        code: string
        status: string
        assigned_to: string | null
        created_by: string | null
      } | null) ?? null
    )
  },
}

// ── Nhà cung cấp (FR-SUP-06) ────────────────────────────────────────────────

export type Supplier = {
  id: string
  /** Điểm gia công ngoài (0322) — nhãn "Gia công" + lọc ở danh sách NCC. */
  is_outsource?: boolean
  code: string | null
  name: string
  short_name: string | null
  type: string | null
  status: string
  // Pháp lý
  company_name: string | null
  tax_no: string | null
  business_license: string | null
  founded_on: string | null
  legal_rep: string | null
  country: string | null
  registered_address: string | null
  // Liên hệ
  contact_name: string | null
  contact_phone: string | null
  email: string | null
  phone: string | null
  address: string | null
  trading_address: string | null
  warehouse_address: string | null
  website: string | null
  // Thanh toán
  payment_terms: string | null
  currency: string | null
  bank_name: string | null
  bank_account: string | null
  swift_code: string | null
  invoice_terms: string | null
  /** Thue suat VAT thoa thuan voi NCC (0192) — don mua moi ke thua xuong. */
  vat_rate: number | null
  // Mua hàng
  moq: string | null
  lead_time_days: number | null
  /** SỐ NGÀY công nợ — dạng máy dùng được (0189), khác chữ tự do ở payment_terms. */
  payment_net_days: number | null
  incoterms: string | null
  delivery_method: string | null
  return_policy: string | null
  warranty_policy: string | null
  // Phân loại
  region: string | null
  import_export: string | null
  priority: string | null
  rating: string | null
  // Đánh giá (M5 — chấm tay; KPI giao hàng tính live từ PO)
  quality_score: number | null
  service_score: number | null
  price_score: number | null
  complaint_count: number
  evaluated_at: string | null
  evaluated_by: string | null
  // Admin
  buyer_id: string | null
  can_order: boolean
  /** Đơn vị vận chuyển (0215) — cùng bảng, nhưng KHÔNG hiện ở sổ NCC / ô chọn NCC. */
  is_carrier: boolean
  carrier_kind: string | null
  /** Hồ sơ là một SÀN TMĐT (0279) — đơn của NCC này là đơn mua trên sàn. */
  is_marketplace: boolean
  pay_method: string | null
  lock_reason: string | null
  is_active: boolean
  note: string | null
  created_by: string | null
  updated_by: string | null
  created_at: string
  updated_at: string
}

const SUPPLIER_COLS =
  'id, code, name, short_name, type, status, company_name, tax_no, business_license, founded_on, legal_rep, country, registered_address, contact_name, contact_phone, email, phone, address, trading_address, warehouse_address, website, payment_terms, payment_net_days, currency, bank_name, bank_account, swift_code, invoice_terms, vat_rate, moq, lead_time_days, incoterms, delivery_method, return_policy, warranty_policy, region, import_export, priority, rating, quality_score, service_score, price_score, complaint_count, evaluated_at, evaluated_by, buyer_id, can_order, is_carrier, carrier_kind, is_marketplace, is_outsource, pay_method, lock_reason, is_active, note, created_by, updated_by, created_at, updated_at'

export const suppliersRepo = {
  /**
   * Mọi mã NCC đang dùng — để tự cấp mã không đụng mã sẵn có. Danh mục 157 dòng
   * nên lấy hết một lượt là đủ; cột `code` unique nên đây là nguồn duy nhất.
   */
  /** NCC đã khai MST — nguồn so trùng MST khi thêm/sửa (lib/supplier-dup). */
  async withTaxNo(): Promise<
    { id: string; code: string | null; name: string; tax_no: string | null }[]
  > {
    const { data, error } = await db()
      .from('supply_suppliers')
      .select('id, code, name, tax_no')
      .not('tax_no', 'is', null)
      .limit(5000)
    if (error) throw error
    return data ?? []
  },

  async allCodes(): Promise<string[]> {
    const { data } = await db()
      .from('supply_suppliers')
      .select('code')
      .not('code', 'is', null)
    return ((data as { code: string | null }[] | null) ?? [])
      .map((r) => r.code ?? '')
      .filter(Boolean)
  },

  async list(filter: {
    q?: string
    active_only: boolean
    page: number
    page_size: number
  }): Promise<{ rows: Supplier[]; total: number }> {
    let q = db()
      .from('supply_suppliers')
      .select(SUPPLIER_COLS, { count: 'exact' })
      // Đơn vị vận chuyển có danh mục riêng (/mua-hang/van-chuyen) — không lẫn
      // vào sổ NCC (chủ dự án chốt 28/09/2026).
      .eq('is_carrier', false)
      .order('name')
    if (filter.active_only) q = q.eq('is_active', true)
    if (filter.q) q = q.or(`name.ilike.%${filter.q}%,code.ilike.%${filter.q}%`)
    const from = (filter.page - 1) * filter.page_size
    q = q.range(from, from + filter.page_size - 1)
    const { data, count } = await q
    return { rows: (data ?? []) as Supplier[], total: count ?? 0 }
  },

  async findById(id: string): Promise<Supplier | null> {
    const { data } = await db()
      .from('supply_suppliers')
      .select(SUPPLIER_COLS)
      .eq('id', id)
      .maybeSingle()
    return (data as Supplier | null) ?? null
  },

  /** Chỉ TÊN theo id — bảng hiện tên NCC mặc định, không cần cả hồ sơ. */
  async namesByIds(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map()
    const { data } = await db().from('supply_suppliers').select('id, name').in('id', ids)
    return new Map(
      ((data as { id: string; name: string }[] | null) ?? []).map((s) => [s.id, s.name]),
    )
  },

  async insert(row: Partial<Supplier> & Pick<Supplier, 'name'>): Promise<Supplier> {
    const { data, error } = await db()
      .from('supply_suppliers')
      .insert(row)
      .select(SUPPLIER_COLS)
      .single()
    if (error || !data) throw new Error(error?.message ?? 'Insert supplier failed')
    return data as Supplier
  },

  async patch(id: string, patch: Partial<Supplier>): Promise<Supplier> {
    const { data, error } = await db()
      .from('supply_suppliers')
      .update(patch)
      .eq('id', id)
      .select(SUPPLIER_COLS)
      .single()
    if (error || !data) throw new Error(error?.message ?? 'Update supplier failed')
    return data as Supplier
  },
}

// ── Chứng chỉ NCC (M3, supplier_certs — 0047, không theo dõi hạn) ────────────

export type SupplierCert = {
  id: string
  supplier_id: string
  cert_type: string
  cert_no: string | null
  issued_on: string | null
  note: string | null
  created_by: string | null
  created_at: string
}

const CERT_COLS =
  'id, supplier_id, cert_type, cert_no, issued_on, note, created_by, created_at'

export const certsRepo = {
  async list(supplierId: string): Promise<SupplierCert[]> {
    const { data } = await db()
      .from('supplier_certs')
      .select(CERT_COLS)
      .eq('supplier_id', supplierId)
      .order('created_at', { ascending: false })
    return (data ?? []) as SupplierCert[]
  },

  async insert(row: Omit<SupplierCert, 'id' | 'created_at'>): Promise<SupplierCert> {
    const { data, error } = await db()
      .from('supplier_certs')
      .insert(row)
      .select(CERT_COLS)
      .single()
    if (error || !data) throw new Error(error?.message ?? 'Insert cert failed')
    return data as SupplierCert
  },

  async remove(id: string): Promise<void> {
    const { error } = await db().from('supplier_certs').delete().eq('id', id)
    if (error) throw new Error(error.message)
  },
}

// ── Nhóm hàng NCC cung cấp (M4, n–n với catalog_items type='material_group') ──

export type MaterialGroup = { id: string; code: string; label: string }

export const materialGroupsRepo = {
  /** Danh mục nhóm vật tư (master dùng chung). */
  async options(): Promise<MaterialGroup[]> {
    const { data } = await db()
      .from('catalog_items')
      .select('id, code, label')
      .eq('type', 'material_group')
      .eq('is_active', true)
      .order('sort_order')
    return (data ?? []) as MaterialGroup[]
  },

  /** Id các nhóm mà 1 NCC cung cấp. */
  async forSupplier(supplierId: string): Promise<string[]> {
    const { data } = await db()
      .from('supplier_material_groups')
      .select('group_id')
      .eq('supplier_id', supplierId)
    return ((data ?? []) as { group_id: string }[]).map((r) => r.group_id)
  },

  /** Nhãn nhóm hàng theo lô cho nhiều NCC — cho chips ở danh sách. */
  async labelsBySuppliers(supplierIds: string[]): Promise<Map<string, string[]>> {
    const out = new Map<string, string[]>()
    if (supplierIds.length === 0) return out
    const { data } = await db()
      .from('supplier_material_groups')
      .select('supplier_id, group:catalog_items(label, sort_order)')
      .in('supplier_id', supplierIds)
    type Raw = {
      supplier_id: string
      group:
        | { label: string; sort_order: number }
        | { label: string; sort_order: number }[]
        | null
    }
    for (const r of (data ?? []) as Raw[]) {
      const g = Array.isArray(r.group) ? r.group[0] : r.group
      if (!g) continue
      const arr = out.get(r.supplier_id) ?? []
      arr.push(g.label)
      out.set(r.supplier_id, arr)
    }
    return out
  },

  /** Đặt lại toàn bộ nhóm của NCC = danh sách mới (xoá hết + chèn). */
  async setForSupplier(supplierId: string, groupIds: string[]): Promise<void> {
    const del = await db()
      .from('supplier_material_groups')
      .delete()
      .eq('supplier_id', supplierId)
    if (del.error) throw new Error(del.error.message)
    if (groupIds.length === 0) return
    const { error } = await db()
      .from('supplier_material_groups')
      .insert(groupIds.map((group_id) => ({ supplier_id: supplierId, group_id })))
    if (error) throw new Error(error.message)
  },
}

/**
 * ĐƠN GIÁ VỐN của từng dòng đơn mua, quy về ĐVT ĐẶT HÀNG.
 *
 * Dùng khi lập phiếu nhập kho: `warehouse_movements.unit_cost` phải mang giá,
 * nếu không thì giá trị tồn kho bằng 0 và công nợ tính theo phiếu nhập cũng
 * bằng 0. Đo 11/09/2026: 139/142 movement gắn dòng PO đang KHÔNG có giá — không
 * phải Kho quên nhập, mà là chưa nơi nào từng ghi cột này.
 *
 * `tiền dòng ÷ SL đặt`, KHÔNG lấy thẳng `unit_price`: dòng tính theo tổng kg
 * (`price_basis: 'unit2'`) có tiền dòng khác hẳn `qty × đơn giá`. `poLineAmount`
 * là nơi duy nhất biết luật đó — nhân lại tại chỗ là dựng nguồn số thứ hai.
 *
 * Dòng chưa có giá thì KHÔNG có khoá trong map, để movement giữ `unit_cost`
 * NULL. NULL nghĩa là "chưa biết giá", khác hẳn 0 ("hàng cho không") — màn công
 * nợ đếm "phiếu chưa có giá" dựa đúng vào phân biệt này.
 */
export async function poLineUnitCosts(lineIds: string[]): Promise<Map<string, number>> {
  const ids = [...new Set(lineIds)]
  if (ids.length === 0) return new Map()
  const { data } = await db()
    .from('supply_purchase_order_lines')
    .select('id, qty_ordered, unit_price, price_basis, qty2')
    .in('id', ids)
  type L = { id: string; qty_ordered: unknown; unit_price: unknown; price_basis: PriceBasis | null; qty2: unknown } // prettier-ignore
  const out = new Map<string, number>()
  for (const l of (data ?? []) as L[]) {
    const qty = Number(l.qty_ordered ?? 0)
    if (!(qty > 0) || l.unit_price == null) continue
    const amount = poLineAmount({
      qty_ordered: qty,
      unit_price: Number(l.unit_price),
      price_basis: l.price_basis,
      qty2: l.qty2 == null ? null : Number(l.qty2),
    })
    if (!(amount > 0)) continue
    out.set(l.id, Math.round((amount / qty) * 100) / 100)
  }
  return out
}
