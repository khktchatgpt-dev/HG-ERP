import { componentsRepo } from './components.repo'
import { ghepGiaCongVaoTotals } from '@/lib/gia-cong-vao-so'
import { giaCongCacLenh } from './gia-cong-cac-lenh'
import { cumChuaKhai, khoaSpCum } from '@/lib/cum-khai'
import { codesForStage, defectCodesRepo, type DefectCode } from './defect-codes.repo'
import { fieldsForStage, stageFieldsRepo, type StageField } from './stage-fields.repo'
import { entriesRepo } from './entries.repo'
import { productionRepo } from './production.repo'
import { jobsRepo } from './jobs.repo'
import { lsxLinesRepo } from './lsx-lines.repo'
import { calcComponent } from '@/lib/component-needs'
import { stageProgress, type EntryTally } from '@/lib/production-summary'
import { componentRoute, isPurchasedGroup } from '@/lib/stage-route'
import {
  DEFAULT_ASSEMBLY_NAME,
  defaultAssemblyId,
  resolveCountingPlan,
} from '@/lib/default-assembly'
import { countingOf, resolveStageConfigs, type StageMeta } from '@/lib/stage-config'
import {
  headReceived,
  receivedOrFallback,
  totalKey,
  transferTotals,
  wipNumbers,
} from '@/lib/wip-numbers'
import { ngayApDungPgt, phieuSoDuTuDuLieu } from './so-du-dau.service'
import {
  FINISH_ROW_NAME,
  finishRouteOverride,
  finishRowId,
  isFinishRow,
  isFinishStage,
  lineUnit,
} from '@/lib/finish-stages'
import { countsAsOfficial, countsAsPending } from '@/lib/entry-doc-flow'
import type { EntryDocStatus } from '@/lib/entry-doc-flow'
import { shiftIso, vnTodayIso } from '@/lib/local-date'
import { transfersRepo } from './transfers.repo'
import { transferDocsRepo } from './transfer-docs.repo'
import { targetsRepo } from './targets.repo'
import { gomTheoMaHang, khoaGom, type NhomGom } from '@/lib/ghi-gom-dot'
import { departmentsRepo } from '@/modules/core/departments/departments.repo'
import { resolveTeamStage } from '@/lib/stage-for-dept'
import { fileImageSrc } from '@/server/file-image'
import { productProfileRepo, productsRepo } from '@/modules/dept/technical/technical.repo'
import { khoaCum } from '@/lib/khoa-cum'
import type { User } from '@/modules/core/users/users.repo'

/**
 * CÔNG VIỆC CẦN GHI NHẬN — màn đầu tiên của Thống kê (Bước 5).
 *
 * Một dòng = một (lệnh SX × sản phẩm × công đoạn), đo bằng **BỘ sản phẩm** chứ
 * không phải số chi tiết: tổ báo "hôm nay cắt xong 35 bộ", không ai báo 35 chân
 * cộng 35 tựa. Số bộ đã qua một công đoạn = chi tiết CHẬM NHẤT quyết định —
 * thiếu một cái tựa thì bộ đó chưa xong, dù chân đã dư.
 *
 * Công đoạn của chi tiết lấy theo thứ tự: kế hoạch SX → suy theo nhóm vật tư
 * (xem lib/stage-route). Chi tiết chưa phân nhóm và hàng mua (ngũ kim) không
 * sinh dòng việc nào.
 *
 * Đạt = chỉ phiếu ĐÃ XÁC NHẬN (luật Bước 3); phiếu đang chờ tổ trưởng duyệt
 * hiện riêng ở `pending`, để phân biệt "xưởng chậm" với "tắc ở khâu duyệt".
 */

export type WorklistRow = {
  lsx_id: string
  lsx_code: string
  customer_name: string
  ship_date: string | null
  order_line_id: string
  product_code: string
  product_name: string
  stage: string
  stage_label: string
  /** Kế hoạch, đơn vị BỘ sản phẩm. */
  planned: number
  /** Đã đạt (bộ) — chỉ đếm phiếu đã xác nhận. */
  done: number
  /** Đang chờ tổ trưởng duyệt (bộ) — KHÔNG cộng vào `done`. */
  pending: number
  remaining: number
  pct: number
  status: 'not_started' | 'in_progress' | 'done'
  /** Số chi tiết của dòng SP có việc ở công đoạn này. */
  parts_total: number
  /**
   * Số chi tiết ĐÃ CÓ SỐ ở công đoạn này (đạt hoặc chờ duyệt).
   *
   * Vì sao cần: `done` đếm theo BỘ nên nó là MIN qua mọi chi tiết — ghi 150 cái
   * chân mà chưa ghi tựa thì `done` vẫn 0. Không có số này thì màn báo "Chưa
   * bắt đầu · 0%" ngay sau khi thống kê vừa ghi 150 (lỗi L3 đo 22/09/2026):
   * số đúng, nhưng nói dối về việc đã có ai làm hay chưa.
   */
  parts_started: number
  /**
   * TIẾN ĐỘ THEO MẢNH (B6, 24/09/2026 — docs/thong-ke-thiet-ke-tu-excel.md §3b).
   *
   * `done`/`planned` đếm theo BỘ (MIN qua chi tiết): trả lời "giao được bao
   * nhiêu bộ". Còn "xưởng có làm việc không" thì phải đếm theo MẢNH: tổng số
   * cái đã làm ÷ tổng số cái cần, cộng qua mọi chi tiết của công đoạn — file
   * Excel `TONG_HOP.G12` bày chính số này. Mỗi chi tiết kẹp ở mức cần của
   * nó: làm dư chân không bù được cho thiếu tựa.
   */
  pieces_needed: number
  pieces_done: number
}

/**
 * Một LỆNH ở màn danh sách. Gom theo lệnh vì một lệnh có nhiều SP × nhiều công
 * đoạn — liệt kê phẳng ra vài trăm dòng thì không ai đọc nổi (user chốt 26/08).
 */
export type LsxCard = {
  lsx_id: string
  lsx_code: string
  customer_name: string
  ship_date: string | null
  order_codes: string[]
  /** Số dòng SP có việc ghi nhận trong lệnh. */
  product_count: number
  /** Tổng số việc = (SP × công đoạn). */
  job_count: number
  open_count: number
  done_count: number
  /** Σ bộ đang chờ tổ trưởng duyệt trong cả lệnh. */
  pending_sets: number
  /** Công đoạn có việc, đúng thứ tự danh mục — vẽ dải chip trên thẻ. */
  stage_labels: string[]
  /** Σ SL đặt (bộ) của các dòng SP có việc — mẫu số cái nhìn bao quát. */
  total_sets: number
  /** Σ bộ đã qua CÔNG ĐOẠN CUỐI của từng dòng — tử số "xong x/y bộ". */
  done_sets: number
}

export type WorklistPayload = {
  stages: { code: string; label: string }[]
  rows: WorklistRow[]
  /** Gom theo lệnh — nguồn cho màn danh sách. */
  lsx_cards: LsxCard[]
  /** Chi tiết chưa phân nhóm → không biết đi công đoạn nào; cần Kỹ thuật vá. */
  unrouted_count: number
}

