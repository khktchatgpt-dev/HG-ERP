import { assertAction } from '@/modules/core/rbac/rbac.service'
import { BadRequest, Conflict, NotFound } from '@/server/http'
import {
  countingOf,
  lyDoKhoaDem,
  parseStageMeta,
  defaultStageMeta,
  type Counting,
  type StageMeta,
} from '@/lib/stage-config'
import { spDiQuaTheoCongDoan, type SpDiQua } from '@/lib/sp-di-qua'
import { chenSau, lyDoThuTu, theoThuTu, type MucThuTu } from '@/lib/thu-tu-cong-doan'
import {
  stageConfigRepo,
  type DefectCodeRow,
  type StageFieldRow,
  type StageRow,
  type TeamRow,
} from './stage-config.repo'
import type { StageConfigPatch, StageCreateInput } from './stage-config.schema'
import type { User } from '@/modules/core/users/users.repo'

/**
 * CẤU HÌNH CÔNG ĐOẠN — B1 của docs/san-xuat-cau-hinh-thiet-ke.md (duyệt 03/11/2026).
 *
 * Một màn cho bốn thứ đang nằm ở bốn bảng: bậc đếm + ô lõi (catalog meta,
 * 0287) · tổ phụ trách (departments.stage_code, 0064) · ô riêng
 * (production_stage_fields, 0207) · mã lỗi (production_defect_codes, 0067).
 * Thêm công đoạn / đổi cách đếm / thêm ô = SỬA DỮ LIỆU, không sửa mã — mục 5
 * và 9 của bản tư vấn 03/11.
 *
 * Quyền: `production.stage.configure` — quản đốc (production.progress.track),
 * manager, admin, và thống kê (người ghi sổ, từ 21/12/2026). Xem cũng gác bằng quyền
 * này: màn này là bàn điều khiển, không phải tra cứu. "Đếm bằng" của công đoạn đã có
 * phiếu khoá với mọi người (`lyDoKhoaDem`).
 */

export type StageConfigView = {
  id: string
  code: string
  label: string
  sort_order: number
  is_active: boolean
  meta: StageMeta
  team_ids: string[]
  fields: StageFieldRow[]
  defect_codes: DefectCodeRow[]
  /** Số phiếu PBS đã ghi ở công đoạn — đổi cách đếm khi > 0 là chạm sổ cũ. */
  doc_count: number
  /** Ngày (entry_date) của phiếu ghi cuối, null khi chưa có phiếu. */
  doc_last: string | null
}

export type StageConfigPayload = {
  stages: StageConfigView[]
  teams: TeamRow[]
  /** Mã lỗi dùng chung mọi công đoạn (stage_code null). */
  shared_defect_codes: DefectCodeRow[]
  /** Mốc đếm suy ra từ cấu hình — để màn bày "ghép ở Hàn · thành phẩm lắp ráp → hoàn thiện". */
  counting: Counting
  /**
   * Công đoạn → SP có cụm KHAI đi qua nó ở hồ sơ SP (lib/sp-di-qua). Cụm chưa khai suy
   * theo nhóm vật tư nên không có ở đây.
   */
  di_qua: Record<string, SpDiQua[]>
}

function buildPayload(
  stages: StageRow[],
  teams: TeamRow[],
  fields: StageFieldRow[],
  codes: DefectCodeRow[],
  docStats: Record<string, { n: number; last: string | null }>,
  routes: Awaited<ReturnType<typeof stageConfigRepo.clusterRoutes>>,
): StageConfigPayload {
  const active = stages.filter((s) => s.is_active)
  return {
    stages: stages.map((s) => ({
      id: s.id,
      code: s.code,
      label: s.label,
      sort_order: s.sort_order,
      is_active: s.is_active,
      meta: parseStageMeta(s.code, s.meta),
      team_ids: teams.filter((t) => t.stage_code === s.code).map((t) => t.id),
      fields: fields.filter((f) => f.stage_code === s.code && f.is_active),
      defect_codes: codes.filter((d) => d.stage_code === s.code && d.is_active),
      doc_count: docStats[s.code]?.n ?? 0,
      doc_last: docStats[s.code]?.last ?? null,
    })),
    teams,
    shared_defect_codes: codes.filter((d) => d.stage_code === null && d.is_active),
    counting: countingOf(active),
    di_qua: spDiQuaTheoCongDoan(routes.cums, new Map(routes.sp.map((p) => [p.id, p]))),
  }
}

