import {
  transferDocsRepo,
  type TransferDiff,
  type TransferDoc,
} from './transfer-docs.repo'
import type { Transfer } from './transfers.repo'
import { componentsRepo } from './components.repo'
import { productionRepo } from './production.repo'
import { lsxLinesRepo } from './lsx-lines.repo'
import { departmentsRepo } from '@/modules/core/departments/departments.repo'
import { usersRepo, type User } from '@/modules/core/users/users.repo'
import { assertAction } from '@/modules/core/rbac/rbac.service'
import { BadRequest, Conflict, NotFound } from '@/server/http'
import { vnTodayIso } from '@/lib/local-date'
import { nhanLyDo, vuongCach, type CachXuLy, type LoaiChenh } from '@/lib/pgt-nhan'
import { dangSuaCuaPhieu } from '@/lib/pgt-nhan'
import type { ChenhXuLyInput } from './transfer-diffs.schema'

/**
 * XỬ LÝ CHÊNH (B3) + PHIẾU TRẢ HÀNG LỖI (B4) — bản vẽ YGuhv8bp…, duyệt C1–C6
 * 12/12/2026. Dòng chênh sinh lúc nhận (transfer-docs.service `act nhan`);
 * ở đây chỉ bày hộp thư và đóng / mở lại. Đóng KHÔNG sửa phiếu gốc: trả sửa
 * lập phiếu PTL (kind tra_loi, nhận một nhịp — C5), giao bù đi qua trang Lập
 * phiếu (`diff_id`), phế / chấp nhận chỉ ghi vết (C4: không ghi sổ sản lượng).
 */

export type ChenhRow = {
  id: string
  doc_id: string
  doc_no: string
  lsx_id: string
  lsx_code: string
  component_id: string
  name: string
  product_code: string
  kind: LoaiChenh
  qty: number
  giao: number
  dat: number
  ly_do_loi: string | null
  ghi_chu: string | null
  from_team: string
  from_stage: string
  to_team: string
  to_stage: string
  created_at: string
  /** Ngày tuổi tính tới hôm nay (VN). */
  tuoi: number
  status: 'mo' | 'xong'
  cach: TransferDiff['cach']
  reason: string | null
  ref_doc_no: string | null
  resolved_by_name: string | null
  resolved_at: string | null
}

export type DangSuaRow = {
  ptl_id: string
  ptl_no: string
  lsx_id: string
  lsx_code: string
  name: string
  product_code: string
  /** Tổ / công đoạn đang sửa (= tổ giao của phiếu gốc). */
  team: string
  stage: string
  tra: number
  giao_lai: number
  con: number
  ngay: string
}

/** Lập phiếu điền sẵn cho phiếu NỐI: giao bù dòng Thiếu / giao lại hàng đã sửa. */
export type PhieuNoi = {
  loai: 'giao_bu' | 'giao_lai'
  /** Câu bày đầu trang Lập phiếu. */
  nhan: string
  lsx_id: string
  tu_to: string | null
  tu_cd: string
  den_to: string | null
  den_cd: string
  component_id: string
  qty: number
  diff_id: string | null
  repair_doc_id: string | null
}

export type ChenhPayload = {
  mo: ChenhRow[]
  dang_sua: DangSuaRow[]
  xong: ChenhRow[]
  stages: { code: string; label: string }[]
  today: string
}

const ngayGiua = (a: string, b: string) =>
  Math.max(0, Math.round((Date.parse(b) - Date.parse(a.slice(0, 10))) / 86400000))

async function dung(diffs: TransferDiff[]) {
  const docIds = [...new Set(diffs.map((d) => d.doc_id))]
  const lsxIds = [...new Set(diffs.map((d) => d.production_order_id))]
  const [docs, depts, stages, lines] = await Promise.all([
    transferDocsRepo.listByLsxBulk(lsxIds),
    departmentsRepo.list(),
    productionRepo.listStages(),
    Promise.all(docIds.map((id) => transferDocsRepo.listLines(id))).then((x) => x.flat()),
  ])
  const [comps, lsxs, lsxLines] = await Promise.all([
    Promise.all(lsxIds.map((id) => componentsRepo.listByLsx(id))).then((x) => x.flat()),
    Promise.all(lsxIds.map((id) => productionRepo.findById(id))),
    Promise.all(lsxIds.map((id) => lsxLinesRepo.listLines(id))).then((x) => x.flat()),
  ])
  const names = await usersRepo.displayNamesByIds(
    diffs.map((d) => d.resolved_by).filter((x): x is string => !!x),
  )
  return {
    doc: new Map(docs.map((d) => [d.id, d])),
    line: new Map(lines.map((l) => [l.id, l])),
    comp: new Map(comps.map((c) => [c.id, c])),
    lsx: new Map(lsxs.filter((x) => !!x).map((x) => [x!.id, x!])),
    sp: new Map(lsxLines.map((l) => [l.id, l.product_code])),
    team: (id: string | null) => depts.find((d) => d.id === id)?.name ?? '—',
    stage: (c: string) => stages.find((s) => s.code === c)?.label ?? c,
    stages: stages.map((s) => ({ code: s.code, label: s.label })),
    names,
  }
}

