import type { z } from 'zod'
import { ncrRepo, type Ncr } from './ncr.repo'
import type { ncrCancelSchema, ncrCreateSchema } from './ncr.schema'
import { entryDocsRepo } from './entry-docs.repo'
import { entriesRepo } from './entries.repo'
import { lsxLinesRepo } from './lsx-lines.repo'
import { defectCodesRepo } from './defect-codes.repo'
import { assertAction } from '@/modules/core/rbac/rbac.service'
import type { User } from '@/modules/core/users/users.repo'
import { coLoi, type NcrLine } from '@/lib/bien-ban-loi'
import { isDraftStatus, type SdgDocStatus } from '@/lib/so-da-ghi'
import { BadRequest, NotFound } from '@/server/http'

/**
 * BIÊN BẢN XỬ LÝ SẢN PHẨM LỖI (NCR) bậc 1 — bản vẽ
 * https://claude.ai/artifact/61sckCd7E3HewzPdATuCoH, duyệt Q1–Q7 28/11/2026.
 * Lập từ MỘT phiếu báo sản lượng chính thức; chụp mọi dòng có Lỗi / Sửa lại;
 * không duyệt trên phần mềm (mục 4–10 ghi tay trên giấy); huỷ có lý do, không xoá.
 * Quyền: cùng quyền ghi sổ (`production.entries.record`) — ai ghi được sổ thì lập
 * được biên bản cho sổ đó.
 */
export const ncrService = {
  async create(user: User, input: z.infer<typeof ncrCreateSchema>): Promise<Ncr> {
    await assertAction(user, 'production.entries.record')
    const doc = await entryDocsRepo.findById(input.doc_id)
    if (!doc) throw NotFound('Phiếu báo sản lượng không tồn tại')
    if (isDraftStatus(doc.status as SdgDocStatus))
      throw BadRequest('Phiếu còn nháp — ghi chính thức phiếu trước rồi mới lập biên bản')

    const [entries, cu, orderLines, codes] = await Promise.all([
      entriesRepo.listByDoc(doc.id),
      ncrRepo.findActiveByDoc(doc.id),
      lsxLinesRepo.listLines(doc.production_order_id),
      defectCodesRepo.listActive(),
    ])
    if (cu) throw BadRequest(`Phiếu ${doc.doc_no} đã có biên bản ${cu.code}`)
    const loi = entries.filter((e) =>
      coLoi({ defect: e.defect_qty, rework: e.rework_qty }),
    )
    if (loi.length === 0)
      throw BadRequest(
        `Phiếu ${doc.doc_no} không có dòng Lỗi / Sửa lại nào — không có gì để lập biên bản`,
      )

    const spCuaDong = new Map(orderLines.map((l) => [l.id, l]))
    const nhan = new Map(codes.map((c) => [c.code, c.label]))
    const lines: NcrLine[] = loi.map((e) => {
      const sp = e.component_line_id ? spCuaDong.get(e.component_line_id) : undefined
      return {
        entry_id: e.id,
        product_code: sp?.product_code ?? null,
        product_name: sp?.name_vi ?? null,
        name: e.component_name ?? '?',
        cluster: e.component_cluster,
        qty: e.qty,
        defect: e.defect_qty,
        rework: e.rework_qty ?? 0,
        reason: (
          (e.defect_code ? nhan.get(e.defect_code) : null) ??
          e.defect_reason ??
          ''
        ).trim(),
      }
    })

    const code = await ncrRepo.nextCode()
    try {
      return await ncrRepo.insert({
        code,
        doc_id: doc.id,
        doc_no: doc.doc_no,
        production_order_id: doc.production_order_id,
        stage: doc.stage,
        team_department_id: doc.team_department_id,
        entry_date: doc.entry_date,
        detector: input.detector?.trim() || null,
        description: input.description?.trim() || null,
        severity: input.severity ?? null,
        lines,
        created_by: user.id,
      })
    } catch (e) {
      if (e instanceof Error && e.message === 'NCR_DOC_TAKEN')
        throw BadRequest(
          `Phiếu ${doc.doc_no} vừa được lập biên bản ở máy khác — tải lại trang`,
        )
      throw e
    }
  },

  async cancel(
    user: User,
    id: string,
    input: z.infer<typeof ncrCancelSchema>,
  ): Promise<void> {
    await assertAction(user, 'production.entries.record')
    const ncr = await ncrRepo.findById(id)
    if (!ncr) throw NotFound('Biên bản không tồn tại')
    if (ncr.cancelled_at) throw BadRequest(`Biên bản ${ncr.code} đã huỷ trước đó`)
    const ok = await ncrRepo.cancel(id, user.id, input.reason.trim())
    if (!ok)
      throw BadRequest(`Biên bản ${ncr.code} vừa được huỷ ở máy khác — tải lại trang`)
  },
}