export const stageConfigService = {
  async get(user: User): Promise<StageConfigPayload> {
    await assertAction(user, 'production.stage.configure')
    const [stages, teams, fields, codes, docStats, routes] = await Promise.all([
      stageConfigRepo.listStagesAll(),
      stageConfigRepo.listTeams(),
      stageConfigRepo.listFieldsAll(),
      stageConfigRepo.listDefectCodesAll(),
      stageConfigRepo.docStatsByStage(),
      stageConfigRepo.clusterRoutes(),
    ])
    return buildPayload(stages, teams, fields, codes, docStats, routes)
  },

  /** Số dòng sổ của một công đoạn — khối "Đang dùng" ở trang công đoạn. */
  async lineCount(user: User, code: string): Promise<number> {
    await assertAction(user, 'production.stage.configure')
    return stageConfigRepo.lineCountOfStage(code)
  },

  /**
   * Sửa một công đoạn — từng phần của patch thay trọn phần đó. Trả payload mới
   * để màn vẽ lại từ cùng một nguồn.
   */
  async update(
    user: User,
    code: string,
    patch: StageConfigPatch,
  ): Promise<StageConfigPayload> {
    await assertAction(user, 'production.stage.configure')
    const stage = await stageConfigRepo.findStage(code)
    if (!stage) throw NotFound('Công đoạn không có trong danh mục')

    const stages = await stageConfigRepo.listStagesAll()
    const codes = new Set(stages.filter((s) => s.is_active).map((s) => s.code))

    if (patch.meta?.input_from && !codes.has(patch.meta.input_from)) {
      throw BadRequest('Công đoạn cấp đầu vào không có trong danh mục')
    }
    if (patch.meta?.input_from === code) {
      throw BadRequest('Công đoạn không thể tự cấp đầu vào cho chính nó')
    }
    if (patch.team_ids) {
      const teams = new Set((await stageConfigRepo.listTeams()).map((t) => t.id))
      const la = patch.team_ids.filter((id) => !teams.has(id))
      if (la.length) throw BadRequest('Có tổ không thuộc khu Sản xuất')
    }
    if (patch.is_active === false || patch.meta) {
      const docs = (await stageConfigRepo.docCountByStage())[code] ?? 0
      if (patch.is_active === false && docs > 0) {
        throw BadRequest(
          `Công đoạn đã có ${docs} phiếu sản lượng — không ngừng dùng được, chỉ bỏ khỏi lộ trình`,
        )
      }
      // Q2 (21/12/2026): đã có phiếu thì "Đếm bằng" khoá với mọi người.
      const khoa =
        patch.meta &&
        lyDoKhoaDem(
          { label: stage.label, doc_count: docs, meta: parseStageMeta(code, stage.meta) },
          patch.meta.count_level,
        )
      if (khoa) throw BadRequest(khoa)
    }
    // Đổi "Đếm bằng" ở CHỖ ĐANG ĐỨNG cũng phải giữ luật thứ tự (B2 21/12/2026) —
    // Mài đổi sang đếm bộ thì Sơn (cụm) đứng sau chặng thành phẩm. Cùng hàm màn dùng.
    const cu = parseStageMeta(code, stage.meta)
    if (patch.meta && patch.meta.count_level !== cu.count_level) {
      const truoc = stages.map(mucCua)
      const sau = truoc.map((s) =>
        s.code === code
          ? { ...s, meta: { ...s.meta, count_level: patch.meta!.count_level } }
          : s,
      )
      const why = lyDoThuTu(truoc, sau)
      if (why) throw BadRequest(why)
    }

    await stageConfigRepo.updateStage(code, {
      label: patch.label,
      meta: patch.meta,
      is_active: patch.is_active,
    })
    if (patch.team_ids) await stageConfigRepo.setTeams(code, patch.team_ids)
    if (patch.fields) await stageConfigRepo.replaceFields(code, patch.fields)
    if (patch.defect_codes)
      await stageConfigRepo.replaceDefectCodes(code, patch.defect_codes)

    return this.get(user)
  },

  /**
   * Thêm công đoạn mới, đứng ngay sau `after` (Q5 bản vẽ Lộ trình 21/12; không có
   * thì cuối danh mục). Kiểm thứ tự mới bằng CÙNG luật màn dùng (`lyDoThuTu`) TRƯỚC
   * khi ghi: thêm một công đoạn đếm cụm lên trước Hàn là đổi công đoạn ghép.
   */
  async create(user: User, input: StageCreateInput): Promise<StageConfigPayload> {
    await assertAction(user, 'production.stage.configure')
    const stages = await stageConfigRepo.listStagesAll()
    if (stages.some((s) => s.code === input.code))
      throw Conflict(`Mã công đoạn "${input.code}" đã có`, 'CODE_TAKEN')
    const after = input.after || null
    if (after && !stages.some((s) => s.code === after && s.is_active))
      throw BadRequest('Công đoạn "đứng sau" không có trong danh mục đang dùng')

    const meta = input.meta
      ? parseStageMeta(input.code, input.meta)
      : defaultStageMeta(input.code)
    const truoc = stages.map(mucCua)
    const moi: MucThuTu = { code: input.code, label: input.label, is_active: true, meta }
    const codes = chenSau(
      stages.map((s) => s.code),
      input.code,
      after,
    )
    const why = lyDoThuTu(truoc, theoThuTu([...truoc, moi], codes))
    if (why) throw BadRequest(why)

    const created = await stageConfigRepo.createStage({
      code: input.code,
      label: input.label,
      sort_order: Math.max(0, ...stages.map((s) => s.sort_order)) + 1,
      meta,
    })
    if (!created) throw Conflict(`Mã công đoạn "${input.code}" đã có`, 'CODE_TAKEN')
    try {
      await stageConfigRepo.setOrder(codes, [...stages, created])
    } catch (e) {
      console.error('[cau-hinh] xếp chỗ công đoạn mới lỗi', input.code, e)
      throw BadRequest(
        `Đã thêm "${input.label}" nhưng chưa xếp được chỗ — đang đứng cuối danh mục, dùng nút ↑ để đưa lên`,
      )
    }
    return this.get(user)
  },

  /**
   * Đổi thứ tự cả danh mục (nút ↑ ↓). `codes` phải đủ đúng các mã đang có — thiếu /
   * thừa là màn đang cầm danh mục cũ (người khác vừa thêm), bắt tải lại thay vì đoán.
   */
  async reorder(user: User, codes: string[]): Promise<StageConfigPayload> {
    await assertAction(user, 'production.stage.configure')
    const stages = await stageConfigRepo.listStagesAll()
    const co = new Set(stages.map((s) => s.code))
    if (codes.length !== stages.length || codes.some((c) => !co.has(c)))
      throw Conflict('Danh mục công đoạn vừa đổi ở máy khác — tải lại trang rồi xếp lại')
    const truoc = stages.map(mucCua)
    const why = lyDoThuTu(truoc, theoThuTu(truoc, codes))
    if (why) throw BadRequest(why)
    await stageConfigRepo.setOrder(codes, stages)
    return this.get(user)
  },
}

function mucCua(s: StageRow): MucThuTu {
  return {
    code: s.code,
    label: s.label,
    is_active: s.is_active,
    meta: parseStageMeta(s.code, s.meta),
  }
}
