import { z } from 'zod'
import { entriesRepo, type ProductionEntry } from './entries.repo'
import { entryEditLogRepo } from './entry-edit-log.repo'
import { entryDocLogRepo } from './entry-doc-log.repo'
import { entryDocsRepo } from './entry-docs.repo'
import { productionRepo } from './production.repo'
import { defectCodesRepo } from './defect-codes.repo'
import { ncrRepo } from './ncr.repo'
import type { soDaGhiSaveSchema } from './entries.schema'
import { canAction } from '@/modules/core/rbac/rbac.service'
import type { User } from '@/modules/core/users/users.repo'
import { scaleKg } from '@/lib/so-da-ghi'
import {
  doiCuaDong,
  doiXoaDong,
  laLyDo,
  soGoc,
  type TpChange,
  type TpSo,
} from '@/lib/trang-phieu'
import { BadRequest, Forbidden, NotFound } from '@/server/http'

/**
 * SỬA DÒNG SỔ ĐÃ GHI — một lượt "Lưu thay đổi": sửa số trên dòng đã có + xoá dòng.
 * Hai nơi gọi: TRANG PHIẾU `/thongke/phieu/<số>` (qua `phieuService.save`, kèm đầu
 * phiếu) và ngăn sửa nhanh của Sổ công đoạn (`save`). Màn "Sổ theo ngày" từng đọc số
 * ở đây đã gỡ 08/12/2026 (Bước 4 bản vẽ WufCimq4…) — trang phiếu thay nó.
 *
 * GÁC TRƯỚC, GHI SAU, tách hai hàm: `chuanBi` kiểm hết và dựng kế hoạch ghi, không
 * chạm DB; `thucHien` mới ghi. Một dòng bị chặn thì không dòng nào được ghi — người
 * dùng không phải đoán dòng nào đã vào. Trang phiếu nhờ thế kiểm được CẢ đầu phiếu
 * lẫn dòng rồi mới ghi thứ gì.
 *
 * QUYỀN (Q4, 08/12/2026): SỬA (gồm xoá một dòng trong phiếu) = ai được ghi sản lượng
 * (`production.entries.record`) + quản lý — ba thống kê sửa được phiếu của nhau.
 * XOÁ HẾT dòng của một phiếu là xoá phiếu: chỉ người ghi phiếu + quản lý.
 * Khoá duy nhất: LỆNH ĐÃ ĐÓNG (chốt sổ ngày đã gỡ 08/12/2026).
 */

const CLOSED = new Set(['completed', 'cancelled'])
const canAll = (u: User) => u.role === 'admin' || u.role === 'manager'

type Row = ProductionEntry & { dm_kg: number | null; component_name: string | null }
type Patch = { id: string; fields: Parameters<typeof entriesRepo.update>[1] }

/** Kế hoạch ghi của một lượt lưu — đã qua mọi cửa gác. */
export type SuaDongPlan = {
  byId: Map<string, Row>
  patches: Patch[]
  deletes: string[]
  /** Phiếu sẽ HẾT dòng sau lượt này → xoá luôn đầu phiếu. */
  docsEmptied: string[]
  /** Câu "đã đổi gì" theo phiếu — nhật ký sửa phiếu (0312). */
  doiTheoPhieu: Map<string, TpChange[]>
}

type SuaDongInput = Pick<z.infer<typeof soDaGhiSaveSchema>, 'edits' | 'deletes'>

/** Dòng sổ → hình mà `lib/trang-phieu` so trước / sau. */
const hinh = (r: Row) => ({
  qty: r.qty,
  defect: r.defect_qty,
  rework: r.rework_qty ?? 0,
  note: r.note ?? '',
  defect_code: r.defect_code,
  defect_reason: r.defect_reason ?? '',
})