function hang(
  x: TransferDiff,
  c: Awaited<ReturnType<typeof dung>>,
  today: string,
): ChenhRow {
  const doc = c.doc.get(x.doc_id)
  const t = c.line.get(x.transfer_id)
  const comp = t ? c.comp.get(t.component_id) : undefined
  return {
    id: x.id,
    doc_id: x.doc_id,
    doc_no: doc?.doc_no ?? '',
    lsx_id: x.production_order_id,
    lsx_code: c.lsx.get(x.production_order_id)?.code ?? '',
    component_id: t?.component_id ?? '',
    name: comp?.name ?? '(dòng đã xoá)',
    product_code: comp ? (c.sp.get(comp.production_order_line_id) ?? '') : '',
    kind: x.kind,
    qty: x.qty,
    giao: t?.qty ?? 0,
    dat: t?.received_qty ?? 0,
    ly_do_loi: t?.defect_reason ? nhanLyDo(t.defect_reason) : null,
    ghi_chu: t?.diff_reason ?? null,
    from_team: c.team(doc?.from_team_id ?? null),
    from_stage: doc ? c.stage(doc.from_stage) : '',
    to_team: c.team(doc?.to_team_id ?? null),
    to_stage: doc ? c.stage(doc.to_stage) : '',
    created_at: x.created_at,
    tuoi: ngayGiua(x.created_at, today),
    status: x.status,
    cach: x.cach,
    reason: x.reason,
    ref_doc_no: x.ref_doc_id ? (c.doc.get(x.ref_doc_id)?.doc_no ?? null) : null,
    resolved_by_name: x.resolved_by ? (c.names.get(x.resolved_by) ?? null) : null,
    resolved_at: x.resolved_at,
  }
}