/** Số BỘ đã qua công đoạn: chi tiết chậm nhất quyết định, kẹp trần ở SL đặt. */
function setsDone(
  comps: { total_needed: number; done: number }[],
  lineQty: number,
): number {
  const per = comps
    .filter((c) => c.total_needed > 0)
    .map((c) => Math.floor((c.done * lineQty) / c.total_needed))
  if (per.length === 0) return 0
  return Math.min(Math.min(...per), lineQty)
}

export const worklistService = {
  /**
   * Danh sách việc cần ghi nhận của các lệnh đang chạy.
   * `stage` bỏ trống = mọi công đoạn. Đọc: mọi NV đã đăng nhập.
   */
  async list(
    _user: User,
    filter: { stage?: string | null; lsxId?: string | null } = {},
  ): Promise<WorklistPayload> {
    const [allActive, stages] = await Promise.all([
      productionRepo.listActive(),
      productionRepo.listStages(),
    ])
    const active = filter.lsxId
      ? allActive.filter((l) => l.id === filter.lsxId)
      : allActive
    const stageLabel = new Map(stages.map((s) => [s.code, s.label]))
    const stageOrder = new Map(stages.map((s, i) => [s.code, i]))
    // Mốc đếm suy từ cấu hình công đoạn (0287), không còn hằng số.
    const counting = countingOf(stages)

    const rows: WorklistRow[] = []
    let unrouted = 0

    for (const lsx of active) {
      const [components, lines, jobs, entries] = await Promise.all([
        componentsRepo.listByLsx(lsx.id),
        lsxLinesRepo.listLines(lsx.id),
        jobsRepo.listByLsx(lsx.id),
        entriesRepo.listByLsxWithStatus(lsx.id),
      ])
      if (lines.length === 0) continue

      // Lộ trình do Kế hoạch lên (nếu có) — theo dòng SP, đúng thứ tự.
      const plannedRoute = new Map<string, string[]>()
      for (const j of [...jobs].sort((a, b) => a.seq - b.seq)) {
        const arr = plannedRoute.get(j.production_order_line_id) ?? []
        arr.push(j.stage)
        plannedRoute.set(j.production_order_line_id, arr)
      }

      // Sản lượng gộp theo (chi tiết × công đoạn), tách theo trạng thái phiếu.
      const tally = new Map<string, EntryTally>()
      for (const e of entries) {
        const k = `${e.component_id}|${e.stage}`
        const t = tally.get(k) ?? {
          confirmed: { qty: 0, defect: 0 },
          pending: { qty: 0, defect: 0 },
        }
        const st = e.doc_status as EntryDocStatus
        if (countsAsOfficial(st)) {
          t.confirmed.qty += Number(e.qty)
          t.confirmed.defect += Number(e.defect_qty)
        } else if (countsAsPending(st)) {
          t.pending.qty += Number(e.qty)
          t.pending.defect += Number(e.defect_qty)
        }
        tally.set(k, t)
      }

      for (const line of lines) {
        const mine = components.filter((c) => c.production_order_line_id === line.id)
        if (mine.length === 0) continue

        // Công đoạn nào dòng SP này đi qua = hợp của lộ trình các chi tiết.
        const routeOf = new Map<string, string[]>()
        const stagesOfLine = new Set<string>()
        for (const c of mine) {
          // Cắt về khoảng [first..final] của chính nó (0088): chi tiết đã gộp
          // vào cụm dừng trước hàn; cụm (kể cả cụm vật chất hoá từ cụm mặc
          // nhiên) chỉ đếm từ công đoạn đầu của nó trở đi.
          const r =
            finishRouteOverride(c, counting.finish) ??
            componentRoute(plannedRoute.get(line.id), c)
          // Đếm CHƯA BIẾT lộ trình — KHÔNG gồm hàng mua. Ngũ kim (vít, bulong)
          // cũng có lộ trình rỗng nhưng đó là ĐÚNG: tổ không gia công chúng.
          // Gộp hai thứ này lại là bảo người đi vá thứ không hỏng. Cụm cũng
          // không tính: cụm thiếu nhóm sẽ có lộ trình khi lệnh lên kế hoạch,
          // không phải thứ Kỹ thuật phải đi phân nhóm.
          if (r.length === 0 && c.kind !== 'assembly' && !isPurchasedGroup(c.group_code))
            unrouted++
          routeOf.set(c.id, r)
          for (const s of r) stagesOfLine.add(s)
        }
        // CHẶNG THÀNH PHẨM (18/09): mọi dòng SP đều đi qua bốn bước sau sơn,
        // kể cả khi chưa ai ghi sổ bước nào — đó chính là việc còn phải làm.
        for (const s of counting.finish) stagesOfLine.add(s)

        for (const stage of [...stagesOfLine].sort(
          (a, b) => (stageOrder.get(a) ?? 99) - (stageOrder.get(b) ?? 99),
        )) {
          if (filter.stage && stage !== filter.stage) continue

          // Bốn bước sau sơn đếm thẳng theo BỘ trên MỘT dòng thành phẩm, không
          // suy từ chi tiết nào — chưa ai ghi thì dòng thật chưa tồn tại và số
          // đạt là 0, phần còn lại đúng bằng cả lệnh.
          if (isFinishStage(stage, counting.finish)) {
            const fr = mine.find((c) => isFinishRow(c, counting.finish))
            const t = fr ? tally.get(`${fr.id}|${stage}`) : undefined
            const done = Math.min(t?.confirmed.qty ?? 0, line.qty)
            const withPending = Math.min(
              (t?.confirmed.qty ?? 0) + (t?.pending.qty ?? 0),
              line.qty,
            )
            const fp = stageProgress(line.qty, {
              confirmed: { qty: done, defect: 0 },
              pending: { qty: Math.max(0, withPending - done), defect: 0 },
            })
            rows.push({
              lsx_id: lsx.id,
              lsx_code: lsx.code,
              customer_name: lsx.customer_name,
              ship_date: lsx.ship_date,
              order_line_id: line.id,
              product_code: line.product_code,
              product_name: line.name_vi ?? line.product_code,
              stage,
              stage_label: stageLabel.get(stage) ?? stage,
              planned: fp.planned,
              done: fp.done,
              pending: fp.pending_qty,
              remaining: fp.remaining,
              pct: fp.pct,
              status: fp.status,
              // Chặng thành phẩm đếm THẲNG theo bộ trên một dòng duy nhất, nên
              // không có cảnh "đã ghi mà `done` vẫn 0" như các công đoạn suy
              // theo chi tiết — `parts_started` bám đúng `done` để màn không
              // bày một câu giải thích không có gì để giải thích.
              parts_total: 1,
              parts_started: fp.done > 0 ? 1 : 0,
              // Chặng thành phẩm: một mảnh = một bộ.
              pieces_needed: fp.planned,
              pieces_done: fp.done,
            })
            continue
          }

          // Chỉ chi tiết THỰC SỰ đi qua công đoạn này mới tính vào bộ.
          const inStage = mine.filter((c) => routeOf.get(c.id)?.includes(stage))
          if (inStage.length === 0) continue

          const measured = inStage.map((c) => {
            const total = calcComponent(
              {
                qty_per_unit: c.qty_per_unit,
                dm_kg: c.dm_kg,
                pcs_per_bar: c.pcs_per_bar,
              },
              line.qty,
            ).total_needed
            const t = tally.get(`${c.id}|${stage}`)
            return {
              total_needed: total,
              done: t?.confirmed.qty ?? 0,
              pending: t?.pending.qty ?? 0,
            }
          })

          const done = setsDone(measured, line.qty)
          const pending = setsDone(
            measured.map((m) => ({
              total_needed: m.total_needed,
              done: m.done + m.pending,
            })),
            line.qty,
          )
          const p = stageProgress(line.qty, {
            confirmed: { qty: done, defect: 0 },
            pending: { qty: Math.max(0, pending - done), defect: 0 },
          })

          // Đã có người động vào chưa — hỏi ở tầng CHI TIẾT, không hỏi số bộ.
          // `done` là MIN nên nó im lặng suốt từ lúc ghi chi tiết đầu tiên cho
          // tới lúc đủ một bộ; lấy nó làm căn cứ "chưa bắt đầu" là sai.
          const partsStarted = measured.filter((m) => m.done > 0 || m.pending > 0).length

          rows.push({
            lsx_id: lsx.id,
            lsx_code: lsx.code,
            customer_name: lsx.customer_name,
            ship_date: lsx.ship_date,
            order_line_id: line.id,
            product_code: line.product_code,
            product_name: line.name_vi ?? line.product_code,
            stage,
            stage_label: stageLabel.get(stage) ?? stage,
            planned: p.planned,
            done: p.done,
            pending: p.pending_qty,
            remaining: p.remaining,
            pct: p.pct,
            // `stageProgress` suy trạng thái từ SỐ BỘ; ở đây bổ sung vế "đã có
            // chi tiết nào có số chưa" để không gọi một dòng đang làm dở là
            // "chưa bắt đầu".
            status:
              p.status === 'not_started' && partsStarted > 0 ? 'in_progress' : p.status,
            parts_total: measured.length,
            parts_started: partsStarted,
            pieces_needed: measured.reduce((a, m) => a + m.total_needed, 0),
            pieces_done: measured.reduce(
              (a, m) => a + Math.min(m.done, m.total_needed),
              0,
            ),
          })
        }
      }
    }

    // Việc CHƯA XONG lên trước — đó là thứ thống kê phải ghi hôm nay.
    rows.sort((a, b) => {
      if ((a.status === 'done') !== (b.status === 'done')) {
        return a.status === 'done' ? 1 : -1
      }
      return (
        a.lsx_code.localeCompare(b.lsx_code) ||
        (stageOrder.get(a.stage) ?? 99) - (stageOrder.get(b.stage) ?? 99) ||
        a.product_code.localeCompare(b.product_code)
      )
    })

    // Gom theo lệnh cho màn danh sách. Tiến độ của lệnh nói bằng "x/y việc
    // xong" chứ không bịa ra một % có trọng số — thống kê cần biết CÒN BAO
    // NHIÊU VIỆC PHẢI GHI, không cần một con số tổng hợp mơ hồ.
    const cardById = new Map<string, LsxCard>()
    for (const r of rows) {
      const card = cardById.get(r.lsx_id) ?? {
        lsx_id: r.lsx_id,
        lsx_code: r.lsx_code,
        customer_name: r.customer_name,
        ship_date: r.ship_date,
        order_codes: active.find((l) => l.id === r.lsx_id)?.order_codes ?? [],
        product_count: 0,
        job_count: 0,
        open_count: 0,
        done_count: 0,
        pending_sets: 0,
        stage_labels: [],
        total_sets: 0,
        done_sets: 0,
      }
      card.job_count++
      if (r.status === 'done') card.done_count++
      else card.open_count++
      card.pending_sets += r.pending
      if (!card.stage_labels.includes(r.stage_label)) {
        card.stage_labels.push(r.stage_label)
      }
      cardById.set(r.lsx_id, card)
    }
    for (const [id, card] of cardById) {
      const mine = rows.filter((r) => r.lsx_id === id)
      card.product_count = new Set(mine.map((r) => r.order_line_id)).size
      card.stage_labels.sort(
        (a, b) =>
          (stages.findIndex((s) => s.label === a) + 1 || 99) -
          (stages.findIndex((s) => s.label === b) + 1 || 99),
      )
      // Bao quát theo BỘ: mẫu số = Σ SL đặt các dòng có việc; tử số = Σ bộ đã
      // qua công đoạn CUỐI CÙNG của từng dòng (xong cả chuỗi mới là xong).
      const byLine = new Map<string, WorklistRow[]>()
      for (const r of mine) {
        const arr = byLine.get(r.order_line_id) ?? []
        arr.push(r)
        byLine.set(r.order_line_id, arr)
      }
      for (const rs of byLine.values()) {
        const last = rs.reduce((a, b) =>
          (stageOrder.get(b.stage) ?? 99) > (stageOrder.get(a.stage) ?? 99) ? b : a,
        )
        card.total_sets += last.planned
        card.done_sets += last.done
      }
    }
    // Lệnh còn nhiều việc mở lên trước; hết việc xuống cuối.
    const lsx_cards = [...cardById.values()].sort(
      (a, b) => b.open_count - a.open_count || a.lsx_code.localeCompare(b.lsx_code),
    )

    return { stages, rows, lsx_cards, unrouted_count: unrouted }
  },
}

