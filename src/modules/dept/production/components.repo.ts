import { db } from '@/server/db'

/** 1 dòng chi tiết của LSX (kèm thông tin vật tư join để hiển thị). */
export type ComponentRow = {
  id: string
  production_order_id: string
  production_order_line_id: string
  /** 'part' = chi tiết (đếm ở phôi); 'assembly' = cụm (đếm từ hàn — 0088). */
  kind: 'part' | 'assembly'
  cluster: string | null
  name: string
  /**
   * Nhóm vật tư sao từ hồ sơ SP (0174): FRAME/WOOD/NGU_KIM/CUSHION/PACKAGING…
   * Quyết định chi tiết có ĐI QUA công đoạn nào — NGU_KIM là hàng mua, không
   * bao giờ vào sổ sản lượng. null = chưa phân nhóm (KHÔNG suy là hàng mua).
   */
  group_code: string | null
  material_id: string | null
  material_type: string | null
  spec_thickness_mm: number | null
  spec_width_mm: number | null
  spec_length_mm: number | null
  /** Độ dày thành ống (mm); null = thanh ĐẶC — 0089. */
  wall_thickness_mm: number | null
  /** Đơn vị tính (cái/cụm/bộ/kg/m); null = suy theo kind — 0089. */
  unit: string | null
  qty_per_unit: number
  dm_kg: number | null
  pcs_per_bar: number | null
  /** Số chi tiết dùng cho 1 cụm cùng `cluster` (dòng chi tiết; cụm = null). */
  qty_per_assembly: number | null
  /** Công đoạn đầu của chuỗi (cụm bắt đầu ở hàn); null = từ đầu lộ trình. */
  first_stage: string | null
  final_stage: string | null
  /** Lộ trình CHỤP lúc định hình (0288) — thắng suy theo nhóm; kế hoạch lệnh vẫn thắng. */
  stages: string[] | null
  sort_order: number
  note: string | null
  material_code: string | null
  material_name: string | null
  material_unit: string | null
}

export type ComponentInput = {
  /** id dòng đang có (lưu theo dòng, 30/11/2026) — trống = dòng mới. */
  id?: string | null
  production_order_line_id: string
  kind?: 'part' | 'assembly'
  cluster?: string | null
  name: string
  group_code?: string | null
  material_id?: string | null
  material_type?: string | null
  spec_thickness_mm?: number | null
  spec_width_mm?: number | null
  spec_length_mm?: number | null
  wall_thickness_mm?: number | null
  unit?: string | null
  qty_per_unit: number
  dm_kg?: number | null
  pcs_per_bar?: number | null
  qty_per_assembly?: number | null
  first_stage?: string | null
  final_stage?: string | null
  stages?: string[] | null
  note?: string | null
}

const COLS =
  'id, production_order_id, production_order_line_id, kind, cluster, name, group_code, material_id, material_type, spec_thickness_mm, spec_width_mm, spec_length_mm, wall_thickness_mm, unit, qty_per_unit, dm_kg, pcs_per_bar, qty_per_assembly, first_stage, final_stage, stages, sort_order, note'

type Raw = Omit<ComponentRow, 'material_code' | 'material_name' | 'material_unit'> & {
  material:
    | { code: string; name: string; unit: string }
    | { code: string; name: string; unit: string }[]
    | null
}

function unwrap(rows: Raw[] | null): ComponentRow[] {
  return (rows ?? []).map((r) => {
    const m = Array.isArray(r.material) ? r.material[0] : r.material
    return {
      ...r,
      material: undefined,
      material_code: m?.code ?? null,
      material_name: m?.name ?? null,
      material_unit: m?.unit ?? null,
    } as unknown as ComponentRow
  })
}

/**
 * Đọc HẾT theo trang 1.000 dòng — PostgREST chặn mỗi lần đọc ở max-rows = 1.000,
 * `.limit(20000)` không vượt được. Đo 15/11/2026: lệnh 01/26-27 - GIGA có 1.053
 * dòng bảng chi tiết, `listByLsx` trả 1.000 — đợt 5 của BN0231HG-AL hiện "chưa
 * nạp bảng", và Lưu ở Bảng chi tiết / Lộ trình (ghi đè TRỌN bảng) sẽ xoá luôn 53
 * dòng không đọc được. Lỗi một trang thì NÉM, không trả nửa bảng: nửa bảng đem
 * lưu lại là mất dữ liệu.
 */