export const transferDiffsService = {
  /** Hộp thư Xử lý chênh: ba tab, đếm bằng chính các mảng này. */
  async list(user: User): Promise<ChenhPayload> {
    await assertAction(user, 'production.transfers.record')
    const today = vnTodayIso()
    const [mo, xongAll] = await Promise.all([
      transferDocsRepo.listDiffs({ status: 'mo' }),
      transferDocsRepo.listDiffs({ status: 'xong' }),
    ])
    // Đã xử lý: 60 ngày gần nhất, mới nhất trước.
    const xong = xongAll
      .filter((x) => x.resolved_at && ngayGiua(x.resolved_at, today) <= 60)
      .sort((a, b) => (b.resolved_at ?? '').localeCompare(a.resolved_at ?? ''))
      .slice(0, 300)
    const ptlDiffs = xongAll.filter((x) => x.cach === 'tra_sua')
    const c = await dung([...mo, ...xong, ...ptlDiffs])
    // Lỗi đang sửa: phiếu PTL còn hàng chưa giao lại.
    const dangSua: DangSuaRow[] = []
    const allDocs = [...c.doc.values()]
    for (const x of ptlDiffs) {
      const ptl = x.ref_doc_id ? c.doc.get(x.ref_doc_id) : undefined
      if (!ptl || ptl.status === 'da_huy') continue
      const tra = (await transferDocsRepo.listLines(ptl.id)).reduce(
        (a, t) => a + t.qty,
        0,
      )
      const lai = await giaoLaiCua(ptl, allDocs)
      const con = dangSuaCuaPhieu(tra, lai)
      if (con <= 0) continue
      const r = hang(x, c, today)
      dangSua.push({
        ptl_id: ptl.id,
        ptl_no: ptl.doc_no,
        lsx_id: r.lsx_id,
        lsx_code: r.lsx_code,
        name: r.name,
        product_code: r.product_code,
        team: c.team(ptl.to_team_id),
        stage: c.stage(ptl.to_stage),
        tra,
        giao_lai: lai,
        con,
        ngay: ptl.entry_date,
      })
    }
    return {
      mo: mo.map((x) => hang(x, c, today)),
      dang_sua: dangSua,
      xong: xong.map((x) => hang(x, c, today)),
      stages: c.stages,
      today,
    }
  },

  /** Điền sẵn trang Lập phiếu từ `?chenh=` (giao bù) hoặc `?sua=` (giao lại hàng sửa). */
  async phieuNoi(q: { chenh?: string; sua?: string }): Promise<PhieuNoi | null> {
    if (q.chenh) {
      const x = await transferDocsRepo.findDiff(q.chenh)
      if (!x || x.status !== 'mo' || x.kind !== 'thieu' || x.ref_doc_id) return null
      const goc = await transferDocsRepo.findById(x.doc_id)
      const t = (await transferDocsRepo.listLines(x.doc_id)).find(
        (l) => l.id === x.transfer_id,
      )
      if (!goc || !t) return null
      return {
        loai: 'giao_bu',
        nhan: `Giao bù Thiếu ${x.qty.toLocaleString('vi-VN')} của ${goc.doc_no}`,
        lsx_id: goc.production_order_id,
        tu_to: goc.from_team_id,
        tu_cd: goc.from_stage,
        den_to: goc.to_team_id,
        den_cd: goc.to_stage,
        component_id: t.component_id,
        qty: x.qty,
        diff_id: x.id,
        repair_doc_id: null,
      }
    }
    if (q.sua) {
      const ptl = await transferDocsRepo.findById(q.sua)
      if (!ptl || ptl.kind !== 'tra_loi' || ptl.status === 'da_huy') return null
      const [lines, docs] = await Promise.all([
        transferDocsRepo.listLines(ptl.id),
        transferDocsRepo.listByLsxBulk([ptl.production_order_id]),
      ])
      const tra = lines.reduce((a, l) => a + l.qty, 0)
      const con = dangSuaCuaPhieu(tra, await giaoLaiCua(ptl, docs))
      if (con <= 0 || !lines[0]) return null
      return {
        loai: 'giao_lai',
        nhan: `Giao lại hàng đã sửa của ${ptl.doc_no} — còn ${con.toLocaleString('vi-VN')}`,
        lsx_id: ptl.production_order_id,
        // PTL đi tổ nhận → tổ giao; giao lại đi ngược về.
        tu_to: ptl.to_team_id,
        tu_cd: ptl.to_stage,
        den_to: ptl.from_team_id,
        den_cd: ptl.from_stage,
        component_id: lines[0].component_id,
        qty: con,
        diff_id: null,
        repair_doc_id: ptl.id,
      }
    }
    return null
  },

  /** Số dòng chênh đang mở — số đỏ trên menu "Xử lý chênh". */
  async demMo(): Promise<number> {
    return (await transferDocsRepo.listDiffs({ status: 'mo' })).length
  },

  /**
   * Đóng một dòng chênh. Giao bù KHÔNG đi đường này — nó mở trang Lập phiếu
   * (`?chenh=`), dòng chênh đóng khi phiếu bù được nhận.
   */
  async xuLy(
    user: User,
    id: string,
    input: ChenhXuLyInput,
  ): Promise<{ ptl_no: string | null }> {
    await assertAction(user, 'production.transfers.record')
    const x = await transferDocsRepo.findDiff(id)
    if (!x) throw NotFound('Dòng chênh không tồn tại')
    if (x.status !== 'mo') throw Conflict('Dòng chênh đã có người xử lý — tải lại trang')
    const cach = input.cach as CachXuLy
    const vuong = vuongCach(x.kind, cach)
    if (vuong) throw BadRequest(vuong)
    if (cach === 'giao_bu') throw BadRequest('Giao bù lập ở trang Lập phiếu')
    if (x.ref_doc_id)
      throw BadRequest(
        'Dòng này đang có phiếu bù chờ nhận — nhận hoặc huỷ phiếu đó trước',
      )
    const now = new Date().toISOString()
    let ptl: TransferDoc | null = null
    if (cach === 'tra_sua') {
      const goc = await transferDocsRepo.findById(x.doc_id)
      const t = (await transferDocsRepo.listLines(x.doc_id)).find(
        (l) => l.id === x.transfer_id,
      )
      if (!goc || !t) throw NotFound('Phiếu gốc của dòng chênh không còn')
      ptl = await lapPhieuTra(user, goc, t, x, input.reason)
    }
    const ok = await transferDocsRepo.patchDiff(id, 'mo', {
      status: 'xong',
      cach,
      reason: input.reason,
      ref_doc_id: ptl?.id ?? null,
      resolved_by: user.id,
      resolved_at: now,
    })
    if (!ok) {
      if (ptl)
        await transferDocsRepo.patch(ptl.id, {
          status: 'da_huy',
          cancel_reason: 'Dòng chênh đã có người xử lý trước',
        })
      throw Conflict('Dòng chênh đã có người xử lý — tải lại trang')
    }
    return { ptl_no: ptl?.doc_no ?? null }
  },

  /**
   * Mở lại dòng chênh đã xử lý. Trả sửa: huỷ phiếu PTL — chặn nếu đã giao lại
   * hàng sửa. Giao bù: phiếu bù đã nhận thì phải đảo phiếu bù, không mở ở đây.
   */
  async moLai(user: User, id: string, reason: string): Promise<void> {
    await assertAction(user, 'production.transfers.record')
    const x = await transferDocsRepo.findDiff(id)
    if (!x) throw NotFound('Dòng chênh không tồn tại')
    if (x.status !== 'xong') throw BadRequest('Dòng chênh đang mở')
    if (x.cach === 'dao') throw BadRequest('Phiếu gốc đã đảo — dòng chênh không mở lại')
    if (x.cach === 'giao_bu')
      throw BadRequest(
        'Đã nhận phiếu bù — sai thì đảo phiếu bù, dòng chênh tự mở lại không được',
      )
    if (x.cach === 'tra_sua' && x.ref_doc_id) {
      const ptl = await transferDocsRepo.findById(x.ref_doc_id)
      if (ptl && ptl.status !== 'da_huy') {
        const docs = await transferDocsRepo.listByLsxBulk([ptl.production_order_id])
        if ((await giaoLaiCua(ptl, docs)) > 0)
          throw BadRequest(`Đã giao lại hàng sửa của ${ptl.doc_no} — không mở lại được`)
        await transferDocsRepo.patch(ptl.id, {
          status: 'da_huy',
          cancel_reason: `Mở lại dòng chênh: ${reason}`,
        })
      }
    }
    const ok = await transferDocsRepo.patchDiff(id, 'xong', {
      status: 'mo',
      cach: null,
      reason: null,
      ref_doc_id: null,
      resolved_by: null,
      resolved_at: null,
    })
    if (!ok) throw Conflict('Dòng chênh vừa đổi — tải lại trang')
  },
}