// ── PHIẾU GHI SỔ — dữ liệu màn lập phiếu (Sổ Sản Lượng v2, B1 — 27/08) ──────
//
// 1 phiếu = 1 lệnh × 1 công đoạn × 1 tổ × 1 ngày (0172). Màn bày sẵn ĐÚNG dòng
// phải gõ theo thang đơn vị đếm: phôi ra CHI TIẾT, từ hàn ra dòng CỤM đếm BỘ
// (cụm thật, hoặc cụm mặc nhiên id ảo — record vật chất hoá ở lượt ghi đầu).

export type EntrySheetLine = {
  component_id: string
  kind: 'part' | 'assembly'
  /** true = cụm mặc nhiên (id ảo `default-asm:`) — chưa có dòng DB. */
  is_virtual: boolean
  cluster: string | null
  name: string
  unit: string | null
  /** ĐM kg/đơn vị — gợi ý kg = ĐM × SL, không bắt gõ. */
  dm_kg: number | null
  /** ĐỊNH MỨC bày trên dòng (bản vẽ 12/11/2026, Q10): số chi tiết (cụm) / 1 SP. */
  qty_per_unit: number | null
  /** Quy cách phôi (mm): dày × rộng × dài · độ dày thành; null = không khai. */
  spec: {
    t: number | null
    w: number | null
    l: number | null
    wall: number | null
  } | null
  /** Dòng CỤM: số chi tiết trong cụm ("×1 · 17 chi tiết"); null ở dòng chi tiết. */
  cum_ct: number | null
  /**
   * Dòng CỤM thật: Kỹ thuật đã khai SL cụm / SP ở hồ sơ chưa — chưa khai thì
   * máy tạm tính 1 (cột SL / SP nói ở tooltip). null = không phải dòng cụm thật.
   */
  cum_khai: boolean | null
  needed: number
  /** Đã đạt — chỉ phiếu đã xác nhận. */
  done: number
  /** Đã ghi, chờ tổ trưởng xác nhận. */
  pending: number
  remaining: number
  /** Đã ghi HÔM NAY (mọi trạng thái phiếu, kể cả nháp) — chống gõ đúp. */
  today_qty: number
  /** Nhịp 14 ngày gần nhất (mọi phiếu đã ghi), cũ → mới; rỗng ở dòng ảo. */
  days: EntrySheetDay[]
  /**
   * KHẢ DỤNG = đã nhận từ công đoạn trước − đã ghi ở đây (đạt + phế + sửa, mọi
   * trạng thái). Trước B4 "đã nhận" = số XONG ở công đoạn liền trước trên lộ
   * trình của chính dòng này (lib/wip-numbers). null = đầu lộ trình (đầu vào từ
   * kho) hoặc dòng ảo chưa có sổ.
   */
  available: number | null
}

