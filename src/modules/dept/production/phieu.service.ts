import { z } from 'zod'
import { entriesRepo } from './entries.repo'
import { entriesService } from './entries.service'
import { entryDocLogRepo } from './entry-doc-log.repo'
import { entryDocsRepo, type EntryDoc } from './entry-docs.repo'
import { productionRepo } from './production.repo'
import { defectCodesRepo, codesForStage } from './defect-codes.repo'
import { ncrRepo } from './ncr.repo'
import { lsxDossierService, type DossierRow } from './lsx-dossier.service'
import { soDaGhiService } from './so-da-ghi.service'
import type { phieuSaveSchema } from './entries.schema'
import { departmentsRepo } from '@/modules/core/departments/departments.repo'
import type { User } from '@/modules/core/users/users.repo'
import { resolveTeamStage } from '@/lib/stage-for-dept'
import { vnTodayIso } from '@/lib/local-date'
import { COUNT_LEVEL_LABEL, countLevelOf, resolveStageConfigs } from '@/lib/stage-config'
import { khoaDong } from '@/lib/gom-dot-ma'
import type { SdgNcr } from '@/lib/so-da-ghi'
import {
  dauDoi,
  dauGoc,
  dauProblem,
  giaoVuong,
  xoaVuong,
  type TpChange,
  type TpDoc,
  type TpLine,
  type TpLog,
} from '@/lib/trang-phieu'
import { BadRequest, Forbidden, NotFound } from '@/server/http'

/**
 * TRANG PHIẾU `/thongke/phieu/<số>` (bản vẽ duyệt 08/12/2026
 * https://claude.ai/artifact/WufCimq4WxjUSDFPrzMqUX, Artboard C, Bước 4) — MỘT phiếu
 * báo sản lượng: xem, sửa đầu phiếu + dòng, lịch sử sửa, xoá. Thay màn "Sổ theo ngày".
 *
 * MỘT Ô MỘT SỐ: Phải làm · Đã làm · Đã giao tổ sau lấy nguyên ô của Hồ sơ lệnh
 * (`lsxDossierService.get`) — cùng hàm với Ghi sản lượng và Giao nhận.
 *
 * QUYỀN (Q4): sửa = ai được ghi sản lượng + quản lý; xoá phiếu = người ghi + quản lý.
 * KHOÁ (Q5): lệnh đã đóng thì phiếu chỉ xem. Lệnh và công đoạn KHÔNG đổi được.
 */
export type PhieuPayload = {
  /** Hôm nay theo giờ VN — client không đọc đồng hồ. */
  today: string
  doc: TpDoc
  lines: TpLine[]
  /** Tổ chọn được ở đầu phiếu: tổ của công đoạn này (+ tổ đang ghi nếu nằm ngoài). */
  teams: { id: string; name: string }[]
  defect_labels: Record<string, string>
  /** Gợi ý lý do lỗi của công đoạn — gõ trùng nhãn thì lưu thành mã. */
  ly_do: string[]
  /** Biên bản lỗi (0307) của phiếu, mới nhất trước. */
  ncr: SdgNcr[]
  /** Các lượt sửa, mới nhất trước. `null` = bảng lịch sử (0312) chưa bật. */
  lich_su: TpLog[] | null
  /** Phiếu kề theo thứ tự lập — nút ‹ ›. */
  ke: { truoc: string | null; sau: string | null }
  /** Lệnh đã đóng → cả phiếu chỉ xem. */
  closed: boolean
  quyen: { sua: boolean; xoa: boolean }
  /** `?lap=1`: mở sẵn dòng lập biên bản lỗi (tới từ Ghi sản lượng). */
  lap_san: boolean
}

const CLOSED = new Set(['completed', 'cancelled'])
const canAll = (u: User) => u.role === 'admin' || u.role === 'manager'
const XA = { from: '1900-01-01', to: '2999-12-31' }

type Dept = Awaited<ReturnType<typeof departmentsRepo.list>>[number]
type StageCat = Awaited<ReturnType<typeof productionRepo.listStages>>