/** Σ số đã giao lại (phiếu thường mang `repair_doc_id`, chưa huỷ) của một PTL. */
async function giaoLaiCua(ptl: TransferDoc, docs: TransferDoc[]): Promise<number> {
  const lai = docs.filter((d) => d.repair_doc_id === ptl.id && d.status !== 'da_huy')
  let n = 0
  for (const d of lai)
    n += (await transferDocsRepo.listLines(d.id)).reduce((a, t) => a + t.qty, 0)
  return n
}

/**
 * Phiếu TRẢ HÀNG LỖI (B4, C5): hàng đi ngược tổ nhận → tổ giao, ra đời ở trạng
 * thái đã nhận. Dòng = 'return' trên (công đoạn, tổ) của tổ đang giữ hàng lỗi
 * — đúng nghĩa 0090 "trả lại".
 */
async function lapPhieuTra(
  user: User,
  goc: TransferDoc,
  t: Transfer,
  x: TransferDiff,
  reason: string,
): Promise<TransferDoc> {
  const now = new Date().toISOString()
  const ptl = await transferDocsRepo.insert({
    doc_no: await transferDocsRepo.nextDocNo('PTL'),
    production_order_id: goc.production_order_id,
    from_stage: goc.to_stage,
    from_team_id: goc.to_team_id,
    to_stage: goc.from_stage,
    to_team_id: goc.from_team_id,
    entry_date: vnTodayIso(),
    note: `Trả lỗi từ ${goc.doc_no}: ${reason}`,
    reverses_doc_id: null,
    created_by: user.id,
    kind: 'tra_loi',
    diff_id: x.id,
    status: 'da_nhan',
    received_by: user.id,
    received_at: now,
  })
  await transferDocsRepo.insertLines([
    {
      production_order_id: goc.production_order_id,
      component_id: t.component_id,
      stage: goc.to_stage,
      team_department_id: t.team_department_id,
      direction: 'return',
      entry_date: vnTodayIso(),
      qty: x.qty,
      reason: `Trả lỗi: ${reason}`.slice(0, 200),
      note: null,
      created_by: user.id,
      doc_id: ptl.id,
      received_qty: x.qty,
      diff_reason: null,
    },
  ])
  return ptl
}