export type EntrySheetDay = { date: string; qty: number; docs: number }

/** Số ngày của dải nhịp ở màn ghi — hai tuần làm việc, như khối 14 ngày của file Excel. */
export const DAY_STRIP_DAYS = 14

export type EntrySheetGroup = {
  order_line_id: string
  /** Lệnh chứa dòng SP này — lưới gom theo LỆNH rồi mới tới SP (21/09). */
  lsx_id: string
  lsx_code: string
  customer_name: string
  product_code: string
  product_name: string
  /** SL đặt của dòng. Đơn vị nằm ở `unit` — KHÔNG mặc định "bộ" nữa (19/09). */
  qty: number
  /**
   * Đơn vị của dòng lệnh. Chủ dự án chốt 19/09: mọi SP tính theo CÁI trong sản
   * xuất, đóng gói mới tuỳ khách — và 88% dòng lệnh thật vốn đã là "cái".
   */
  unit: string
  /** Ảnh SP (URL ký HMAC ổn định) — thống kê đối chiếu với sổ giấy bằng mắt. */
  image_src: string | null
  /** Đợt của dòng lệnh (production_order_groups) — null khi không rõ. */
  dot: string | null
  ship_date: string | null
  dot_sort: number
  lines: EntrySheetLine[]
}

/**
 * Nhóm MÃ HÀNG đã gom qua các đợt (bản vẽ 12/11/2026, Q1): một dòng mỗi chi
 * tiết cho cả lệnh, `parts` giữ từng component thật của từng đợt để chia số lúc
 * ghi (lib/ghi-gom-dot). `han` = việc giao tổ của công đoạn đang mở (Q9).
 */
export type EntrySheetMergedGroup = NhomGom<EntrySheetLine, EntrySheetGroup> & {
  han: { end: string | null; teams: string[]; missing_end: boolean } | null
}

export type EntrySheet = {
  /**
   * Lệnh đang mở. Từ 22/09/2026 màn ghi LUÔN ở phạm vi MỘT lệnh (gộp nhiều
   * lệnh vào một lưới bị chê rối — 208 dòng/8 lệnh ở Phôi), nên thực tế trường
   * này chỉ null khi không có lệnh nào đang chạy.
   *
   * Tầng ghi vẫn tách phiếu theo lệnh như cũ, nên nếu sau này mở lại chế độ
   * nhiều lệnh thì đường ghi không phải sửa.
   */
  lsx: {
    id: string
    code: string
    customer_name: string
    ship_date: string | null
    status: string
  } | null
  stage: string
  stage_label: string
  /**
   * Công đoạn CÓ VIỆC trong phạm vi, đúng thứ tự danh mục — dải tab. `n` = số
   * dòng ghi sẽ thấy khi bấm sang tab đó (đếm bằng cùng luật dựng dòng bên dưới).
   */
  stages: {
    code: string
    label: string
    n: number
    /** Số dòng theo MÃ HÀNG (Q12) — tab nói đúng số dòng của mã đang chọn. */
    n_by_sp: Record<string, number>
  }[]
  /**
   * Cấu hình công đoạn đang mở (0287, B1): đếm bằng gì, ô lõi nào hiện / bắt
   * buộc. Cột của lưới ghi đổi theo đây, không theo mã.
   */
  stage_cfg: StageMeta
  /** Tổ xưởng + công đoạn phụ trách — mặc định chọn tổ khớp công đoạn. */
  teams: { id: string; name: string; stage_code: string | null }[]
  /** Chỉ tiêu HÔM NAY của công đoạn đang mở, theo tổ (0168 — giao theo tổ, không theo chi tiết). */
  targets: { team_id: string; qty: number }[]
  groups: EntrySheetMergedGroup[]
  /** (chi tiết × tổ) hệ đề xuất: tổ đang cầm hàng được giao / ghi 7 ngày qua. */
  suggested: { component_id: string; team_id: string }[]
  /** Lý do phế dùng 30 ngày gần đây — gợi ý gõ nhanh. */
  recent_defect_reasons: string[]
  /** Mã lý do dùng được ở CÔNG ĐOẠN ĐANG MỞ (riêng + dùng chung), đã xếp. */
  defect_codes: DefectCode[]
  /**
   * Số dòng bị CẮT vì vượt trần hiển thị. > 0 = lưới chưa bày hết, người dùng
   * phải lọc hẹp lại (chọn một lệnh). 0 = đang thấy đủ.
   */
  truncated: number
  /** Ô nhập RIÊNG của công đoạn đang mở (0207) — khai ở production_stage_fields. */
  stage_fields: StageField[]
  today: string
  /** false = lệnh chưa duyệt / đã kết thúc → màn chỉ xem. */
  can_record: boolean
}

/**
 * Tải dữ liệu màn lập phiếu. `stage` bỏ trống / không có việc → công đoạn đầu
 * tiên có việc của lệnh. Trả null khi lệnh không tồn tại hoặc không có việc.
 */
/**
 * PHẠM VI MỞ MÀN — đổi 21/09/2026 từ "một LỆNH" sang "mọi lệnh đang chạy".
 *
 * Vì sao: đối chiếu bốn hệ ERP cho thấy **không hệ hiện đại nào lấy LỆNH làm
 * phạm vi bắt buộc của màn ghi sản lượng** — SAP Fiori "Confirm Production
 * Operations" mở theo work center của người dùng và lệnh chỉ là ô tìm; D365
 * Production floor execution mở thẳng "All jobs" với LỆNH LÀ MỘT CỘT; chỉ
 * NetSuite còn bắt chọn một lệnh. Sổ Excel thật của thống kê cũng tổ chức theo
 * "tổ/công đoạn/ngày trước, LSX sau".
 *
 * Số lệnh một tổ đụng trong một ngày là KHÔNG CỐ ĐỊNH (chủ dự án 21/09). Bắt
 * chọn lệnh trước nghĩa là hôm nào tổ làm 3 lệnh thì phải mở màn 3 lần.
 *
 * `lsxId` giữ lại nhưng thành TUỲ CHỌN: ai muốn hẹp về một lệnh vẫn hẹp được.
 */