/** Tổ chọn được cho một phiếu: tổ sản xuất gắn đúng công đoạn + tổ phiếu đang ghi. */
function toCuaPhieu(
  depts: Dept[],
  stagesCat: StageCat,
  stage: string,
  hienTai: string | null,
): { id: string; name: string }[] {
  return depts
    .filter(
      (d) =>
        d.id === hienTai ||
        (d.workspace_id === 'production' && resolveTeamStage(d, stagesCat) === stage),
    )
    .map((d) => ({ id: d.id, name: d.name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
}

/** Dòng của phiếu kèm ô Hồ sơ lệnh — dùng chung cho đọc trang và gác xoá. */
async function napDong(user: User, doc: Pick<EntryDoc, 'id' | 'production_order_id'>) {
  const [entries, dossier] = await Promise.all([
    entriesRepo.listForReview({ ...XA, docId: doc.id }),
    lsxDossierService.get(user, doc.production_order_id).catch(() => null),
  ])
  // Thống kê làm theo TỔNG của mã trên cả lệnh, không chia đợt (chủ dự án 10/12/2026):
  // lệnh lưu mỗi mã × đợt một dòng, nên một chi tiết có thể nằm ở nhiều dòng lệnh. Trang
  // phiếu gom các dòng đó theo (mã, loại, cụm, tên) — CÙNG khoá với Bảng chi tiết — để
  // bày Cần / Đã làm của chi tiết trên cả lệnh và xếp dòng theo mã, không theo đợt.
  const khoaCt = (code: string, r: DossierRow) =>
    `${code}|${khoaDong({ kind: r.tier, cluster: r.cluster, name: r.name })}`
  const rowById = new Map<
    string,
    { row: DossierRow; code: string; name: string; khoa: string; thuTu: number }
  >()
  const cungCt = new Map<string, DossierRow[]>()
  const thuTuMa = new Map<string, number>()
  dossier?.lines.forEach((l, i) => {
    if (!thuTuMa.has(l.product_code)) thuTuMa.set(l.product_code, i)
    for (const r of l.rows) {
      const khoa = khoaCt(l.product_code, r)
      cungCt.set(khoa, [...(cungCt.get(khoa) ?? []), r])
      rowById.set(r.id, {
        row: r,
        code: l.product_code,
        name: l.product_name,
        khoa,
        thuTu: i,
      })
    }
  })
  /** Thứ tự của chi tiết trong bảng: dòng ĐỨNG TRÊN NHẤT trong các dòng của nó ở phiếu. */
  const thuTuCt = new Map<string, number>()
  for (const e of entries) {
    const khoa = rowById.get(e.component_id)?.khoa
    if (!khoa) continue
    const s = e.component_sort ?? 9999
    if (s < (thuTuCt.get(khoa) ?? Infinity)) thuTuCt.set(khoa, s)
  }
  const r2 = (n: number) => Math.round(n * 100) / 100
  const lines = entries
    .map((e) => {
      const hit = rowById.get(e.component_id)
      const cell = hit?.row.cells[e.stage]
      // Cùng chi tiết ở các dòng lệnh khác của mã, có đi qua công đoạn này.
      const cung = hit ? (cungCt.get(hit.khoa) ?? [hit.row]) : []
      const coO = cung.filter((r) => r.cells[e.stage])
      const line: TpLine = {
        id: e.id,
        component_id: e.component_id,
        product_code: hit?.code ?? null,
        // Hồ sơ lệnh lùi về mã khi SP không có tên — trùng mã thì khỏi bày lặp.
        product_name: hit && hit.name !== hit.code ? hit.name : null,
        name: e.component_name ?? '?',
        cluster: e.component_cluster,
        sort: e.component_sort ?? 9999,
        needed: hit ? hit.row.total_needed : null,
        done: cell ? cell.done : null,
        needed_ma: hit
          ? r2((cell ? coO : cung).reduce((t, r) => t + r.total_needed, 0))
          : null,
        done_ma: cell ? r2(coO.reduce((t, r) => t + r.cells[e.stage].done, 0)) : null,
        shipped: cell ? cell.shipped : null,
        qty: e.qty,
        defect: e.defect_qty,
        rework: e.rework_qty ?? 0,
        kg: e.kg,
        dm_kg: e.component_dm_kg,
        note: e.note ?? '',
        defect_code: e.defect_code,
        defect_reason: e.defect_reason ?? '',
      }
      return {
        line,
        ma: hit ? (thuTuMa.get(hit.code) ?? 9999) : 9999,
        ct: hit ? (thuTuCt.get(hit.khoa) ?? 9999) : (e.component_sort ?? 9999),
        khoa: hit?.khoa ?? '',
        thuTu: hit?.thuTu ?? 9999,
        at: e.created_at,
      }
    })
    // Thứ tự MÃ trên lệnh → thứ tự chi tiết trong Bảng chi tiết → các dòng của CÙNG chi
    // tiết đứng liền nhau (dòng ghi thêm, dòng máy tự chia sang dòng lệnh sau).
    .sort(
      (a, b) =>
        a.ma - b.ma ||
        a.ct - b.ct ||
        a.khoa.localeCompare(b.khoa) ||
        a.thuTu - b.thuTu ||
        a.at.localeCompare(b.at) ||
        a.line.id.localeCompare(b.line.id),
    )
    .map((x) => x.line)
  return { lines, lsxStatus: dossier?.lsx.status ?? null }
}

export const phieuService = {
  /** Đọc một phiếu theo SỐ. `null` = không có phiếu số đó (đã xoá / gõ sai). */
  async get(
    user: User,
    docNo: string,
    opts: { lap?: boolean } = {},
  ): Promise<PhieuPayload | null> {
    const doc = await entryDocsRepo.findFullByNo(docNo.trim())
    if (!doc) return null

    // Bảy lượt đọc không cần nhau — chạy song song.
    const [nap, ncrs, lichSu, ke, depts, stagesCat, codes, duocSua] = await Promise.all([
      napDong(user, doc),
      ncrRepo.listByDocs([doc.id]),
      entryDocLogRepo.listByDoc(doc.id),
      entryDocsRepo.neighbors(doc),
      departmentsRepo.list(),
      productionRepo.listStages(),
      defectCodesRepo.listActive(),
      soDaGhiService.duocSua(user),
    ])
    const closed = CLOSED.has(doc.lsx_status ?? nap.lsxStatus ?? '')
    const cfg = resolveStageConfigs(stagesCat)

    return {
      today: vnTodayIso(),
      doc: {
        id: doc.id,
        doc_no: doc.doc_no,
        lsx_id: doc.production_order_id,
        lsx_code: doc.lsx_code ?? '?',
        lsx_status: doc.lsx_status,
        stage: doc.stage,
        stage_label: stagesCat.find((s) => s.code === doc.stage)?.label ?? doc.stage,
        count_label: COUNT_LEVEL_LABEL[countLevelOf(cfg, doc.stage)],
        team_id: doc.team_department_id,
        team_name: doc.team_name,
        entry_date: doc.entry_date,
        shift: doc.shift,
        worker_count: doc.worker_count,
        hours_per_worker: doc.hours_per_worker,
        labor_hours: doc.labor_hours,
        note: doc.note,
        nhap_bu: doc.nhap_bu,
        created_by: doc.created_by,
        created_by_name: doc.created_by_name,
        created_at: doc.created_at,
      },
      lines: nap.lines,
      teams: toCuaPhieu(depts, stagesCat, doc.stage, doc.team_department_id),
      defect_labels: Object.fromEntries(codes.map((c) => [c.code, c.label])),
      ly_do: codesForStage(codes, doc.stage).map((c) => c.label),
      ncr: ncrs
        .filter((n) => n.doc_id)
        .map((n) => ({
          id: n.id,
          code: n.code,
          doc_id: n.doc_id!,
          cancelled_at: n.cancelled_at,
          cancel_reason: n.cancel_reason,
          lines: n.lines,
        })),
      lich_su: lichSu,
      ke,
      closed,
      quyen: {
        sua: !closed && duocSua,
        xoa: canAll(user) || doc.created_by === user.id,
      },
      lap_san: !!opts.lap,
    }
  },

  /**
   * "Lưu thay đổi": đầu phiếu (chỉ ô đã đổi) + sửa dòng + xoá dòng. GÁC TRƯỚC, GHI
   * SAU — kiểm xong cả đầu phiếu lẫn dòng rồi mới ghi thứ đầu tiên.
   *
   * Dòng mang bản chép NGÀY và TỔ của đầu phiếu (sổ tổng, năng suất đọc thẳng dòng)
   * → đổi hai ô đó là đổi luôn mọi dòng của phiếu.
   */
  async save(
    user: User,
    docId: string,
    input: z.infer<typeof phieuSaveSchema>,
  ): Promise<{ doi: number }> {
    const doc = await entryDocsRepo.findById(docId)
    if (!doc) throw NotFound('Phiếu không còn — có thể ai đó vừa xoá')
    if (!(await soDaGhiService.duocSua(user)))
      throw Forbidden('Chỉ người được ghi sản lượng hoặc quản lý sửa được phiếu')
    const lsx = await productionRepo.findById(doc.production_order_id)
    if (lsx && CLOSED.has(lsx.status))
      throw BadRequest('Lệnh đã hoàn thành — phiếu không sửa được nữa')

    // ── Đầu phiếu: so với phiếu THẬT (không tin "trước" của client) ──
    const sau = { ...doc, ...input.dau, team_id: doc.team_department_id }
    if (input.dau.team_department_id) sau.team_id = input.dau.team_department_id
    const [depts, stagesCat] = await Promise.all([
      departmentsRepo.list(),
      productionRepo.listStages(),
    ])
    const teams = toCuaPhieu(depts, stagesCat, doc.stage, doc.team_department_id)
    const tenTo = (id: string | null) => teams.find((t) => t.id === id)?.name ?? ''
    const truoc = { ...doc, team_id: doc.team_department_id }
    const dau = dauGoc(sau)
    const { gui, doi: doiDau } = dauDoi(truoc, dau, tenTo)
    if (Object.keys(gui).length) {
      const vuong = dauProblem(dau, vnTodayIso())
      if (vuong) throw BadRequest(`Chưa lưu được: ${vuong.msg}`)
      if (gui.team_department_id && !teams.some((t) => t.id === gui.team_department_id))
        throw BadRequest('Tổ này không làm công đoạn của phiếu')
    }

    // ── Dòng ──
    const plan = await soDaGhiService.chuanBi(
      user,
      { edits: input.edits, deletes: input.deletes },
      { docId },
    )
    const changes: TpChange[] = [
      ...doiDau.map(({ nhan, truoc: t, sau: s }) => ({ nhan, truoc: t, sau: s })),
      ...(plan.doiTheoPhieu.get(docId) ?? []),
    ]
    if (!changes.length) return { doi: 0 }

    // ── Ghi ──
    if (Object.keys(gui).length) {
      await entryDocsRepo.patch(docId, gui)
      const chep: Parameters<typeof entriesRepo.patchByDoc>[1] = {}
      if (gui.entry_date) chep.entry_date = gui.entry_date
      if (gui.team_department_id) chep.team_department_id = gui.team_department_id
      try {
        if (Object.keys(chep).length) await entriesRepo.patchByDoc(docId, chep)
      } catch (e) {
        // Dòng chưa đổi theo → trả đầu phiếu về như cũ, kẻo đầu một ngày dòng một ngày.
        await entryDocsRepo
          .patch(docId, {
            entry_date: doc.entry_date,
            team_department_id: doc.team_department_id,
          })
          .catch(() => {})
        throw e
      }
    }
    await soDaGhiService.thucHien(user, plan, {
      reason: input.reason || null,
      entryDate: gui.entry_date,
    })
    await entryDocLogRepo.insert({
      doc_id: docId,
      changes,
      reason: input.reason || null,
      actor_id: user.id,
    })
    return { doi: changes.length }
  },

  /**
   * Xoá phiếu + mọi dòng. Thêm MỘT cửa gác trên `entriesService.deleteDoc` (người ghi
   * + quản lý · lệnh chưa đóng · không có biên bản lỗi): hàng đã GIAO tổ sau thì
   * không xoá sổ đã làm ra nó — đảo phiếu giao trước.
   */
  async delete(user: User, docId: string): Promise<void> {
    const doc = await entryDocsRepo.findById(docId)
    if (!doc) throw NotFound('Phiếu báo sản lượng không tồn tại')
    const { lines } = await napDong(user, doc)
    const giao = giaoVuong(lines)
    if (giao.length) {
      const vi = xoaVuong({
        closed: false,
        duocXoa: true,
        nguoiGhi: null,
        ncr: null,
        giao,
      })
      throw BadRequest(`Chưa xoá được phiếu: ${vi}`)
    }
    await entriesService.deleteDoc(user, docId)
  },
}