export const soDaGhiService = {
  /** Ai sửa được sổ đã ghi (Q4) — trang phiếu dùng chung để ẩn / hiện ô vàng. */
  async duocSua(user: User): Promise<boolean> {
    return canAll(user) || (await canAction(user, 'production.entries.record'))
  },

  /**
   * Kiểm + dựng kế hoạch. `docId` (trang phiếu): mọi dòng phải thuộc đúng phiếu đó,
   * và không được xoá hết dòng (việc đó là nút Xoá phiếu).
   */
  async chuanBi(
    user: User,
    input: SuaDongInput,
    opts: { docId?: string } = {},
  ): Promise<SuaDongPlan> {
    const ids = [...new Set([...input.edits.map((e) => e.id), ...input.deletes])]
    const rows = (await entriesRepo.listByIdsWithDm(ids)) as Row[]
    const byId = new Map(rows.map((r) => [r.id, r]))
    if (rows.length !== ids.length)
      throw NotFound(
        'Có dòng sổ không còn — có thể ai đó vừa xoá. Tải lại trang rồi sửa lại.',
      )
    if (opts.docId && rows.some((r) => r.doc_id !== opts.docId))
      throw BadRequest('Có dòng không thuộc phiếu này — tải lại trang rồi sửa lại.')

    if (ids.length && !(await this.duocSua(user)))
      throw Forbidden('Chỉ người được ghi sản lượng hoặc quản lý sửa được sổ')

    const lsxCache = new Map<string, string | null>()
    for (const r of rows) {
      if (!lsxCache.has(r.production_order_id))
        lsxCache.set(
          r.production_order_id,
          (await productionRepo.findById(r.production_order_id))?.status ?? null,
        )
      if (CLOSED.has(lsxCache.get(r.production_order_id) ?? ''))
        throw BadRequest('Lệnh đã đóng — sổ khoá, không sửa / xoá được')
    }

    // Xoá HẾT dòng của một phiếu = xoá phiếu: luật của nút Xoá phiếu (người ghi +
    // quản lý; phiếu đang có biên bản lỗi còn hiệu lực thì chặn — 0307, Q3 bản vẽ
    // 61sckCd7…). Gác ở đây, trước mọi lượt ghi.
    const xoaTheoPhieu = new Map<string, number>()
    for (const id of input.deletes) {
      const docId = byId.get(id)?.doc_id
      if (docId) xoaTheoPhieu.set(docId, (xoaTheoPhieu.get(docId) ?? 0) + 1)
    }
    const docsEmptied: string[] = []
    for (const [docId, n] of xoaTheoPhieu) {
      if ((await entriesRepo.listByDoc(docId)).length > n) continue
      if (opts.docId)
        throw BadRequest('Xoá hết dòng là xoá phiếu — dùng nút Xoá phiếu ở đầu trang')
      const doc = await entryDocsRepo.findById(docId)
      if (doc && !canAll(user) && doc.created_by !== user.id)
        throw Forbidden(
          `Xoá hết dòng sẽ xoá phiếu ${doc.doc_no} — chỉ người ghi phiếu hoặc quản lý xoá được`,
        )
      const ncr = await ncrRepo.findActiveByDoc(docId)
      if (ncr)
        throw BadRequest(
          `Xoá hết dòng sẽ xoá phiếu ${ncr.doc_no} đang có biên bản lỗi ${ncr.code} — huỷ biên bản trước, hoặc giữ lại ít nhất một dòng`,
        )
      docsEmptied.push(docId)
    }

    const codes = await defectCodesRepo.listActive()
    const codeByLabel = new Map(codes.map((c) => [c.label.toLowerCase(), c.code]))
    const labelByCode = new Map(codes.map((c) => [c.code, c.label]))
    const labelOf = (c: string) => labelByCode.get(c)
    const deleting = new Set(input.deletes)
    const doiTheoPhieu = new Map<string, TpChange[]>()
    const ghiDoi = (r: Row, doi: TpChange[]) => {
      if (!r.doc_id || !doi.length) return
      doiTheoPhieu.set(r.doc_id, [...(doiTheoPhieu.get(r.doc_id) ?? []), ...doi])
    }

    const patches: Patch[] = []
    for (const e of input.edits) {
      if (deleting.has(e.id)) continue
      const r = byId.get(e.id)!
      const goc = hinh(r)
      const qty = e.qty ?? r.qty
      const defect = e.defect_qty ?? r.defect_qty
      const rework = e.rework_qty ?? goc.rework
      if (qty <= 0 && defect <= 0 && rework <= 0)
        throw BadRequest('Dòng không còn số nào — bấm Xoá dòng thay vì để 0')

      const fields: Patch['fields'] = {}
      if (e.qty != null && e.qty !== r.qty) {
        fields.qty = qty
        fields.kg = scaleKg(r.kg, r.qty, qty, r.dm_kg)
      }
      if (e.defect_qty != null && e.defect_qty !== r.defect_qty)
        fields.defect_qty = defect
      if (e.rework_qty != null && e.rework_qty !== goc.rework) fields.rework_qty = rework
      if (e.worker_name != null && (e.worker_name || null) !== r.worker_name)
        fields.worker_name = e.worker_name || null

      // Ô chữ là LÝ DO khi có Lỗi hoặc Sửa lại (mã lý do dùng chung cho phế và sửa
      // lại — cùng luật entryLineSchema), ngược lại là GHI CHÚ. Đổi nghĩa ô chữ mà
      // không gõ gì thì giá trị "trước" của nó là rỗng (ghi chú → lý do).
      const sauLyDo = laLyDo({ defect, rework })
      const truoc = soGoc(goc, labelOf)
      const chuGoc = sauLyDo ? (laLyDo(goc) ? truoc.chu : '') : goc.note
      if (sauLyDo) {
        if (e.text != null && e.text !== chuGoc) {
          const code = codeByLabel.get(e.text.toLowerCase()) ?? null
          fields.defect_code = code
          fields.defect_reason = code ? null : e.text || null
        }
        if (!(e.text != null ? e.text : chuGoc).trim())
          throw BadRequest('Có Lỗi / Sửa lại thì phải ghi lý do')
      } else {
        if (laLyDo(goc) || r.defect_code || r.defect_reason) {
          fields.defect_code = null
          fields.defect_reason = null
        }
        if (e.text != null && e.text !== goc.note) fields.note = e.text || null
      }
      if (!Object.keys(fields).length) continue
      patches.push({ id: e.id, fields })

      const sau: TpSo = { qty, defect, rework, chu: e.text != null ? e.text : chuGoc }
      ghiDoi(r, doiCuaDong(r.component_name ?? '?', { ...truoc, chu: chuGoc }, sau))
    }
    for (const id of input.deletes) {
      const r = byId.get(id)!
      ghiDoi(r, [doiXoaDong(r.component_name ?? '?', r)])
    }

    return { byId, patches, deletes: input.deletes, docsEmptied, doiTheoPhieu }
  },

  /**
   * Ghi theo kế hoạch. `entryDate`: ngày ghi sổ MỚI khi cùng lượt đó trang phiếu đổi
   * ngày — nhật ký 0308 phải mang ngày mới, không thì dấu "đã sửa" rơi vào ngày cũ.
   */
  async thucHien(
    user: User,
    plan: SuaDongPlan,
    opts: { reason?: string | null; entryDate?: string } = {},
  ): Promise<{ updated: number; deleted: number; docs_removed: number }> {
    for (const p of plan.patches) await entriesRepo.update(p.id, p.fields)
    for (const id of plan.deletes) await entriesRepo.delete(id)

    // Nhật ký sửa sổ (0308): dòng đổi SỐ (đạt / lỗi) — số trước → sau + lý do.
    // Sau khi ghi xong, nuốt lỗi trong repo: việc người dùng bấm đã thành.
    await entryEditLogRepo.insert(
      plan.patches
        .filter((p) => p.fields.qty != null || p.fields.defect_qty != null)
        .map((p) => {
          const r = plan.byId.get(p.id)!
          return {
            entry_id: r.id,
            production_order_id: r.production_order_id,
            stage: r.stage,
            entry_date: opts.entryDate ?? r.entry_date,
            qty_before: r.qty,
            qty_after: p.fields.qty ?? r.qty,
            defect_before: r.defect_qty,
            defect_after: p.fields.defect_qty ?? r.defect_qty,
            reason: opts.reason ?? null,
            actor_id: user.id,
          }
        }),
    )

    for (const docId of plan.docsEmptied) await entryDocsRepo.delete(docId)
    return {
      updated: plan.patches.length,
      deleted: plan.deletes.length,
      docs_removed: plan.docsEmptied.length,
    }
  },

  /** "Lưu" của ngăn sửa nhanh ở Sổ công đoạn — chỉ dòng, không đầu phiếu. */
  async save(
    user: User,
    input: z.infer<typeof soDaGhiSaveSchema>,
  ): Promise<{ updated: number; deleted: number; docs_removed: number }> {
    const plan = await this.chuanBi(user, input)
    const out = await this.thucHien(user, plan, { reason: input.reason ?? null })
    // Lịch sử sửa của từng phiếu (0312) — phiếu vừa bị xoá thì không còn gì để ghi.
    const xoa = new Set(plan.docsEmptied)
    for (const [docId, changes] of plan.doiTheoPhieu) {
      if (xoa.has(docId)) continue
      await entryDocLogRepo.insert({
        doc_id: docId,
        changes,
        reason: input.reason ?? null,
        actor_id: user.id,
      })
    }
    return out
  },
}