export async function loadEntrySheet(
  filter: { stage?: string | null; lsxId?: string | null } = {},
): Promise<EntrySheet | null> {
  const activeLsx = await productionRepo.listActive()
  const scope = filter.lsxId ? activeLsx.filter((l) => l.id === filter.lsxId) : activeLsx
  const ids = scope.map((l) => l.id)
  if (ids.length === 0) return null
  const stageWanted = filter.stage

  const [
    components,
    lines,
    jobs,
    entries,
    stagesCat,
    depts,
    transfers,
    allDefectCodes,
    allStageFields,
    transferDocs,
    orderGroups,
    todayTargets,
    cutoff,
    gcs,
  ] = await Promise.all([
    componentsRepo.listByLsxBulk(ids),
    lsxLinesRepo.listLinesBulk(ids),
    jobsRepo.listByLsxBulk(ids),
    entriesRepo.listByLsxWithStatusBulk(ids),
    productionRepo.listStages(),
    departmentsRepo.list(),
    transfersRepo.listRawByLsxBulk(ids),
    defectCodesRepo.listActive(),
    stageFieldsRepo.listActive(),
    transferDocsRepo.listByLsxBulk(ids),
    lsxLinesRepo.listGroupsBulk(ids),
    targetsRepo.listByDate(vnTodayIso()),
    ngayApDungPgt(),
    giaCongCacLenh(ids),
  ])
  const groupById = new Map(orderGroups.map((g) => [g.id, g]))
  // Phiếu giao tổ (0289): "đã giao" / "đã nhận" per (dòng × công đoạn).
  if (lines.length === 0) return null
  const lsxById = new Map(scope.map((l) => [l.id, l]))
  const counting = countingOf(stagesCat)
  // Từ ngày áp dụng (GĐ1·1, 10/12/2026): "đã nhận" chỉ từ phiếu + phiếu số dư
  // đầu — không suy từ sổ công đoạn trước. Cùng nguồn với Hồ sơ lệnh.
  const theoPhieu = cutoff != null
  const soDu = phieuSoDuTuDuLieu({
    cutoff,
    lines,
    components,
    jobs,
    entries: entries.filter((e) => countsAsOfficial(e.doc_status as EntryDocStatus)),
    counting,
  })
  const pgt = transferTotals(
    [...transferDocs, ...soDu.docs],
    [...transfers, ...soDu.lines],
  )
  // Phiếu gia công (B2 bước 3b): giao ra điểm = đã giao ở công đoạn trước khoảng, đạt
  // về = đã nhận ở công đoạn sau khoảng — cùng hàm với Hồ sơ lệnh, Giao nhận.
  for (const gc of gcs.values()) ghepGiaCongVaoTotals(pgt, gc)

  const plannedByLine = new Map<string, string[]>()
  for (const j of [...jobs].sort((a, b) => a.seq - b.seq)) {
    const arr = plannedByLine.get(j.production_order_line_id) ?? []
    arr.push(j.stage)
    plannedByLine.set(j.production_order_line_id, arr)
  }

  // Lộ trình hiệu lực per component + kế hoạch đếm per dòng — một lần, dùng
  // cho cả việc chọn công đoạn lẫn dựng dòng nhập.
  const planByLine = new Map<string, ReturnType<typeof resolveCountingPlan>>()
  const routeOf = new Map<string, string[]>()
  // Số dòng ghi MỖI công đoạn — số trên tab phải bằng đúng số dòng bấm vào thấy,
  // nên đếm bằng cùng luật dựng dòng ở dưới: chi tiết có lộ trình qua đó + cụm
  // mặc nhiên + dòng thành phẩm chưa vật chất hoá.
  // Đếm theo KHOÁ GOM (12/11/2026): tab phải nói đúng số dòng sau khi gom đợt.
  const keysByStage = new Map<string, Set<string>>()
  const bumpKey = (s: string, key: string) => {
    let set = keysByStage.get(s)
    if (!set) keysByStage.set(s, (set = new Set()))
    set.add(key)
  }
  for (const line of lines) {
    const lineComps = components.filter((c) => c.production_order_line_id === line.id)
    const plan = resolveCountingPlan(lineComps, plannedByLine.get(line.id), counting)
    planByLine.set(line.id, plan)
    for (const c of lineComps) {
      const r =
        finishRouteOverride(c, counting.finish) ??
        plan.own_route.get(c.id) ??
        componentRoute(plannedByLine.get(line.id), c)
      routeOf.set(c.id, r)
      const key = khoaGom({
        lsx_id: line.production_order_id,
        product_code: line.product_code,
        kind: c.kind,
        cluster: c.cluster,
        name: c.name,
      })
      for (const s of r) bumpKey(s, key)
    }
    const keyOf = (name: string) =>
      khoaGom({
        lsx_id: line.production_order_id,
        product_code: line.product_code,
        kind: 'assembly',
        cluster: null,
        name,
      })
    for (const s of plan.virtual_stages) bumpKey(s, keyOf(DEFAULT_ASSEMBLY_NAME))
    // Chặng thành phẩm có mặt trên mọi dòng SP đã định hình — tab bốn bước sau
    // sơn phải mở được ngay cả khi chưa ai ghi số nào.
    if (lineComps.length > 0 && !lineComps.some((c) => isFinishRow(c, counting.finish))) {
      for (const s of counting.finish) bumpKey(s, keyOf(FINISH_ROW_NAME))
    }
  }
  const stageCfgs = resolveStageConfigs(stagesCat)
  const nOf = (code: string) => keysByStage.get(code)?.size ?? 0
  // Khoá gom = 'g|lệnh|mã hàng|…' → đếm theo mã hàng bằng chính tập khoá đó.
  const nBySp = (code: string) => {
    const out: Record<string, number> = {}
    for (const k of keysByStage.get(code) ?? []) {
      const sp = k.split('|')[2]
      out[sp] = (out[sp] ?? 0) + 1
    }
    return out
  }
  const stages = stagesCat
    .filter((s) => nOf(s.code) > 0)
    .map((s) => ({
      code: s.code,
      label: s.label,
      n: nOf(s.code),
      n_by_sp: nBySp(s.code),
    }))
  if (stages.length === 0) return null
  const stage = stages.some((s) => s.code === stageWanted)
    ? (stageWanted as string)
    : stages[0].code
  const stageCfg = stageCfgs.find((s) => s.code === stage)!.meta

  // Ảnh SP: ảnh dòng lệnh thắng, thiếu thì rơi về ảnh hồ sơ SP. Cùng lượt: cụm
  // nào Kỹ thuật đã khai SL cụm / SP (Q19 — chưa khai thì màn nói "chưa khai").
  const [imgRows, hoSoCum] = await Promise.all([
    productsRepo.listPickByIds([
      ...new Set(
        lines
          .filter((l) => !l.image_file_id && l.product_id)
          .map((l) => l.product_id as string),
      ),
    ]),
    productProfileRepo.clustersByProducts([
      ...new Set(lines.map((l) => l.product_id).filter((x): x is string => !!x)),
    ]),
  ])
  const productImgs = new Map(imgRows.map((p) => [p.id, p.image_file_id]))
  // Cụm chỉ có trên lệnh lấy số trên lệnh (16/11/2026, lib/cum-khai).
  const chuaKhai = cumChuaKhai(hoSoCum)
  const imageOf = (line: (typeof lines)[number]): string | null => {
    const fid =
      line.image_file_id ?? (line.product_id ? productImgs.get(line.product_id) : null)
    return fid ? fileImageSrc(fid) : null
  }

  // Sản lượng của CÔNG ĐOẠN đang mở, tách theo trạng thái phiếu + đã ghi hôm nay.
  const todayIso = vnTodayIso()
  const tally = new Map<string, EntryTally>()
  const todayQty = new Map<string, number>()
  /*
    NHỊP 14 NGÀY của từng chi tiết ở công đoạn này (B6 — T4, dải `DayStrip`).
    Lấy từ CHÍNH lượt đọc sổ ở trên, không thêm truy vấn. Đếm mọi phiếu đã ghi
    (kể cả nháp): dải trả lời "ngày nào có người ghi bao nhiêu", đúng như cột
    ngày của sheet `CD_*` — còn "đạt chính thức" đã có ở cột Đạt.
  */
  const from14 = shiftIso(todayIso, -(DAY_STRIP_DAYS - 1))
  const dayMap = new Map<string, Map<string, { qty: number; docs: Set<string> }>>()
  // Cho cột KHẢ DỤNG: xong (chính thức) ở MỌI công đoạn, và đã ghi (đạt + phế
  // + sửa, mọi trạng thái) ở công đoạn đang mở — xem lib/wip-numbers.
  const doneByCompStage = new Map<string, number>()
  const usedHere = new Map<string, number>()
  for (const e of entries) {
    if (countsAsOfficial(e.doc_status as EntryDocStatus)) {
      const k = `${e.component_id}|${e.stage}`
      doneByCompStage.set(k, (doneByCompStage.get(k) ?? 0) + Number(e.qty))
    }
    if (e.stage !== stage) continue
    usedHere.set(
      e.component_id,
      (usedHere.get(e.component_id) ?? 0) +
        Number(e.qty) +
        Number(e.defect_qty ?? 0) +
        Number(e.rework_qty ?? 0),
    )
    if (e.entry_date >= from14 && e.entry_date <= todayIso) {
      const m = dayMap.get(e.component_id) ?? new Map()
      const x = m.get(e.entry_date) ?? { qty: 0, docs: new Set<string>() }
      x.qty += Number(e.qty)
      if (e.doc_id) x.docs.add(e.doc_id)
      m.set(e.entry_date, x)
      dayMap.set(e.component_id, m)
    }
    const t = tally.get(e.component_id) ?? {
      confirmed: { qty: 0, defect: 0 },
      pending: { qty: 0, defect: 0 },
    }
    const st = e.doc_status as EntryDocStatus
    if (countsAsOfficial(st)) t.confirmed.qty += Number(e.qty)
    else if (countsAsPending(st)) t.pending.qty += Number(e.qty)
    tally.set(e.component_id, t)
    if (e.entry_date === todayIso) {
      todayQty.set(e.component_id, (todayQty.get(e.component_id) ?? 0) + Number(e.qty))
    }
  }

  // Đạt của điểm gia công vào "Đã làm" (và "xong" để suy khả dụng công đoạn sau) — không
  // vào "đã dùng" của tổ (Q7). Cùng số với Hồ sơ lệnh.
  for (const gc of gcs.values())
    for (const x of gc.dat) {
      const k = `${x.component_id}|${x.stage}`
      doneByCompStage.set(k, (doneByCompStage.get(k) ?? 0) + x.qty)
      if (x.stage !== stage) continue
      const t = tally.get(x.component_id) ?? {
        confirmed: { qty: 0, defect: 0 },
        pending: { qty: 0, defect: 0 },
      }
      t.confirmed.qty += x.qty
      tally.set(x.component_id, t)
    }

  /** 14 ngày liền, ngày không ai ghi vẫn có mặt với số 0 — dải không được co lại. */
  const daysOf = (componentId: string): EntrySheetDay[] =>
    Array.from({ length: DAY_STRIP_DAYS }, (_, i) => {
      const date = shiftIso(from14, i)
      const x = dayMap.get(componentId)?.get(date)
      return { date, qty: x?.qty ?? 0, docs: x?.docs.size ?? 0 }
    })

  const groups: EntrySheetGroup[] = []
  for (const line of lines) {
    const lineComps = components.filter((c) => c.production_order_line_id === line.id)
    const plan = planByLine.get(line.id)!
    const daKhai = (name: string) =>
      !!line.product_id && !chuaKhai.has(khoaSpCum(line.product_id, name))
    const out: EntrySheetLine[] = lineComps
      .filter((c) => routeOf.get(c.id)?.includes(stage))
      .map((c) => {
        const needed = calcComponent(
          { qty_per_unit: c.qty_per_unit, dm_kg: c.dm_kg, pcs_per_bar: c.pcs_per_bar },
          line.qty,
        ).total_needed
        const t = tally.get(c.id)
        const done = t?.confirmed.qty ?? 0
        // Công đoạn liền trước trên lộ trình của CHÍNH dòng này. Không có →
        // đầu lộ trình (đầu vào từ kho / NCC) → không có khái niệm khả dụng.
        const r = routeOf.get(c.id) ?? []
        const prev = r[r.indexOf(stage) - 1] ?? null
        const pg = pgt.get(totalKey(c.id, stage))
        // Cụm THẬT ở công đoạn đầu của nó (02/12/2026): không có công đoạn trước
        // trên lộ trình riêng, đầu vào là CHI TIẾT cùng cụm đã về đây (phiếu Phôi
        // → Hàn chở chi tiết, không chở cụm). Quy ra cụm theo chi tiết chậm nhất
        // — cùng `headReceived` với Hồ sơ lệnh. Trước đó khả dụng cụm ở Hàn là
        // "—" dù tổ Hàn đã nhận đủ phôi.
        const cumHead =
          !prev && !pg?.has_inbound && c.kind === 'assembly' && c.cluster
            ? (() => {
                const sets = headReceived(
                  lineComps
                    .filter(
                      (x) =>
                        x.kind === 'part' &&
                        khoaCum(x.cluster) === khoaCum(c.cluster) &&
                        !isPurchasedGroup(x.group_code),
                    )
                    .map((x) => {
                      const last = routeOf.get(x.id)?.at(-1)
                      return {
                        received: receivedOrFallback(
                          pgt.get(totalKey(x.id, stage)),
                          last ? (doneByCompStage.get(`${x.id}|${last}`) ?? 0) : null,
                          theoPhieu,
                        ),
                        total: calcComponent(
                          {
                            qty_per_unit: x.qty_per_unit,
                            dm_kg: x.dm_kg,
                            pcs_per_bar: x.pcs_per_bar,
                          },
                          line.qty,
                        ).total_needed,
                      }
                    }),
                  line.qty,
                )
                return sets == null ? null : sets * (Number(c.qty_per_unit) || 1)
              })()
            : null
        // Có phiếu giao TỚI đây → "đã nhận" là số thật của phiếu; chưa ai lập
        // phiếu → xấp xỉ bằng số xong ở công đoạn liền trước (xưởng tự chuyển).
        const wip = wipNumbers({
          done,
          shipped: pg?.shipped ?? 0,
          received:
            cumHead ??
            receivedOrFallback(
              pg,
              prev ? (doneByCompStage.get(`${c.id}|${prev}`) ?? 0) : null,
              theoPhieu,
            ),
          used: usedHere.get(c.id) ?? 0,
        })
        return {
          component_id: c.id,
          kind: c.kind,
          is_virtual: false,
          cluster: c.cluster,
          name: c.name,
          unit: c.unit,
          dm_kg: c.dm_kg,
          qty_per_unit: Number(c.qty_per_unit) || null,
          spec: specOf(c),
          // Tên cụm so bằng khoaCum: "cụm tựa" là "Cụm tựa" (12/11/2026).
          cum_ct:
            c.kind === 'assembly' && c.cluster
              ? lineComps.filter(
                  (x) =>
                    x.kind === 'part' &&
                    khoaCum(x.cluster) === khoaCum(c.cluster) &&
                    // Chỉ khung vào sổ (13/11/2026): nan gỗ trong cụm không đếm.
                    !isPurchasedGroup(x.group_code),
                ).length
              : null,
          cum_khai:
            c.kind === 'assembly' && c.cluster && !isFinishRow(c, counting.finish)
              ? daKhai(c.cluster)
              : null,
          needed,
          done,
          pending: t?.pending.qty ?? 0,
          remaining: Math.max(0, needed - done),
          today_qty: todayQty.get(c.id) ?? 0,
          days: daysOf(c.id),
          available: wip.available,
        }
      })

    // Dòng CỤM MẶC NHIÊN: đơn vị BỘ, cần = SL đặt; sản lượng SUY từ sổ chi
    // tiết bị gộp (min chi tiết chậm nhất) vì cụm ảo chưa có sổ riêng.
    if (plan.virtual_stages.includes(stage)) {
      // Khả dụng của cụm ảo = đầu vào từ CHI TIẾT bị gộp (10/11/2026): ở công
      // đoạn ghép, mỗi chi tiết "đã nhận" = phiếu giao tới đây, không phiếu thì
      // xong ở chặng cuối của nó (phôi); ở công đoạn ảo sau, = số đã ghi ở công
      // đoạn ảo liền trước. Quy ra cụm theo chi tiết chậm nhất (lib/wip-numbers).
      const vi = plan.virtual_stages.indexOf(stage)
      const absorbed = lineComps
        .filter((c) => plan.own_route.has(c.id))
        .map((c) => {
          const total = calcComponent(
            { qty_per_unit: c.qty_per_unit, dm_kg: c.dm_kg, pcs_per_bar: c.pcs_per_bar },
            line.qty,
          ).total_needed
          const t = tally.get(c.id)
          const prevStage =
            vi > 0
              ? plan.virtual_stages[vi - 1]
              : (plan.own_route.get(c.id)?.at(-1) ?? null)
          const received = receivedOrFallback(
            pgt.get(totalKey(c.id, stage)),
            prevStage ? (doneByCompStage.get(`${c.id}|${prevStage}`) ?? 0) : null,
            theoPhieu,
          )
          return {
            total,
            received,
            confirmed: t?.confirmed.qty ?? 0,
            pending: t?.pending.qty ?? 0,
          }
        })
      const minSets = (pick: (a: (typeof absorbed)[number]) => number) => {
        let m: number | null = null
        for (const a of absorbed) {
          if (a.total <= 0) continue
          const sets = Math.floor((pick(a) * line.qty) / a.total)
          m = m == null ? sets : Math.min(m, sets)
        }
        return Math.min(m ?? 0, line.qty)
      }
      const vDone = minSets((a) => a.confirmed)
      const vAll = minSets((a) => a.confirmed + a.pending)
      out.push({
        component_id: defaultAssemblyId(line.id),
        kind: 'assembly',
        is_virtual: true,
        cluster: null,
        name: DEFAULT_ASSEMBLY_NAME,
        unit: lineUnit(line.unit),
        dm_kg: null,
        qty_per_unit: 1,
        spec: null,
        cum_ct: absorbed.length,
        cum_khai: null,
        needed: line.qty,
        done: vDone,
        pending: Math.max(0, vAll - vDone),
        remaining: Math.max(0, line.qty - vDone),
        today_qty: 0,
        // Dòng ảo chưa có sổ riêng — không có nhịp nào để bày.
        days: [],
        available: headReceived(absorbed, line.qty),
      })
    }

    // Dòng BỘ THÀNH PHẨM: chỉ hiện khi chưa vật chất hoá — ghi rồi thì nó là
    // component thật và đã nằm trong `out` qua đường chung ở trên.
    if (
      isFinishStage(stage, counting.finish) &&
      !lineComps.some((c) => isFinishRow(c, counting.finish))
    ) {
      // Khả dụng của bộ thành phẩm chưa có sổ (10/11/2026): ở bước đầu chặng
      // thành phẩm = số bộ ĐỦ bộ phận — mỗi đầu vào top-level (cụm thật, chi
      // tiết rời có lộ trình, cụm mặc nhiên qua chi tiết gộp) góp số xong ở
      // chặng cuối của nó, lấy MIN (đúng phép "đồng bộ SP"). Bước sau mà dòng
      // vẫn ảo = bước đầu chưa ghi gì → 0.
      const fi = counting.finish.indexOf(stage)
      let finishAvail: number | null = 0
      if (fi === 0) {
        const assemblyClusters = new Set(
          lineComps
            .filter((c) => c.kind === 'assembly' && c.cluster)
            .map((c) => c.cluster),
        )
        const inputs = lineComps
          .filter(
            (c) =>
              !plan.own_route.has(c.id) &&
              (c.kind === 'assembly' ||
                !(c.cluster != null && assemblyClusters.has(c.cluster))),
          )
          .map((c) => {
            const r = routeOf.get(c.id) ?? []
            const last = r.at(-1)
            return {
              received: last ? (doneByCompStage.get(`${c.id}|${last}`) ?? 0) : null,
              total: calcComponent(
                {
                  qty_per_unit: c.qty_per_unit,
                  dm_kg: c.dm_kg,
                  pcs_per_bar: c.pcs_per_bar,
                },
                line.qty,
              ).total_needed,
            }
          })
        const lastVirtual = plan.virtual_stages.at(-1)
        if (lastVirtual) {
          for (const c of lineComps.filter((c) => plan.own_route.has(c.id))) {
            inputs.push({
              received: doneByCompStage.get(`${c.id}|${lastVirtual}`) ?? 0,
              total: calcComponent(
                {
                  qty_per_unit: c.qty_per_unit,
                  dm_kg: c.dm_kg,
                  pcs_per_bar: c.pcs_per_bar,
                },
                line.qty,
              ).total_needed,
            })
          }
        }
        finishAvail = headReceived(inputs, line.qty)
      }
      out.push({
        component_id: finishRowId(line.id),
        kind: 'assembly',
        is_virtual: true,
        cluster: null,
        name: FINISH_ROW_NAME,
        unit: lineUnit(line.unit),
        dm_kg: null,
        qty_per_unit: 1,
        spec: null,
        cum_ct: null,
        cum_khai: null,
        needed: line.qty,
        done: 0,
        pending: 0,
        remaining: line.qty,
        today_qty: 0,
        // Dòng ảo chưa có sổ riêng — không có nhịp nào để bày.
        days: [],
        available: finishAvail,
      })
    }

    if (out.length > 0) {
      const own = lsxById.get(line.production_order_id)
      const og = groupById.get(line.group_id)
      groups.push({
        dot: og?.title?.trim() || null,
        ship_date: og?.ship_date ?? line.ship_date ?? null,
        dot_sort: og?.sort_order ?? 0,
        order_line_id: line.id,
        lsx_id: line.production_order_id,
        lsx_code: own?.code ?? '',
        customer_name: own?.customer_name ?? '',
        product_code: line.product_code,
        product_name: line.name_vi ?? line.product_code,
        qty: line.qty,
        unit: lineUnit(line.unit),
        image_src: imageOf(line),
        lines: out,
      })
    }
  }

  // ĐỀ XUẤT TRƯỚC, NHẬP SAU (mượn proposal của SAP CO11N): tổ đang cầm hàng
  // được giao chưa dùng hết, hoặc tổ đã ghi (chi tiết × công đoạn này) trong
  // 7 ngày — thực tế xưởng cùng một mã làm nhiều ngày liền.
  const suggested: { component_id: string; team_id: string }[] = []
  const seenSug = new Set<string>()
  const pushSug = (componentId: string, teamId: string) => {
    const k = `${componentId}|${teamId}`
    if (seenSug.has(k)) return
    seenSug.add(k)
    suggested.push({ component_id: componentId, team_id: teamId })
  }
  const issuedNet = new Map<string, number>()
  for (const t of transfers) {
    if (t.stage !== stage) continue
    const k = `${t.component_id}|${t.team_department_id}`
    issuedNet.set(
      k,
      (issuedNet.get(k) ?? 0) +
        (t.direction === 'issue' ? Number(t.qty) : -Number(t.qty)),
    )
  }
  for (const [k, net] of issuedNet) {
    if (net <= 0) continue
    const [componentId, teamId] = k.split('|')
    pushSug(componentId, teamId)
  }
  const from7 = shiftIso(todayIso, -7)
  const from30 = shiftIso(todayIso, -30)
  const reasonSeen = new Set<string>()
  const reasons: { reason: string; at: string }[] = []
  for (const e of entries) {
    if (e.stage === stage && e.team_department_id && e.entry_date >= from7) {
      pushSug(e.component_id, e.team_department_id)
    }
    if (e.defect_reason && e.entry_date >= from30) {
      const r = e.defect_reason.trim()
      if (r && !reasonSeen.has(r.toLowerCase())) {
        reasonSeen.add(r.toLowerCase())
        reasons.push({ reason: r, at: e.created_at })
      }
    }
  }
  reasons.sort((a, b) => b.at.localeCompare(a.at))

  // Lệnh đang lọc hẹp (nếu có). Mở toàn phạm vi thì null — lệnh nằm ở từng
  // nhóm của lưới, không phải một thuộc tính của cả phiếu nữa.
  const only = filter.lsxId ? scope[0] : null

  /*
    TRẦN HIỂN THỊ. Mở mọi lệnh ở công đoạn Phôi ra 414 dòng nhập (đo
    21/09/2026) — quá dài để gõ, và đúng nỗi lo "đừng đổ hết mọi lệnh vào một
    bảng" đã nêu 27/08.

    SAPUI5 khuyến cáo không quá 200 mục một lượt trong responsive table và
    "hãy chắc rằng người dùng lọc được dữ liệu"; D365 khi vượt trần thì BÁO
    NGƯỜI DÙNG LỌC HẸP LẠI chứ không im lặng cắt. Làm đúng vậy: cắt ở mốc
    tròn, trả về số bị cắt để màn nói ra và chỉ đường lọc.

    Cắt theo NHÓM nguyên vẹn, không cắt giữa một dòng SP — nửa bảng chi tiết
    của một SP là thứ không ai đối chiếu được với sổ giấy.
  */
  // Gom đợt TRƯỚC khi cắt trần (Q1): lệnh GIGA Phôi 603 dòng → 140, bày hết.
  const teamNameById = new Map(depts.map((d) => [d.id, d.name]))
  const merged: EntrySheetMergedGroup[] = gomTheoMaHang<EntrySheetLine, EntrySheetGroup>(
    groups,
  ).map((g) => {
    const js = jobs.filter(
      (j) => j.stage === stage && g.order_line_ids.includes(j.production_order_line_id),
    )
    if (js.length === 0) return { ...g, han: null }
    const ends = js
      .map((j) => j.planned_end?.slice(0, 10) ?? null)
      .filter((x): x is string => !!x)
      .sort()
    const teams = [
      ...new Set(
        js
          .map((j) =>
            j.team_department_id ? teamNameById.get(j.team_department_id) : null,
          )
          .filter((x): x is string => !!x),
      ),
    ]
    return {
      ...g,
      han: { end: ends[0] ?? null, teams, missing_end: ends.length < js.length },
    }
  })

  const MAX_LINES = 200
  let shown = 0
  let truncated = 0
  const capped: EntrySheetMergedGroup[] = []
  for (const g of merged) {
    if (shown >= MAX_LINES) {
      truncated += g.lines.length
      continue
    }
    capped.push(g)
    shown += g.lines.length
  }

  return {
    lsx: only
      ? {
          id: only.id,
          code: only.code,
          customer_name: only.customer_name,
          ship_date: only.ship_date,
          status: only.status,
        }
      : null,
    stage,
    stage_label: stagesCat.find((s) => s.code === stage)?.label ?? stage,
    stages,
    stage_cfg: stageCfg,
    teams: depts
      .filter((d) => d.workspace_id === 'production')
      .map((d) => ({
        id: d.id,
        name: d.name,
        stage_code: resolveTeamStage(d, stagesCat),
      })),
    targets: todayTargets
      .filter((t) => t.stage === stage)
      .map((t) => ({ team_id: t.team_department_id, qty: t.qty })),
    groups: capped,
    suggested,
    recent_defect_reasons: reasons.slice(0, 15).map((r) => r.reason),
    defect_codes: codesForStage(allDefectCodes, stage),
    truncated,
    stage_fields: fieldsForStage(allStageFields, stage),
    today: todayIso,
    // `listActive` vốn chỉ trả lệnh approved/in_progress, nên mọi lệnh trong
    // phạm vi đều ghi được. Lọc hẹp về một lệnh thì vẫn kiểm lại cho chắc.
    can_record: only
      ? only.status === 'approved' || only.status === 'in_progress'
      : scope.length > 0,
  }
}

/** Quy cách phôi của một chi tiết; không khai số nào thì null. */
function specOf(c: {
  spec_thickness_mm: number | null
  spec_width_mm: number | null
  spec_length_mm: number | null
  wall_thickness_mm: number | null
}): EntrySheetLine['spec'] {
  const n = (v: number | null) => (v == null || !(Number(v) > 0) ? null : Number(v))
  const spec = {
    t: n(c.spec_thickness_mm),
    w: n(c.spec_width_mm),
    l: n(c.spec_length_mm),
    wall: n(c.wall_thickness_mm),
  }
  return spec.t || spec.w || spec.l || spec.wall ? spec : null
}
