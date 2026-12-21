import { productionRepo } from './production.repo'
import { giaCongCacLenh } from './gia-cong-cac-lenh'
import { GC_TEN } from '@/lib/so-cong-doan'
import { entriesRepo } from './entries.repo'
import { entryDocsRepo } from './entry-docs.repo'
import { entryEditLogRepo } from './entry-edit-log.repo'
import { lsxDossierService } from './lsx-dossier.service'
import { departmentsRepo } from '@/modules/core/departments/departments.repo'
import type { User } from '@/modules/core/users/users.repo'
import { vnTodayIso } from '@/lib/local-date'
import { isDraftStatus, type SdgDocStatus } from '@/lib/so-da-ghi'
import { ngayTrongThang } from '@/lib/so-cong-doan'
import { khoaO, type SlnLine } from '@/lib/so-lenh-ngay'

/**
 * SỔ CÔNG ĐOẠN · TRANG MỘT LỆNH (bản vẽ 01/12/2026 GDwpPjrf…, artboard B bản 2 + C).
 *
 * Cần · Đã làm: nguyên ô Hồ sơ lệnh (`lsxDossierService.get`) — ba màn một số.
 * Ô ngày: Σ đạt CHÍNH THỨC (phiếu nháp chưa vào số) của dòng ở công đoạn trong
 * ngày. Kèm các dòng sổ của từng ô để ngăn sửa nhanh gọi lại đúng API "Lưu thay
 * đổi" của Sổ theo ngày — không có đường ghi mới.
 */
export type SclDong = {
  id: string
  doc_id: string | null
  doc_no: string | null
  team: string | null
  nguoi: string | null
  qty: number
  defect: number
  /** Người dùng này sửa được (người ghi, hoặc quản đốc / admin). */
  sua: boolean
  /**
   * Dòng "Gia công ngoài": các phiếu PGC đem đạt về trong ngày (cả lệnh, không tách
   * theo chi tiết — số đạt được rót xuống chi tiết bằng công thức). Sửa ở phiếu đó.
   */
  gc_phieu?: string[]
  /** Lần sửa số gần nhất (nhật ký 0308) — ngăn bày "đã sửa a → b · ai · lý do". */
  sua_cuoi: {
    qty_before: number
    qty_after: number
    defect_before: number
    defect_after: number
    reason: string | null
    ai: string | null
    luc: string
  } | null
}

export type SoCongDoanLenhPayload = {
  today: string
  /** yyyy-mm */
  thang: string
  ngay: string[]
  lsx: { id: string; code: string; customer: string | null; status: string }
  lenh_khac: { id: string; code: string }[]
  /** Công đoạn lệnh đi qua, theo danh mục; `bac` = bậc đếm. */
  stages: { code: string; label: string; bac: 'part' | 'cluster' | 'unit' }[]
  lines: SlnLine[]
  /** `${row}|${stage}` → ngày → Σ đạt chính thức. */
  o: Record<string, Record<string, number>>
  /** `${row}|${stage}|${ngày}` → dòng sổ của ô. */
  dong: Record<string, SclDong[]>
  /** Ngày sổ gần nhất của lệnh (mọi tháng). */
  ghi_cuoi: string | null
  closed: boolean
}

const THANG = /^\d{4}-\d{2}$/
const CLOSED = new Set(['completed', 'cancelled'])