async function docHet<T>(
  trang: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = []
  for (let i = 0; i < 200; i++) {
    const { data, error } = await trang(i * 1000, i * 1000 + 999)
    if (error) throw new Error(error.message)
    const rows = (data ?? []) as T[]
    out.push(...rows)
    if (rows.length < 1000) break
  }
  return out
}

export const componentsRepo = {
  async listByLsx(productionOrderId: string): Promise<ComponentRow[]> {
    const rows = await docHet<Raw>((from, to) =>
      db()
        .from('production_components')
        .select(`${COLS}, material:warehouse_materials(code, name, unit)`)
        .eq('production_order_id', productionOrderId)
        .order('sort_order')
        .order('id')
        .range(from, to),
    )
    return unwrap(rows)
  },

  /**
   * Dòng lệnh nào ĐÃ CÓ bảng chi tiết — Ghi sản lượng báo mã chưa ghi được
   * (15/11/2026). Chỉ kéo một cột, đọc theo trang 1.000 (max-rows PostgREST).
   */
  async lineIdsCoBang(productionOrderIds: string[]): Promise<Set<string>> {
    const out = new Set<string>()
    if (!productionOrderIds.length) return out
    for (let i = 0; i < 50; i++) {
      const { data } = await db()
        .from('production_components')
        .select('production_order_line_id')
        .in('production_order_id', productionOrderIds)
        .order('id')
        .range(i * 1000, i * 1000 + 999)
      const rows = (data ?? []) as { production_order_line_id: string }[]
      for (const r of rows) out.add(r.production_order_line_id)
      if (rows.length < 1000) break
    }
    return out
  },

  /**
   * Chi tiết của NHIỀU lệnh kèm SL của DÒNG LỆNH (join production_order_lines)
   * — gate xác nhận công đoạn + màn toàn cảnh tính needed/done không N query.
   */
  async listByLsxBulk(
    productionOrderIds: string[],
  ): Promise<(ComponentRow & { line_qty: number })[]> {
    if (!productionOrderIds.length) return []
    type BulkRaw = Raw & { line: { qty: number } | { qty: number }[] | null }
    const data = await docHet<BulkRaw>((from, to) =>
      db()
        .from('production_components')
        .select(`${COLS}, line:production_order_lines(qty)`)
        .in('production_order_id', productionOrderIds)
        .order('sort_order')
        .order('id')
        .range(from, to),
    )
    return (unwrap(data) as ComponentRow[]).map((r, i) => {
      const raw = data[i]
      const line = raw ? (Array.isArray(raw.line) ? raw.line[0] : raw.line) : null
      return { ...r, line_qty: Number(line?.qty) || 0 }
    })
  },

  /**
   * Xoá dòng định hình của một số dòng SP trong lệnh — dùng khi GỠ ĐƠN khỏi
   * lệnh gộp (0113). Caller phải đảm bảo các dòng đó chưa có sổ số liệu.
   */
  async deleteByLines(productionOrderId: string, orderLineIds: string[]): Promise<void> {
    if (!orderLineIds.length) return
    const { error } = await db()
      .from('production_components')
      .delete()
      .eq('production_order_id', productionOrderId)
      .in('production_order_line_id', orderLineIds)
    if (error) throw new Error(error.message)
  },

  /**
   * Dòng chi tiết ĐÃ ĐƯỢC DÙNG → các công đoạn đã có số — sổ sản lượng, sổ gia công
   * ngoài hoặc dòng giao nhận. Ba bảng gắn theo chi tiết `on delete cascade`: xoá dòng
   * là mất số; bỏ công đoạn có số khỏi lộ trình là số đó không còn được đếm.
   */
  async usedStages(productionOrderId: string): Promise<Map<string, Set<string>>> {
    return (await componentsRepo.usedRows(productionOrderId)).stages
  },

  /**
   * Như `usedStages`, kèm SỐ DÒNG (sổ + gia công + giao nhận) gắn vào từng dòng chi
   * tiết — màn Bảng chi tiết nói "Xoá + số" sẽ mất bao nhiêu dòng sổ (10/12/2026).
   */
  async usedRows(
    productionOrderId: string,
  ): Promise<{ stages: Map<string, Set<string>>; counts: Map<string, number> }> {
    const out = new Map<string, Set<string>>()
    const counts = new Map<string, number>()
    for (const t of [
      'production_entries',
      'production_outsource_entries',
      'production_transfers',
    ] as const) {
      const rows = await docHet<{ component_id: string | null; stage: string | null }>(
        (from, to) =>
          db()
            .from(t)
            .select('component_id, stage')
            .eq('production_order_id', productionOrderId)
            .order('id')
            .range(from, to),
      )
      for (const r of rows) {
        if (!r.component_id) continue
        const s = out.get(r.component_id) ?? new Set<string>()
        if (r.stage) s.add(r.stage)
        out.set(r.component_id, s)
        counts.set(r.component_id, (counts.get(r.component_id) ?? 0) + 1)
      }
    }
    return { stages: out, counts }
  },

  /**
   * Phiếu (PBS ghi sổ / PGT giao nhận) mà các dòng chi tiết này đang nằm trong, cộng
   * mã phiếu giao ĐÃ NHẬN — dòng nằm trong phiếu đã nhận thì không xoá kèm số được
   * (tổ nhận đã nhận hàng; sửa bằng phiếu đảo). Gọi TRƯỚC khi xoá dòng.
   */
  async phieuCuaDong(
    productionOrderId: string,
    componentIds: string[],
  ): Promise<{
    entryDocIds: string[]
    transferDocIds: string[]
    daNhan: Map<string, string>
  }> {
    const entryDocs = new Set<string>()
    const transferDocs = new Set<string>()
    const compOfDoc = new Map<string, string>() // doc PGT → component_id
    for (let i = 0; i < componentIds.length; i += 200) {
      const ids = componentIds.slice(i, i + 200)
      const [e, t] = await Promise.all([
        db()
          .from('production_entries')
          .select('doc_id')
          .eq('production_order_id', productionOrderId)
          .in('component_id', ids)
          .not('doc_id', 'is', null)
          .limit(20000),
        db()
          .from('production_transfers')
          .select('doc_id, component_id')
          .eq('production_order_id', productionOrderId)
          .in('component_id', ids)
          .not('doc_id', 'is', null)
          .limit(20000),
      ])
      if (e.error) throw new Error(e.error.message)
      if (t.error) throw new Error(t.error.message)
      for (const r of (e.data ?? []) as { doc_id: string }[]) entryDocs.add(r.doc_id)
      for (const r of (t.data ?? []) as { doc_id: string; component_id: string }[]) {
        transferDocs.add(r.doc_id)
        compOfDoc.set(r.doc_id, r.component_id)
      }
    }
    const daNhan = new Map<string, string>() // component_id → mã phiếu đã nhận
    const dsT = [...transferDocs]
    for (let i = 0; i < dsT.length; i += 200) {
      const { data, error } = await db()
        .from('production_transfer_docs')
        .select('id, doc_no, status')
        .in('id', dsT.slice(i, i + 200))
      if (error) throw new Error(error.message)
      for (const d of (data ?? []) as { id: string; doc_no: string; status: string }[])
        if (d.status === 'da_nhan') daNhan.set(compOfDoc.get(d.id)!, d.doc_no)
    }
    return { entryDocIds: [...entryDocs], transferDocIds: dsT, daNhan }
  },

  /**
   * Sau khi xoá dòng kèm số: phiếu ghi sổ hết dòng thì xoá vỏ, phiếu giao (chưa nhận)
   * hết dòng thì chuyển "đã huỷ" — không để phiếu rỗng nằm trong sổ.
   */
  async donPhieuRong(entryDocIds: string[], transferDocIds: string[]): Promise<void> {
    for (const id of entryDocIds) {
      const { count, error } = await db()
        .from('production_entries')
        .select('id', { count: 'exact', head: true })
        .eq('doc_id', id)
      if (error) throw new Error(error.message)
      if ((count ?? 0) === 0) {
        const { error: e2 } = await db()
          .from('production_entry_docs')
          .delete()
          .eq('id', id)
        if (e2) throw new Error(e2.message)
      }
    }
    for (const id of transferDocIds) {
      const { count, error } = await db()
        .from('production_transfers')
        .select('id', { count: 'exact', head: true })
        .eq('doc_id', id)
      if (error) throw new Error(error.message)
      if ((count ?? 0) === 0) {
        const { error: e2 } = await db()
          .from('production_transfer_docs')
          .update({
            status: 'da_huy',
            cancel_reason: 'Dòng chi tiết đã bị xoá khỏi bảng định hình',
          })
          .eq('id', id)
          .eq('status', 'da_giao')
        if (e2) throw new Error(e2.message)
      }
    }
  },

  /**
   * LƯU THEO DÒNG (30/11/2026) — thay `replaceAll` cho màn Định hình: cập nhật tại
   * chỗ dòng giữ lại (sổ gắn theo id không mất), thêm dòng mới, xoá dòng bỏ đi (người
   * gọi đã loại dòng có sổ — xem lib/ghep-bang-chi-tiet). Thứ tự = thứ tự bảng gửi lên.
   */
  async saveMerged(
    productionOrderId: string,
    plan: {
      sua: { id: string; row: ComponentInput; thuTu: number }[]
      them: { row: ComponentInput; thuTu: number }[]
      xoa: string[]
    },
  ): Promise<void> {
    const cot = (l: ComponentInput, i: number) => ({
      production_order_id: productionOrderId,
      production_order_line_id: l.production_order_line_id,
      kind: l.kind ?? 'part',
      cluster: l.cluster ?? null,
      name: l.name,
      group_code: l.group_code ?? null,
      material_id: l.material_id ?? null,
      material_type: l.material_type ?? null,
      spec_thickness_mm: l.spec_thickness_mm ?? null,
      spec_width_mm: l.spec_width_mm ?? null,
      spec_length_mm: l.spec_length_mm ?? null,
      wall_thickness_mm: l.wall_thickness_mm ?? null,
      unit: l.unit ?? null,
      qty_per_unit: l.qty_per_unit,
      dm_kg: l.dm_kg ?? null,
      pcs_per_bar: l.pcs_per_bar ?? null,
      qty_per_assembly: l.qty_per_assembly ?? null,
      first_stage: l.first_stage ?? null,
      final_stage: l.final_stage ?? null,
      stages: l.stages ?? null,
      note: l.note ?? null,
      sort_order: i,
    })
    // Xoá trước: dòng bỏ đi chưa có sổ nên không kéo theo gì.
    for (let i = 0; i < plan.xoa.length; i += 200) {
      const { error } = await db()
        .from('production_components')
        .delete()
        .eq('production_order_id', productionOrderId)
        .in('id', plan.xoa.slice(i, i + 200))
      if (error) throw new Error(error.message)
    }
    const sua = plan.sua.map((s) => ({ id: s.id, ...cot(s.row, s.thuTu) }))
    for (let i = 0; i < sua.length; i += 200) {
      const { error } = await db()
        .from('production_components')
        .upsert(sua.slice(i, i + 200), { onConflict: 'id' })
      if (error) throw new Error(error.message)
    }
    const them = plan.them.map((t) => cot(t.row, t.thuTu))
    for (let i = 0; i < them.length; i += 200) {
      const { error } = await db()
        .from('production_components')
        .insert(them.slice(i, i + 200))
      if (error) throw new Error(error.message)
    }
  },

  /** Ghi đè trọn bộ bảng chi tiết của 1 LSX (pattern BOM editor). */
  async replaceAll(productionOrderId: string, lines: ComponentInput[]): Promise<void> {
    const { error: delErr } = await db()
      .from('production_components')
      .delete()
      .eq('production_order_id', productionOrderId)
    if (delErr) throw new Error(delErr.message)
    if (lines.length === 0) return
    const { error } = await db()
      .from('production_components')
      .insert(
        lines.map((l, i) => ({
          production_order_id: productionOrderId,
          production_order_line_id: l.production_order_line_id,
          kind: l.kind ?? 'part',
          cluster: l.cluster ?? null,
          name: l.name,
          group_code: l.group_code ?? null,
          material_id: l.material_id ?? null,
          material_type: l.material_type ?? null,
          spec_thickness_mm: l.spec_thickness_mm ?? null,
          spec_width_mm: l.spec_width_mm ?? null,
          spec_length_mm: l.spec_length_mm ?? null,
          wall_thickness_mm: l.wall_thickness_mm ?? null,
          unit: l.unit ?? null,
          qty_per_unit: l.qty_per_unit,
          dm_kg: l.dm_kg ?? null,
          pcs_per_bar: l.pcs_per_bar ?? null,
          qty_per_assembly: l.qty_per_assembly ?? null,
          first_stage: l.first_stage ?? null,
          final_stage: l.final_stage ?? null,
          stages: l.stages ?? null,
          note: l.note ?? null,
          sort_order: i,
        })),
      )
    if (error) throw new Error(error.message)
  },

  /**
   * Thêm MỘT dòng vào bảng định hình — đường VẬT CHẤT HOÁ cụm mặc nhiên khi ghi
   * sổ (lib/default-assembly). KHÔNG dùng cho grid nhập (grid đi replaceAll);
   * sort_order đẩy xuống cuối để không chen giữa thứ tự người xếp.
   */
  async insertOne(row: {
    production_order_id: string
    production_order_line_id: string
    kind: 'part' | 'assembly'
    cluster: string | null
    name: string
    group_code: string | null
    unit: string | null
    qty_per_unit: number
    first_stage: string | null
    final_stage: string | null
    note: string | null
    /** Định mức kg / chi tiết — màn Dán sổ Excel mang theo cột ĐM của file. */
    dm_kg?: number | null
    qty_per_assembly?: number | null
  }): Promise<string> {
    const { data, error } = await db()
      .from('production_components')
      .insert({ ...row, sort_order: 9999 })
      .select('id')
      .single()
    if (error) throw new Error(error.message)
    return (data as { id: string }).id
  },

  /** Thêm NHIỀU chi tiết một lượt (Dán sổ Excel) — trả id theo đúng thứ tự đầu vào. */
  async insertMany(
    rows: {
      production_order_id: string
      production_order_line_id: string
      kind: 'part' | 'assembly'
      cluster: string | null
      name: string
      group_code: string | null
      unit: string | null
      qty_per_unit: number
      first_stage: string | null
      final_stage: string | null
      note: string | null
      dm_kg?: number | null
      qty_per_assembly?: number | null
      // Chép dòng đang có sang đợt khác cùng mã (Dán sổ, 11/12/2026) mang đủ cấu hình.
      material_id?: string | null
      material_type?: string | null
      spec_thickness_mm?: number | null
      spec_width_mm?: number | null
      spec_length_mm?: number | null
      wall_thickness_mm?: number | null
      pcs_per_bar?: number | null
      stages?: string[] | null
    }[],
  ): Promise<string[]> {
    const ids: string[] = []
    for (let i = 0; i < rows.length; i += 200) {
      const { data, error } = await db()
        .from('production_components')
        .insert(rows.slice(i, i + 200).map((r) => ({ ...r, sort_order: 9999 })))
        .select('id')
      if (error) throw new Error(error.message)
      ids.push(...((data ?? []) as { id: string }[]).map((x) => x.id))
    }
    return ids
  },

  /**
   * Chốt công đoạn CUỐI cho một loạt chi tiết (vật chất hoá cụm mặc nhiên: chi
   * tiết bị gộp dừng trước hàn). Gom theo công đoạn để ít round-trip.
   */
  async setFinalStages(pairs: { id: string; final_stage: string }[]): Promise<void> {
    const byStage = new Map<string, string[]>()
    for (const p of pairs) {
      const arr = byStage.get(p.final_stage) ?? []
      arr.push(p.id)
      byStage.set(p.final_stage, arr)
    }
    for (const [stage, ids] of byStage) {
      const { error } = await db()
        .from('production_components')
        .update({ final_stage: stage })
        .in('id', ids)
      if (error) throw new Error(error.message)
    }
  },

  /**
   * Bảng chi tiết của các LSX TRƯỚC có cùng SP — nguồn "Chép từ lệnh trước".
   * Trả kèm product_id (qua dòng đơn) để remap sang dòng của lệnh hiện tại.
   */
  async listPreviousByProducts(
    productIds: string[],
    excludeLsxId: string,
  ): Promise<(ComponentRow & { product_id: string })[]> {
    if (productIds.length === 0) return []
    const { data } = await db()
      .from('production_components')
      .select(
        `${COLS}, created_at, material:warehouse_materials(code, name, unit), line:production_order_lines!inner(product_id)`,
      )
      .neq('production_order_id', excludeLsxId)
      .in('line.product_id', productIds)
      .order('created_at', { ascending: false })
      .limit(1000)
    type PrevRaw = Raw & {
      line: { product_id: string } | { product_id: string }[] | null
    }
    return (unwrap(data as Raw[] | null) as ComponentRow[]).map((r, i) => {
      const raw = (data as PrevRaw[] | null)?.[i]
      const line = raw ? (Array.isArray(raw.line) ? raw.line[0] : raw.line) : null
      return { ...r, product_id: line?.product_id ?? '' }
    })
  },

  /**
   * Dòng chi tiết của NHIỀU LSX kèm SL sản phẩm của dòng đơn — nguồn tính tồn
   * đặt trước (bước 2 Kho, lib reserved-stock). 1 truy vấn cho cả danh sách
   * LSX cam kết thay vì lặp listByLsx.
   */
  async listForReserve(productionOrderIds: string[]): Promise<
    {
      production_order_id: string
      material_id: string | null
      qty_per_unit: number
      dm_kg: number | null
      pcs_per_bar: number | null
      order_qty: number
    }[]
  > {
    if (productionOrderIds.length === 0) return []
    type Row = {
      production_order_id: string
      material_id: string | null
      qty_per_unit: number
      dm_kg: number | null
      pcs_per_bar: number | null
      line: { qty: number } | { qty: number }[] | null
    }
    const data = await docHet<Row>((from, to) =>
      db()
        .from('production_components')
        .select(
          'production_order_id, material_id, qty_per_unit, dm_kg, pcs_per_bar, line:production_order_lines(qty)',
        )
        .in('production_order_id', productionOrderIds)
        .order('id')
        .range(from, to),
    )
    return data.map((r) => {
      const line = Array.isArray(r.line) ? r.line[0] : r.line
      return {
        production_order_id: r.production_order_id,
        material_id: r.material_id,
        qty_per_unit: Number(r.qty_per_unit) || 0,
        dm_kg: r.dm_kg == null ? null : Number(r.dm_kg),
        pcs_per_bar: r.pcs_per_bar == null ? null : Number(r.pcs_per_bar),
        order_qty: Number(line?.qty) || 0,
      }
    })
  },

  /**
   * Lệnh đã có bảng chi tiết chưa — đếm `head`, KHÔNG dùng `listByLsx`: Next ghi
   * nhớ (memoize) fetch GET cùng URL trong một lượt render server, nên "đọc →
   * nạp → đọc lại" bằng cùng một truy vấn trả bản RỖNG cũ (dính 04/11/2026 ở
   * màn Lộ trình công đoạn tự nạp lúc mở). URL đếm khác URL liệt kê nên lần
   * liệt kê sau đó mới là lần đầu, đọc được dòng vừa ghi.
   */
  async existsForLsx(productionOrderId: string): Promise<boolean> {
    const { count, error } = await db()
      .from('production_components')
      .select('id', { count: 'exact', head: true })
      .eq('production_order_id', productionOrderId)
    if (error) throw new Error(error.message)
    return (count ?? 0) > 0
  },

  /** Số dòng chi tiết theo LSX — cờ "Chưa nhập bảng chi tiết" ở bảng điều phối. */
  async countsByLsx(): Promise<Map<string, number>> {
    const data = await docHet<{ production_order_id: string }>((from, to) =>
      db()
        .from('production_components')
        .select('production_order_id')
        .order('id')
        .range(from, to),
    )
    const map = new Map<string, number>()
    for (const r of data) {
      map.set(r.production_order_id, (map.get(r.production_order_id) ?? 0) + 1)
    }
    return map
  },
}
