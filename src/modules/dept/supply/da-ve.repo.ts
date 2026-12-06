import { db } from '@/server/db'
import { theoLo } from '@/server/theo-lo'
import { canCanKg } from '@/lib/can-kg'
import { DAU_DIEU_CHINH, DAU_SUA_PHIEU, dieuChinhCua, suaLaiTu } from '@/lib/da-ve'
import type { DongNhanVe, PhieuNhanVe } from '@/lib/da-ve'
import { phieuCuaSuCo } from '@/lib/kho-lech-nhan'
import { apKhuCho, khuChoCuaDong } from './khu-cho.repo'

/** Một lần nhận hàng theo đơn mua — một dòng của màn Theo dõi đơn hàng › Đã về. */
export type DaVeRow = {
  doc_id: string
  code: string
  doc_date: string
  supplier_doc_no: string | null
  nguoi_nhan: string | null
  /** Người LẬP phiếu (`created_by`) — cho lọc "Phiếu tôi lập" (04/10/2026). Khác người phụ trách đơn. */
  nguoi_lap_id: string | null
  po_id: string
  po_code: string
  lsx_code: string | null
  /** Lệnh GOM thêm của đơn (0125) — ngoài lệnh chính. */
  lsx_them: string[]
  supplier_name: string
  /** Người phụ trách đơn (chưa giao ai thì người lập) — cho phạm vi "của tôi". */
  owner_id: string | null
  owner_name: string | null
  /** SỬA PHIẾU NHẬP (02/10/2026): phiếu này lập lại phiếu nào (đọc từ ghi chú "Sửa lại PNK-…"). */
  sua_lai_tu: string | null
  /** Người giao + ghi chú phiếu — cho hộp Sửa thông tin (B). */
  counterparty: string | null
  ghi_chu: string | null
  /** Phiếu này đã được lập lại bằng phiếu nào. */
  thay_boi: string | null
  /** Dòng của phiếu kèm mã vật tư — để hộp ghi kg cân bày ra. */
  lines: (DongNhanVe & { material_name: string; po_line_id: string })[]
  /** Phiếu điều chỉnh chênh lệch (C) còn hiệu lực của phiếu này. */
  dieu_chinh: string[]
  /** Chênh lệch đã điều chỉnh, cộng có dấu, theo dòng đơn — số đang ghi = dòng gốc + số này. */
  chenh_theo_dong: Record<string, number>
  phieu: PhieuNhanVe
}

const num = (v: unknown) => (v == null ? 0 : Number(v))
const one = <T>(v: T | T[] | null | undefined): T | null =>
  Array.isArray(v) ? (v[0] ?? null) : (v ?? null)

/**
 * ĐÃ VỀ — phiếu nhập THEO ĐƠN MUA từ `since` (01/10/2026, bản vẽ G3).
 *
 * Một phiếu = một dòng. Kết quả (thiếu kg, còn thiếu, sai quy cách, vượt, chênh
 * kg) KHÔNG tính ở đây — repo chỉ gom đủ dữ kiện cho `lib/da-ve` đọc, để luật
 * nằm một chỗ và có test.
 *
 * Gom theo LÔ (`in(...)`), không hỏi từng phiếu. Phiếu nhập ngoài đơn / hoàn
 * kho không có dòng đơn mua nên tự rơi khỏi tập (không phải việc của Cung ứng).
 */