export const soCongDoanLenhService = {
  async load(
    user: User,
    lsxId: string,
    q: { thang?: string },
  ): Promise<SoCongDoanLenhPayload> {
    const today = vnTodayIso()
    const [d, all, active, depts, gcs] = await Promise.all([
      lsxDossierService.get(user, lsxId),
      entriesRepo.listByLsxWithStatus(lsxId),
      productionRepo.listActive(),
      departmentsRepo.list(),
      giaCongCacLenh([lsxId]),
    ])
    const chinh = all.filter((e) => !isDraftStatus(e.doc_status as SdgDocStatus))
    const ghiCuoi = chinh.reduce<string | null>(
      (m, e) => (Number(e.qty) > 0 && (!m || e.entry_date > m) ? e.entry_date : m),
      null,
    )
    const thang =
      q.thang && THANG.test(q.thang) && q.thang <= today.slice(0, 7)
        ? q.thang
        : (ghiCuoi ?? today).slice(0, 7)
    const ngay = ngayTrongThang(thang)
    const trong = chinh.filter(
      (e) => e.entry_date >= ngay[0] && e.entry_date <= ngay[ngay.length - 1],
    )

    const [docs, edits] = await Promise.all([
      entryDocsRepo.listByIds([
        ...new Set(trong.map((e) => e.doc_id).filter((x): x is string => !!x)),
      ]),
      entryEditLogRepo.listByLsx(lsxId, ngay[0], ngay[ngay.length - 1]),
    ])
    // Mới nhất trước → giữ lần đầu gặp của mỗi dòng sổ.
    const suaCuoi = new Map<string, (typeof edits)[number]>()
    for (const x of edits) if (!suaCuoi.has(x.entry_id)) suaCuoi.set(x.entry_id, x)
    const docNo = new Map(docs.map((x) => [x.id, x.doc_no]))
    const tenTo = new Map(depts.map((x) => [x.id, x.name]))
    const canAll = user.role === 'admin' || user.role === 'manager'
    const closed = CLOSED.has(d.lsx.status)

    const o: Record<string, Record<string, number>> = {}
    const dong: Record<string, SclDong[]> = {}
    for (const e of trong) {
      const k = khoaO(e.component_id, e.stage)
      const m = (o[k] ??= {})
      m[e.entry_date] = Math.round(((m[e.entry_date] ?? 0) + Number(e.qty)) * 100) / 100
      ;(dong[`${k}|${e.entry_date}`] ??= []).push({
        id: e.id,
        doc_id: e.doc_id,
        doc_no: e.doc_id ? (docNo.get(e.doc_id) ?? null) : null,
        team: e.team_department_id ? (tenTo.get(e.team_department_id) ?? null) : null,
        nguoi: e.worker_name ?? null,
        qty: Number(e.qty),
        defect: Number(e.defect_qty),
        sua: !closed && (canAll || e.created_by === user.id),
        sua_cuoi: (() => {
          const x = suaCuoi.get(e.id)
          return x
            ? {
                qty_before: x.qty_before,
                qty_after: x.qty_after,
                defect_before: x.defect_before,
                defect_after: x.defect_after,
                reason: x.reason,
                ai: x.actor_name,
                luc: x.created_at,
              }
            : null
        })(),
      })
    }

    // Đạt của điểm gia công theo ngày phiếu (B2 bước 3b): cộng vào ô ngày, ngăn sửa bày
    // một dòng "Gia công ngoài" chỉ xem — sửa ở phiếu gia công.
    for (const x of gcs.get(lsxId)?.dat_ngay ?? []) {
      if (x.ngay < ngay[0] || x.ngay > ngay[ngay.length - 1]) continue
      const k = khoaO(x.component_id, x.stage)
      const m = (o[k] ??= {})
      m[x.ngay] = Math.round(((m[x.ngay] ?? 0) + x.qty) * 100) / 100
      ;(dong[`${k}|${x.ngay}`] ??= []).push({
        id: `gc:${k}|${x.ngay}`,
        doc_id: null,
        doc_no: null,
        team: GC_TEN,
        nguoi: null,
        qty: x.qty,
        defect: 0,
        sua: false,
        sua_cuoi: null,
        gc_phieu: gcs.get(lsxId)?.phieu_dat_ngay?.[x.ngay] ?? [],
      })
    }

    return {
      today,
      thang,
      ngay,
      lsx: {
        id: d.lsx.id,
        code: d.lsx.code,
        customer: d.lsx.customer_name ?? null,
        status: d.lsx.status,
      },
      lenh_khac: active.map((x) => ({ id: x.id, code: x.code })),
      stages: d.stages.map((s) => ({ code: s.code, label: s.label, bac: s.count_level })),
      lines: d.lines.map((l) => ({
        id: l.order_line_id,
        code: l.product_code,
        name: l.product_name,
        dot: l.dot,
        qty: l.qty,
        unit: l.unit,
        rows: l.rows.map((r) => ({
          id: r.id,
          tier: r.tier,
          parent_id: r.parent_id,
          name: r.name,
          cluster: r.cluster,
          unit: r.unit,
          qty_per_unit: r.qty_per_unit,
          total_needed: r.total_needed,
          route: r.route,
          done: Object.fromEntries(Object.entries(r.cells).map(([s, c]) => [s, c.done])),
        })),
      })),
      o,
      dong,
      ghi_cuoi: ghiCuoi,
      closed,
    }
  },
}