export async function loadDaVe(since: string | null): Promise<{
  rows: DaVeRow[]
  truncatedAt: number | null
}> {
  const LIMIT = 500
  const { data: docs, error } = await db()
    .from('warehouse_docs')
    .select(
      'id, code, doc_date, supplier_doc_no, counterparty, note, created_by, actor:users!warehouse_docs_created_by_fkey(name)',
    )
    .eq('kind', 'receipt')
    .eq('status', 'posted')
    // since = null: "Tất cả" (04/10/2026) — trần LIMIT vẫn canh, màn báo Cắt đuôi.
    .gte('doc_date', since ?? '1900-01-01')
    .order('doc_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(LIMIT)
  if (error) throw new Error(error.message)
  const docRows = (docs ?? []) as {
    id: string
    code: string
    doc_date: string
    supplier_doc_no: string | null
    note: string | null
    counterparty: string | null
    created_by: string | null
    actor: { name: string | null } | { name: string | null }[] | null
  }[]
  if (docRows.length === 0) return { rows: [], truncatedAt: null }
  const docIds = docRows.map((d) => d.id)

  // Mọi truy vấn đều kiểm lỗi: lỗi embed (FK mơ hồ…) mà nuốt là màn rỗng câm.
  const ok = <T extends { error: { message: string } | null }>(r: T): T => {
    if (r.error) throw new Error(r.error.message)
    return r
  }
  /*
    Tập id ở đây LỚN DẦN theo sổ (mọi phiếu nhập, mọi dòng đơn đã nhận) — đi qua
    `theoLo` chứ không `.in()` trần: 12/10/2026 màn sập "fetch failed" khi
    `in('id', 410 dòng đơn)` vượt độ dài URL (xem `server/theo-lo.ts`).
  */
  const [mvs, rev, { data: adjDocs }, { data: ngoaiIs }] = await Promise.all([
    theoLo<unknown>(docIds, (lo) =>
      db()
        .from('warehouse_movements')
        .select(
          'id, doc_id, po_line_id, material_id, qty, stock_status, qty2_actual, material:warehouse_materials(code, name, unit)',
        )
        .in('doc_id', lo)
        .not('po_line_id', 'is', null),
    ),
    theoLo<unknown>(docIds, (lo) =>
      db()
        .from('warehouse_docs')
        .select('reversal_of_doc_id, reason')
        .in('reversal_of_doc_id', lo),
    ),
    // Phiếu ĐIỀU CHỈNH chênh lệch (C) — cả PNK lẫn PXK, nối phiếu gốc qua ghi chú.
    db()
      .from('warehouse_docs')
      .select('id, code, note')
      .eq('status', 'posted')
      .like('note', `${DAU_DIEU_CHINH} PNK-%`)
      .limit(1000)
      .then(ok),
    /*
      Phiếu theo đơn CHỈ có mã ngoài đơn (B2, 06/12/2026) không có dòng sổ gắn
      dòng đơn — nối phiếu ↔ đơn qua sự cố ngoài đơn (câu mở đầu bằng mã phiếu).
    */
    db()
      .from('supply_po_issues')
      .select('po_id, description')
      .like('description', '[%] Mã ngoài đơn %')
      .limit(3000)
      .then(ok),
  ])
  const poNgoaiDon = new Map<string, string>()
  for (const i of (ngoaiIs ?? []) as { po_id: string; description: string }[]) {
    const c = phieuCuaSuCo(i.description)
    if (c) poNgoaiDon.set(c, i.po_id)
  }
  const adjRows = ((adjDocs ?? []) as { id: string; code: string; note: string | null }[])
    .map((a) => ({ ...a, goc: dieuChinhCua(a.note) }))
    .filter((a): a is typeof a & { goc: string } => !!a.goc)
  const adjIds = new Set(adjRows.map((a) => a.id))
  // Dòng sổ của phiếu điều chỉnh + phiếu đảo chúng (đảo một lần điều chỉnh = huỷ nó).
  const chenhByGoc = new Map<string, Record<string, number>>()
  const dcByGoc = new Map<string, string[]>()
  if (adjRows.length > 0) {
    const adjRev = await theoLo<unknown>([...adjIds], (lo) =>
      db()
        .from('warehouse_docs')
        .select('id, reversal_of_doc_id')
        .in('reversal_of_doc_id', lo),
    )
    const revOf = new Map(
      ((adjRev ?? []) as { id: string; reversal_of_doc_id: string }[]).map((r) => [r.id, r.reversal_of_doc_id]), // prettier-ignore
    )
    const gocOf = new Map(adjRows.map((a) => [a.id, a.goc]))
    const adjMv = await theoLo<unknown>([...adjIds, ...revOf.keys()], (lo) =>
      db()
        .from('warehouse_movements')
        .select('doc_id, po_line_id, direction, qty')
        .in('doc_id', lo)
        .not('po_line_id', 'is', null),
    )
    for (const m of (adjMv ?? []) as {
      doc_id: string
      po_line_id: string
      direction: string
      qty: unknown
    }[]) {
      // prettier-ignore
      const goc = gocOf.get(revOf.get(m.doc_id) ?? m.doc_id)
      if (!goc) continue
      const per = chenhByGoc.get(goc) ?? {}
      per[m.po_line_id] = (per[m.po_line_id] ?? 0) + (m.direction === 'in' ? num(m.qty) : -num(m.qty)) // prettier-ignore
      chenhByGoc.set(goc, per)
    }
    const daDao = new Set(revOf.values())
    for (const a of adjRows)
      if (!daDao.has(a.id)) dcByGoc.set(a.goc, [...(dcByGoc.get(a.goc) ?? []), a.code])
  }
  const movements = (mvs ?? []) as {
    id: string
    doc_id: string
    po_line_id: string
    material_id: string | null
    qty: unknown
    stock_status: string | null
    qty2_actual: unknown
    material:
      | { code: string; name: string; unit: string }
      | { code: string; name: string; unit: string }[]
      | null
  }[]
  /*
    Dòng nhập khoá chỉ còn là việc khi MÃ đó còn hàng ở khu chờ (06/12/2026) — trước
    đó phiếu nói "Sai / hỏng · ở khu chờ" mãi sau khi Kho đã mở khoá / trả NCC hết.
    Đọc theo mã (không theo lô): mã có lô khoá của phiếu khác thì vẫn báo — lệch về
    phía an toàn.
  */
  const matKhoa = [...new Set(movements.filter((m) => m.stock_status === 'blocked' && m.material_id).map((m) => m.material_id as string))] // prettier-ignore
  const conKhoa = new Set<string>()
  if (matKhoa.length > 0) {
    const ton = await theoLo<unknown>(matKhoa, (lo) =>
      db()
        .from('v_warehouse_stock_by_bin')
        .select('material_id')
        .eq('stock_status', 'blocked')
        .gt('qty', 0)
        .in('material_id', lo),
    )
    for (const t of (ton ?? []) as { material_id: string }[]) conKhoa.add(t.material_id)
  }
  // Lô gắn dòng đơn: đọc khu chờ ĐÚNG DÒNG (lib/po-khu-cho) — chính xác hơn theo mã.
  const khuChoDong = await khuChoCuaDong(
    movements.filter((m) => m.stock_status === 'blocked' && m.po_line_id).map((m) => m.po_line_id as string),
  )
  const revRows = (rev ?? []) as {
    reversal_of_doc_id: string | null
    reason: string | null
  }[]
  const reversed = new Set(
    revRows.map((r) => r.reversal_of_doc_id).filter((v): v is string => !!v),
  )
  // Đảo trong hộp "Sửa phiếu" (lý do mang dấu) — chờ lập lại cho tới khi có phiếu mới.
  const daoDeSua = new Set(revRows.filter((r) => r.reason?.includes(DAU_SUA_PHIEU)).map((r) => r.reversal_of_doc_id)) // prettier-ignore
  const thayBoi = new Map<string, string>()
  for (const d of docRows) {
    const goc = suaLaiTu(d.note)
    if (goc) thayBoi.set(goc, d.code)
  }
  const lineIds = [...new Set(movements.map((m) => m.po_line_id))]
  const coPoLine = new Set(movements.map((m) => m.doc_id))
  const chiNgoaiDon = new Map(
    docRows
      .filter((d) => !coPoLine.has(d.id) && poNgoaiDon.has(d.code))
      .map((d) => [d.id, poNgoaiDon.get(d.code)!]),
  )
  if (lineIds.length === 0 && chiNgoaiDon.size === 0)
    return { rows: [], truncatedAt: null }

  const pls = await theoLo<unknown>(lineIds, (lo) =>
    db()
      .from('supply_purchase_order_lines')
      .select('id, po_id, qty_ordered, price_basis, unit2, qty2')
      .in('id', lo),
  )
  const poLines = new Map(
    (
      (pls ?? []) as {
        id: string
        po_id: string
        qty_ordered: unknown
        price_basis: string | null
        unit2: string | null
        qty2: unknown
      }[]
    ).map((l) => [l.id, l]),
  )
  const poIds = [
    ...new Set([...[...poLines.values()].map((l) => l.po_id), ...chiNgoaiDon.values()]),
  ]

  const [pos, status, extra] = await Promise.all([
    theoLo<unknown>(poIds, (lo) =>
      db()
        .from('supply_purchase_orders')
        .select(
          // BẪY: hai FK sang production_orders — embed trần là "more than one
          // relationship", PostgREST trả lỗi. Hint đích danh FK lệnh chính.
          'id, code, status, template, assigned_to, created_by, supplier:supply_suppliers(name), lsx:production_orders!supply_purchase_orders_production_order_id_fkey(code)',
        )
        .in('id', lo),
    ),
    theoLo<unknown>(poIds, (lo) =>
      db()
        .from('supply_po_line_status')
        .select('id, po_id, qty_ordered, qty_received, qty_open, closed_short_at')
        .in('po_id', lo),
    ),
    theoLo<unknown>(poIds, (lo) =>
      db()
        .from('supply_po_extra_lsx')
        .select('po_id, lsx:production_orders(code)')
        .in('po_id', lo),
    ),
  ])
  type PoRow = {
    id: string
    code: string
    status: string
    template: string | null
    assigned_to: string | null
    created_by: string | null
    supplier: { name: string } | { name: string }[] | null
    lsx: { code: string } | { code: string }[] | null
  }
  const poById = new Map(((pos ?? []) as PoRow[]).map((p) => [p.id, p]))
  const ownerIds = [
    ...new Set(
      [...poById.values()].map((p) => p.assigned_to ?? p.created_by).filter(Boolean),
    ),
  ] as string[]
  const users = await theoLo<unknown>(ownerIds, (lo) =>
    db().from('users').select('id, name').in('id', lo),
  )
  const userName = new Map(
    ((users ?? []) as { id: string; name: string | null }[]).map((u) => [u.id, u.name]),
  )

  const statusRows = await apKhuCho((status ?? []) as {
    id: string
    po_id: string
    qty_ordered: number
    qty_received: number
    qty_open: number
    closed_short_at: string | null
  }[])
  const lsxThem = new Map<string, string[]>()
  for (const e of (extra ?? []) as {
    po_id: string
    lsx: { code: string } | { code: string }[] | null
  }[]) {
    const c = one(e.lsx)?.code
    if (c) lsxThem.set(e.po_id, [...(lsxThem.get(e.po_id) ?? []), c])
  }
  const openByPo = new Map<string, number>()
  const overLine = new Set<string>()
  for (const s of statusRows) {
    if (num(s.qty_open) > 1e-9 && !s.closed_short_at)
      openByPo.set(s.po_id, (openByPo.get(s.po_id) ?? 0) + 1)
    if (num(s.qty_received) > num(s.qty_ordered) + 1e-9) overLine.add(s.id)
  }

  // Phiếu MỚI NHẤT còn hiệu lực của mỗi đơn (docRows đã xếp mới → cũ).
  const mvByDoc = new Map<string, typeof movements>()
  for (const m of movements) mvByDoc.set(m.doc_id, [...(mvByDoc.get(m.doc_id) ?? []), m])
  const latestOfPo = new Map<string, string>()
  for (const d of docRows) {
    const first = mvByDoc.get(d.id)?.[0]
    const poId = first ? poLines.get(first.po_line_id)?.po_id : chiNgoaiDon.get(d.id)
    if (poId && !reversed.has(d.id) && !adjIds.has(d.id) && !latestOfPo.has(poId))
      latestOfPo.set(poId, d.id)
  }

  const rows: DaVeRow[] = []
  for (const d of docRows) {
    const ms = mvByDoc.get(d.id) ?? []
    // nhập ngoài đơn / hoàn kho — không thuộc màn này; trừ phiếu theo đơn chỉ có mã ngoài đơn
    if (ms.length === 0 && !chiNgoaiDon.has(d.id)) continue
    if (adjIds.has(d.id)) continue // phiếu điều chỉnh (C) — hiện trên dòng phiếu gốc, không phải một lần nhận
    const poId = ms.length ? poLines.get(ms[0].po_line_id)?.po_id : chiNgoaiDon.get(d.id)
    const po = poId ? poById.get(poId) : undefined
    if (!po) continue
    const lines = ms.map((m) => {
      const pl = poLines.get(m.po_line_id)
      const mat = one(m.material)
      return {
        movement_id: m.id,
        po_line_id: m.po_line_id,
        material_code: mat?.code ?? '—',
        material_name: mat?.name ?? '',
        unit: mat?.unit ?? '',
        qty: num(m.qty),
        stock_status: m.stock_status ?? 'ok',
        con_khoa: m.stock_status !== 'blocked' ? undefined : m.po_line_id ? (khuChoDong.get(m.po_line_id) ?? 0) > 0 : !!m.material_id && conKhoa.has(m.material_id), // prettier-ignore
        qty2_actual: m.qty2_actual == null ? null : num(m.qty2_actual),
        can_kg: pl ? canCanKg(po.template, pl) : false,
        qty_ordered: num(pl?.qty_ordered),
        kg_don: pl?.qty2 == null ? null : num(pl.qty2),
      }
    })
    const ownerId = po.assigned_to ?? po.created_by
    rows.push({
      doc_id: d.id,
      code: d.code,
      doc_date: d.doc_date,
      supplier_doc_no: d.supplier_doc_no,
      nguoi_nhan: one(d.actor)?.name ?? null,
      nguoi_lap_id: d.created_by,
      po_id: po.id,
      po_code: po.code,
      lsx_code: one(po.lsx)?.code ?? null,
      lsx_them: lsxThem.get(po.id) ?? [],
      supplier_name: one(po.supplier)?.name ?? '',
      owner_id: ownerId,
      owner_name: ownerId ? (userName.get(ownerId) ?? null) : null,
      sua_lai_tu: suaLaiTu(d.note),
      counterparty: d.counterparty,
      ghi_chu: d.note,
      thay_boi: thayBoi.get(d.code) ?? null,
      dieu_chinh: dcByGoc.get(d.code) ?? [],
      chenh_theo_dong: chenhByGoc.get(d.code) ?? {},
      lines,
      phieu: {
        doc_id: d.id,
        reversed: reversed.has(d.id),
        cho_lap_lai: daoDeSua.has(d.id) && !thayBoi.has(d.code),
        lines,
        po_status: po.status,
        latest_for_po: latestOfPo.get(po.id) === d.id,
        po_open_lines: openByPo.get(po.id) ?? 0,
        over_lines: ms.filter((m) => overLine.has(m.po_line_id)).length,
      },
    })
  }
  return { rows, truncatedAt: docRows.length >= LIMIT ? LIMIT : null }
}
