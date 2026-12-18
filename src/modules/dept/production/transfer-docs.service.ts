import { transferDocsRepo, type TransferDoc } from './transfer-docs.repo'
import { ghepGiaCongVaoTotals, type GiaCongVaoO } from '@/lib/gia-cong-vao-so'
import { giaCongCacLenh } from './gia-cong-cac-lenh'
import { transfersRepo, type Transfer } from './transfers.repo'
import { gopTon, type SpTon, type TonDong } from '@/lib/ton-btp'
import { gopDauVao, type DauVaoNhom, type DauVaoNhomVao } from '@/lib/dau-vao-ghep'
import { dungDauVao } from './dau-vao.build'
import { componentsRepo, type ComponentRow } from './components.repo'
import { productionRepo, type ProductionOrderWithOrders } from './production.repo'
import { entriesRepo } from './entries.repo'
import { jobsRepo } from './jobs.repo'
import { lsxLinesRepo, type LsxLine } from './lsx-lines.repo'
import { departmentsRepo } from '@/modules/core/departments/departments.repo'
import { usersRepo } from '@/modules/core/users/users.repo'
import { resolveTeamStage } from '@/lib/stage-for-dept'
import { countingOf, type Counting } from '@/lib/stage-config'
import { componentRoute } from '@/lib/stage-route'
import { khoaCum } from '@/lib/khoa-cum'
import {
  FINISH_ROW_NAME,
  finishRouteOverride,
  finishRowId,
  finishRowLineId,
  isFinishRow,
  isFinishRowId,
  lineUnit,
} from '@/lib/finish-stages'
import {
  DEFAULT_ASSEMBLY_NAME,
  defaultAssemblyId,
  defaultAssemblyLineId,
  defaultAssemblyOutputs,
  isDefaultAssemblyId,
  resolveCountingPlan,
} from '@/lib/default-assembly'
import { calcComponent } from '@/lib/component-needs'
import { quyCachChiTiet } from '@/lib/quy-cach-chi-tiet'
import { nhanDot } from '@/lib/lsx-sheet-cells'
import { materializeDefaultAssembly } from './default-assembly.materialize'
import { materializeFinishRow } from './finish-row.materialize'
import { countsAsOfficial, type EntryDocStatus } from '@/lib/entry-doc-flow'
import { totalKey, transferTotals, wipNumbers } from '@/lib/wip-numbers'
import { ngayApDungPgt, phieuSoDuTuDuLieu } from './so-du-dau.service'
import { vnTodayIso } from '@/lib/local-date'
import { tomTatPhieu, type PgtTomTat } from '@/lib/pgt-list'
import { tomChoGiao, xepChoGiao, type ChoGiaoTom } from '@/lib/pgt-cho-giao'
import { dvOf } from '@/lib/pgt-nhom'
import { sinhChenh, vuongNhan, type DongNhan } from '@/lib/pgt-nhan'
import {
  gopDuThieu,
  theoCongDoan,
  type DtDong,
  type DtNguon,
  type DtSo,
} from '@/lib/du-thieu'
import { congDv, type ChangNguon } from '@/lib/pgt-lenh'
import { isProductionLeader, isProductionStat } from './perms'
import { assertAction, canAction } from '@/modules/core/rbac/rbac.service'
import { BadRequest, Forbidden, NotFound } from '@/server/http'
import type { User } from '@/modules/core/users/users.repo'
import type {
  TransferDocActionInput,
  TransferDocCreateInput,
} from './transfer-docs.schema'

/**
 * PHIẾU GIAO TỔ (PGT, 0289) — B4 của docs/san-xuat-cau-hinh-thiet-ke.md.
 *
 * Hai nhịp: tổ giao lập (da_giao) → tổ nhận xác nhận (da_nhan). Huỷ khi chưa
 * nhận (ghi lý do). Đã nhận thì KHÔNG sửa — lập phiếu ĐẢO (from/to hoán đổi,
 * `reverses_doc_id`), sinh ra đã-nhận luôn vì là bút toán sửa. Năm con số
 * (xong · đã giao · đã nhận · tồn · khả dụng) tính ở lib/wip-numbers — cùng
 * hàm với Ghi sản lượng.
 *
 * Không bắt lập phiếu: ghi sổ công đoạn sau vẫn được, chỉ cảnh báo vượt khả
 * dụng. Phiếu là thứ làm "tồn tại công đoạn" có nghĩa, không phải cổng chặn.
 */

export type PgtLineView = {
  id: string
  component_id: string
  name: string
  cluster: string | null
  product_code: string
  unit: string | null
  qty: number
  received_qty: number | null
  diff_reason: string | null
}

export type PgtDocView = {
  id: string
  doc_no: string
  lsx_id: string
  lsx_code: string
  customer_name: string
  ship_date: string | null
  from_stage: string
  from_team_id: string | null
  to_stage: string
  to_team_id: string | null
  entry_date: string
  status: TransferDoc['status']
  note: string | null
  cancel_reason: string | null
  reverses_doc_id: string | null
  reverses_doc_no: string | null
  received_at: string | null
  lines: PgtLineView[]
}

export type GiaoNhanPayload = {
  /** Tổ của người xem (phòng ban thuộc xưởng), null nếu không thuộc tổ nào. */
  me: { team_id: string; stage: string | null } | null
  teams: { id: string; name: string; stage_code: string | null }[]
  stages: { code: string; label: string }[]
  lsx: { id: string; code: string; customer_name: string; ship_date: string | null }[]
  /** Lệnh mở từ `?lsx=` (còn đang chạy) — ô Lệnh + bộ lọc đứng sẵn ở đó. */
  lsx_chon: string | null
  docs: PgtDocView[]
  today: string
  can_record: boolean
}

/** Một hàng của DANH SÁCH phiếu (B3, 02/12/2026) — tóm tắt, không mang dòng. */
export type PgtListRow = PgtTomTat & {
  id: string
  doc_no: string
  entry_date: string
  lsx_id: string
  lsx_code: string
  customer_name: string
  /** Lệnh đã xong / huỷ — danh sách vẫn giữ phiếu của nó. */
  lsx_closed: boolean
  from_stage: string
  from_team_id: string | null
  to_stage: string
  to_team_id: string | null
  status: TransferDoc['status']
  reverses_doc_id: string | null
  reverses_doc_no: string | null
  reversed_by_no: string | null
  created_by_name: string | null
  /** Người nhận ghi lúc lập — trống thì nhận hộ phải ghi tên (nhận đủ hàng loạt). */
  receiver_name: string | null
}

export type DanhSachPayload = {
  me: { team_id: string } | null
  teams: { id: string; name: string; stage_code: string | null }[]
  stages: { code: string; label: string }[]
  /** Lệnh để lọc: đang chạy + đã xong (lệnh xong vẫn tra phiếu được). */
  lsx: {
    id: string
    code: string
    customer_name: string
    ship_date: string | null
    closed: boolean
  }[]
  ky: { tu: string; den: string; lsx: string | null }
  rows: PgtListRow[]
  /** Tab "Chờ giao" (bản vẽ KjjNMh9p…, 03/12/2026) — mọi lệnh đang chạy. */
  cho_giao: ChoGiaoRow[]
  /** Vai người xem → tab mặc định (Q1): Thống kê → Chờ giao, tổ trưởng → Chờ nhận. */
  vai: 'thong_ke' | 'to_truong' | 'quan_ly'
  today: string
}

/**
 * TRANG GIAO NHẬN CỦA MỘT LỆNH (bản vẽ 97Zyer67… màn 2, 04/12/2026): mọi phiếu
 * của lệnh (không theo kỳ) + dòng nguồn gom theo chặng — dải đường đi tính ở
 * client bằng `dsChang` (lib, có test).
 */
export type TrangLenhPayload = {
  lsx: {
    id: string
    code: string
    customer_name: string
    ship_date: string | null
    closed: boolean
    /** Số mã SP của lệnh. */
    sp: number
  }
  teams: { id: string; name: string; stage_code: string | null }[]
  stages: { code: string; label: string }[]
  rows: PgtListRow[]
  nguon: ChangNguon[]
  /** Đủ / thiếu theo mã → cụm → chi tiết × công đoạn (B1, 12/12/2026), đã gộp đợt. */
  du_thieu: DtDong[]
  /** Tên mã SP (tab Đủ / thiếu). */
  sp_ten: Record<string, string>
  /** SL đơn của mã, cộng mọi đợt. */
  sp_sl: Record<string, number>
  today: string
}

/** Một hàng tab Chờ giao: lệnh × công đoạn còn hàng làm xong chưa giao. */
export type ChoGiaoRow = ChoGiaoTom & {
  lsx_id: string
  lsx_code: string
  customer_name: string
  ship_date: string | null
  stage: string
  /** Ngày ghi sổ chính thức gần nhất ở công đoạn này (null = chưa ghi). */
  ghi_cuoi: string | null
  /** Ngày phiếu giao gần nhất đi từ công đoạn này (trừ huỷ / phiếu đảo). */
  giao_cuoi: string | null
}

/** Trang LẬP PHIẾU (/thongke/giao-nhan/moi, B1 02/12/2026) — chỉ danh mục, không tải phiếu. */
export type LapPhieuPayload = {
  me: { team_id: string; stage: string | null } | null
  /** `head` = tên tổ trưởng (mặc định ô người giao / nhận — Q4), null nếu chưa gán. */
  teams: { id: string; name: string; stage_code: string | null; head: string | null }[]
  stages: { code: string; label: string }[]
  lsx: { id: string; code: string; customer_name: string; ship_date: string | null }[]
  lsx_chon: string | null
  today: string
}

/** Một dòng trên trang chi tiết / phiếu in. */
export type PgtDetailLine = {
  id: string
  component_id: string
  product_code: string
  dot: string | null
  cluster: string | null
  name: string
  spec: string | null
  unit: string
  qty: number
  received_qty: number | null
  /** Lỗi lúc nhận + mã lý do (0318, B2). */
  defect_qty: number
  defect_reason: string | null
  diff_reason: string | null
  note: string | null
  /** Vết sửa số giao khi còn chờ nhận ("03/12 sửa giao 10 → 8: lý do"). */
  sua_vet: string | null
}

/** Trang chi tiết phiếu (B2, bản vẽ C3CFrTWY… mục C) + phiếu in (mục D). */
export type PgtDetail = {
  id: string
  doc_no: string
  status: TransferDoc['status']
  lsx: { id: string; code: string; customer_name: string; ship_date: string | null }
  from: { team_id: string | null; team: string; stage: string; stage_label: string }
  to: { team_id: string | null; team: string; stage: string; stage_label: string }
  entry_date: string
  note: string | null
  cancel_reason: string | null
  giver_name: string | null
  receiver_name: string | null
  created_by_name: string | null
  created_at: string
  received_by_name: string | null
  received_at: string | null
  /** Người bấm nhận KHÔNG thuộc tổ nhận (Thống kê nhận hộ). */
  nhan_ho: boolean
  reverses: { id: string; doc_no: string } | null
  reversed_by: { id: string; doc_no: string }[]
  lines: PgtDetailLine[]
  /**
   * `sua`: sửa số giao khi phiếu còn chờ nhận — MỌI người ghi giao nhận (Thống
   * kê) sửa được, không riêng người lập: giao gì, bao nhiêu là Thống kê quyết
   * (chủ dự án 03/12/2026).
   */
  can: { nhan: boolean; huy: boolean; dao: boolean; sua: boolean }
  /** Người xem sẽ là NHẬN HỘ nếu bấm nhận (không thuộc tổ nhận, không quản lý). */
  se_nhan_ho: boolean
  /** Tổ trưởng tổ nhận — mặc định ô người nhận khi phiếu chưa ghi. */
  to_head: string | null
  /** 'tra_loi' = phiếu trả hàng lỗi PTL (B4). */
  kind: 'giao' | 'tra_loi'
  /** Dòng chênh của phiếu (B3) — tab Chênh + dải kết quả sau khi nhận. */
  chenh: PgtChenh[]
  /** Phiếu chờ nhận kế tiếp của cùng tổ nhận (Q10) — null nếu hết. */
  ke_tiep: string | null
  /** Phiếu trả lỗi: dòng chênh sinh ra nó + phiếu giao lại đã lập (B4). */
  tra_loi: {
    tu_phieu: string | null
    giao_lai: { doc_no: string; status: TransferDoc['status']; qty: number }[]
  } | null
  /** Phiếu giao sinh từ xử lý chênh: bù cho dòng Thiếu, hay giao lại hàng của PTL. */
  noi: { loai: 'bu' | 'giao_lai'; doc_no: string | null } | null
}

export type PgtChenh = {
  id: string
  transfer_id: string
  kind: 'loi' | 'thieu' | 'thua'
  qty: number
  status: 'mo' | 'xong'
  cach: string | null
  reason: string | null
  ref_doc_no: string | null
}

/** Dòng màn TỒN BTP (GĐ1·2): dòng nguồn lập phiếu ở một công đoạn + lệnh + đang giao đi. */
export type TonBtpRow = TransferSourceRow & {
  lsx_id: string
  lsx_code: string
  customer_name: string
  stage: string
  /** Σ phiếu đã giao từ công đoạn này mà tổ nhận chưa xác nhận. */
  dang_giao: number
}

/** Tổng quan + Tồn BTP: danh sách phiếu (cùng tab) + dòng tồn. */
export type LuanChuyenPayload = DanhSachPayload & {
  ton: TonDong[]
  /** Tên + SL đơn từng mã SP của lệnh đang chạy (bản vẽ v2 Tồn BTP, Q4). */
  sp: SpTon[]
  /** Số phiếu giao của lệnh còn chờ tổ nhận (dải trường tầng 2, Q3). */
  phieu_cho: Record<string, number>
  /** Đầu vào chờ làm ở công đoạn ghép / đầu chặng thành phẩm (bản vẽ FWUQk21p…, 11/12/2026). */
  dau_vao: DauVaoNhom[]
  /** Lệnh đang chạy chưa có bảng chi tiết (trang Việc giao nhận, B1 12/12/2026). */
  chua_bang: { id: string; code: string }[]
}

/** Trang THEO LỆNH (B1, 12/12/2026): mỗi lệnh đang chạy một hàng, ô = đủ / thiếu. */
export type TheoLenhPayload = {
  stages: { code: string; label: string }[]
  lsx: {
    id: string
    code: string
    customer_name: string
    ship_date: string | null
    n_ma: number
    co_bang: boolean
    /** Có trong tab Chờ giao (còn hàng làm xong chưa giao). */
    cho_giao: boolean
    cells: Record<string, DtSo[]>
  }[]
  today: string
}

export type TransferSourceRow = {
  component_id: string
  name: string
  cluster: string | null
  product_code: string
  /** Tên SP (tên Việt của dòng lệnh, thiếu thì tên nước ngoài) — mã thôi thì không ai nhận ra (12/12/2026). */
  product_name: string | null
  unit: string | null
  kind: 'part' | 'assembly'
  /** Dòng SP (đợt xuất) của lệnh — một mã SP có thể nằm ở nhiều đợt (02 ROSCO: 6 đợt / mã). */
  line_id: string
  /** Nhãn đợt: `ship_label` của dòng, thiếu thì "xuất dd/mm", thiếu nữa thì null. */
  dot: string | null
  /** Ngày xuất của đợt (yyyy-mm-dd) — xếp đợt sớm trước khi rải số theo cụm (v2, 03/12/2026). */
  dot_date: string | null
  /** Số phải làm của dòng (định mức × SL dòng SP) — tham chiếu, cùng đơn vị với "xong". */
  need: number
  /** Quy cách (vật liệu · tiết diện · dài) — null khi bảng chi tiết không ghi. */
  spec: string | null
  /**
   * Số chi tiết cho MỘT cụm (chi tiết trong cụm = `qty_per_assembly`) hoặc cho MỘT bộ SP
   * (chi tiết rời = cần / SL dòng). Lập phiếu gõ "300 cụm" → mỗi chi tiết = 300 × số này
   * (12/12/2026, chủ dự án: "giao đủ chi tiết để làm 300 cụm phải tự tính"). null = cụm /
   * bộ (chính nó là thứ giao) hoặc chưa có định mức.
   */
  per_cum?: number | null
  /** Σ đạt chính thức ở công đoạn giao. */
  done: number
  /** Σ phiếu giao đi từ công đoạn này (trừ đã đảo). */
  shipped: number
  /** Σ ĐẠT tổ sau đã nhận của phiếu đi từ công đoạn này (C3) — Đủ / thiếu đo bằng số này. */
  nhan_dat?: number
  /** Lỗi đang sửa ở công đoạn này (B4) — không vào khả dụng, vào tồn. */
  dang_sua?: number
  on_hand: number
  /** Công đoạn kế tiếp trên lộ trình của dòng — gợi ý "đến". */
  next_stage: string | null
  /** Cụm mặc nhiên chưa vật chất hoá (id ảo) — lập phiếu sẽ sinh dòng thật. */
  virtual?: boolean
}

// MỘT luật nhãn đợt cho Giao nhận và Sổ công đoạn — `nhanDot` (lib/lsx-sheet-cells).
const dotOf = (l: LsxLine): string | null => nhanDot(l)

const isMgmt = (u: User) => u.role === 'admin' || u.role === 'manager'

async function loadLsx(lsxId: string) {
  const lsx = await productionRepo.findById(lsxId)
  if (!lsx) throw NotFound('Lệnh không tồn tại')
  if (lsx.status !== 'approved' && lsx.status !== 'in_progress') {
    throw BadRequest('Chỉ lập phiếu giao cho lệnh đã duyệt / đang sản xuất')
  }
  return lsx
}

/**
 * Nguồn lập phiếu + ngữ cảnh đã tải (để `create` vật chất hoá cụm mặc nhiên
 * mà không đọc lệnh lần hai). Thuật toán số: cùng `wipNumbers` với Ghi sản
 * lượng và Hồ sơ lệnh — ba màn một số.
 */
async function loadSource(
  _user: User,
  lsxId: string,
  stage: string | null,
): Promise<{ rows: TransferSourceRow[]; ctx: NguonCtx }> {
  await loadLsx(lsxId)
  const [components, lines, jobs, entries, docs, rawLines, stagesCat, cutoff, gc] =
    await Promise.all([
      componentsRepo.listByLsx(lsxId),
      lsxLinesRepo.listLines(lsxId),
      jobsRepo.listByLsx(lsxId),
      entriesRepo.listByLsxWithStatusBulk([lsxId]),
      transferDocsRepo.listByLsxBulk([lsxId]),
      transfersRepo.listRawByLsx(lsxId),
      productionRepo.listStages(),
      ngayApDungPgt(),
      giaCongCacLenh([lsxId]),
    ])
  const ctx = dungNguon(
    { components, lines, jobs, entries, docs, rawLines },
    countingOf(stagesCat),
    cutoff,
    gc.get(lsxId),
  )
  return { rows: stage ? tinhNguon(ctx, stage) : [], ctx }
}

type NguonVao = {
  components: ComponentRow[]
  lines: LsxLine[]
  jobs: { production_order_line_id: string; stage: string; seq: number }[]
  entries: {
    component_id: string
    stage: string
    qty: number
    defect_qty?: number | null
    rework_qty?: number | null
    doc_status: string
    entry_date: string
  }[]
  docs: Parameters<typeof transferTotals>[0]
  rawLines: Parameters<typeof transferTotals>[1]
}
type NguonCtx = {
  components: ComponentRow[]
  lines: LsxLine[]
  planned: Map<string, string[]>
  counting: Counting
  /** Σ đạt chính thức theo `stage|component`. */
  done: Map<string, number>
  totals: ReturnType<typeof transferTotals>
}

/** Dữ liệu MỘT lệnh → ngữ cảnh tính nguồn ở mọi công đoạn (đọc DB một lần). */
function dungNguon(
  v: NguonVao,
  counting: Counting,
  cutoff: string | null = null,
  /** Phiếu gia công của lệnh (B2 bước 3b) — đạt vào "xong", giao / nhận vào phiếu. */
  gc?: GiaCongVaoO,
): NguonCtx {
  const planned = new Map<string, string[]>()
  for (const j of [...v.jobs].sort((a, b) => a.seq - b.seq)) {
    const arr = planned.get(j.production_order_line_id) ?? []
    arr.push(j.stage)
    planned.set(j.production_order_line_id, arr)
  }
  const done = new Map<string, number>()
  for (const e of v.entries) {
    if (!countsAsOfficial(e.doc_status as EntryDocStatus)) continue
    const k = `${e.stage}|${e.component_id}`
    done.set(k, (done.get(k) ?? 0) + Number(e.qty))
  }
  for (const x of gc?.dat ?? []) {
    const k = `${x.stage}|${x.component_id}`
    done.set(k, (done.get(k) ?? 0) + x.qty)
  }
  return {
    components: v.components,
    lines: v.lines,
    planned,
    counting,
    done,
    // Từ ngày áp dụng (GĐ1·1, 10/12/2026): phiếu số dư đầu cộng vào như một
    // phiếu đã nhận — "tồn" = xong − đã giao theo phiếu, không suy từ sổ sau.
    totals: (() => {
      const sd = phieuSoDuTuDuLieu({
        cutoff,
        lines: v.lines,
        components: v.components,
        jobs: v.jobs,
        entries: v.entries.filter((e) =>
          countsAsOfficial(e.doc_status as EntryDocStatus),
        ),
        counting,
      })
      const t = transferTotals([...v.docs, ...sd.docs], [...v.rawLines, ...sd.lines])
      if (gc) ghepGiaCongVaoTotals(t, gc)
      return t
    })(),
  }
}

/**
 * TAB CHỜ GIAO: mọi lệnh đang chạy × mọi công đoạn còn tồn chưa giao. Đọc DB
 * MỘT lượt cho cả loạt lệnh (bulk), rồi chạy đúng `tinhNguon` của lưới Lập
 * phiếu từng công đoạn — số trên hàng = số lưới bày khi bấm "Lập phiếu ›".
 */
async function tinhChoGiao(
  /** Ngày áp dụng ép tay (đo thử trước khi bật); bỏ trống = đọc settings. */
  ngay?: string | null,
): Promise<ChoGiaoRow[]> {
  return (await tinhBulk(ngay)).cho_giao
}

/**
 * MỘT lượt đọc DB cho mọi lệnh đang chạy → hai thứ cùng nguồn `tinhNguon`:
 * hàng Chờ giao (lệnh × công đoạn) và dòng Tồn BTP (lệnh × dòng × công đoạn,
 * GĐ1·2 10/12/2026). Tổng quan cộng từ dòng Tồn BTP — ba màn một số.
 */
async function tinhBulk(
  ngay?: string | null,
  /** Chỉ một lệnh (Lập phiếu lúc chưa chọn tổ — bản vẽ RZL2DquF… Q2, 10/12/2026). */
  chiLenh?: string,
): Promise<{
  cho_giao: ChoGiaoRow[]
  ton: TonBtpRow[]
  sp: SpTon[]
  phieu_cho: Record<string, number>
  dau_vao: DauVaoNhomVao[]
  /** Đủ / thiếu (B1 12/12/2026): dòng nguồn mọi công đoạn, gộp đợt, theo lệnh. */
  du_thieu: Map<string, DtDong[]>
  /** Lệnh đang chạy chưa có bảng chi tiết — chưa tính được giao nhận. */
  chua_bang: { id: string; code: string }[]
}> {
  const active = (await productionRepo.listActive()).filter(
    (l) => !chiLenh || l.id === chiLenh,
  )
  const ids = active.map((l) => l.id)
  if (!ids.length)
    return {
      cho_giao: [],
      ton: [],
      sp: [],
      phieu_cho: {},
      dau_vao: [],
      du_thieu: new Map(),
      chua_bang: [],
    }
  const [components, lines, jobs, entries, docs, rawLines, stagesCat, cutoff, gcs] =
    await Promise.all([
      componentsRepo.listByLsxBulk(ids),
      lsxLinesRepo.listLinesBulk(ids),
      jobsRepo.listByLsxBulk(ids),
      entriesRepo.listByLsxWithStatusBulk(ids),
      transferDocsRepo.listByLsxBulk(ids),
      transfersRepo.listRawByLsxBulk(ids),
      productionRepo.listStages(),
      ngay !== undefined ? ngay : ngayApDungPgt(),
      giaCongCacLenh(ids),
    ])
  const counting = countingOf(stagesCat)
  const theo = <T extends { production_order_id: string }>(xs: T[]) => {
    const m = new Map<string, T[]>()
    for (const x of xs)
      m.set(x.production_order_id, [...(m.get(x.production_order_id) ?? []), x])
    return (id: string) => m.get(id) ?? []
  }
  const [cOf, lOf, jOf, eOf, dOf, tOf] = [
    theo(components),
    theo(lines),
    theo(jobs),
    theo(entries),
    theo(docs),
    theo(rawLines),
  ]
  const out: ChoGiaoRow[] = []
  const ton: TonBtpRow[] = []
  const sp = new Map<string, SpTon>()
  const phieuCho: Record<string, number> = {}
  const dauVao: DauVaoNhomVao[] = []
  const duThieu = new Map<string, DtDong[]>()
  const chuaBang: { id: string; code: string }[] = []
  for (const lsx of active) {
    if (!cOf(lsx.id).length) chuaBang.push({ id: lsx.id, code: lsx.code })
    const dtNguon: DtNguon[] = []
    for (const l of lOf(lsx.id)) {
      const k = `${lsx.id}|${l.product_code}`
      const o = sp.get(k)
      if (o) o.qty += Number(l.qty)
      else
        sp.set(k, {
          lsx_id: lsx.id,
          product_code: l.product_code,
          name: (l.name_vi || l.name_foreign || '').replace(/\s+/g, ' ').trim(),
          customer_code:
            l.customer_item_code && l.customer_item_code !== l.product_code
              ? l.customer_item_code
              : null,
          qty: Number(l.qty),
          unit: l.unit,
        })
    }
    const cho = dOf(lsx.id).filter((d) => d.status === 'da_giao' && !d.reverses_doc_id)
    if (cho.length) phieuCho[lsx.id] = cho.length
    const ctx = dungNguon(
      {
        components: cOf(lsx.id),
        lines: lOf(lsx.id),
        jobs: jOf(lsx.id),
        entries: eOf(lsx.id),
        docs: dOf(lsx.id),
        rawLines: tOf(lsx.id),
      },
      counting,
      cutoff,
      gcs.get(lsx.id),
    )
    dauVao.push(
      ...dungDauVao({
        lsx_id: lsx.id,
        components: ctx.components,
        lines: ctx.lines,
        planned: ctx.planned,
        counting,
        totals: ctx.totals,
        entries: eOf(lsx.id).filter((e) =>
          countsAsOfficial(e.doc_status as EntryDocStatus),
        ),
        theoPhieu: cutoff != null,
      }),
    )
    const maxNgay = (xs: string[]) =>
      xs.length ? xs.reduce((a, b) => (a > b ? a : b)) : null
    // Đang giao đi = phiếu đã giao, tổ nhận chưa xác nhận (theo dòng × công đoạn giao).
    const dangGiao = new Map<string, number>()
    const choIds = new Set(
      dOf(lsx.id)
        .filter((d) => d.status === 'da_giao' && !d.reverses_doc_id)
        .map((d) => d.id),
    )
    const fromOf = new Map(dOf(lsx.id).map((d) => [d.id, d.from_stage]))
    for (const t of tOf(lsx.id)) {
      if (!t.doc_id || !choIds.has(t.doc_id)) continue
      const k = totalKey(t.component_id, fromOf.get(t.doc_id) ?? '')
      dangGiao.set(k, (dangGiao.get(k) ?? 0) + Number(t.qty))
    }
    for (const s of stagesCat) {
      const nguon = tinhNguon(ctx, s.code)
      for (const r of nguon) dtNguon.push({ ...r, stage: s.code })
      for (const r of nguon) {
        const dg = dangGiao.get(totalKey(r.component_id, s.code)) ?? 0
        if (r.done <= 0 && dg <= 0) continue
        ton.push({
          ...r,
          lsx_id: lsx.id,
          lsx_code: lsx.code,
          customer_name: lsx.customer_name,
          stage: s.code,
          dang_giao: Math.round(dg * 1000) / 1000,
        })
      }
      const tom = tomChoGiao(nguon)
      if (!tom) continue
      out.push({
        ...tom,
        lsx_id: lsx.id,
        lsx_code: lsx.code,
        customer_name: lsx.customer_name,
        ship_date: lsx.ship_date,
        stage: s.code,
        ghi_cuoi: maxNgay(
          eOf(lsx.id)
            .filter(
              (e) =>
                e.stage === s.code && countsAsOfficial(e.doc_status as EntryDocStatus),
            )
            .map((e) => e.entry_date),
        ),
        giao_cuoi: maxNgay(
          dOf(lsx.id)
            .filter(
              (d) =>
                d.from_stage === s.code && d.status !== 'da_huy' && !d.reverses_doc_id,
            )
            .map((d) => d.entry_date),
        ),
      })
    }
    duThieu.set(lsx.id, gopDuThieu(dtNguon, counting.finish))
  }
  return {
    cho_giao: xepChoGiao(out),
    ton,
    sp: [...sp.values()],
    phieu_cho: phieuCho,
    dau_vao: dauVao,
    du_thieu: duThieu,
    chua_bang: chuaBang,
  }
}

/**
 * Hàng DANH SÁCH phiếu (tóm tắt, không dòng) — dùng chung cho danh sách Giao
 * nhận và trang giao nhận của một lệnh: hai màn một cách tóm tắt phiếu.
 */
async function hangPhieu(
  docs: TransferDoc[],
  lsxAll: ProductionOrderWithOrders[],
): Promise<PgtListRow[]> {
  const lsxById = new Map(lsxAll.map((l) => [l.id, l]))
  const ngoai = [...new Set(docs.map((d) => d.production_order_id))].filter(
    (id) => !lsxById.has(id),
  )
  const [lines, codes, names] = await Promise.all([
    transferDocsRepo.listLinesBriefBulk(docs.map((d) => d.id)),
    ngoai.length
      ? productionRepo.listCodesByIds(ngoai)
      : Promise.resolve(new Map<string, string>()),
    usersRepo.displayNamesByIds([
      ...new Set(docs.map((d) => d.created_by).filter((x): x is string => !!x)),
    ]),
  ])
  const linesByDoc = new Map<string, typeof lines>()
  for (const l of lines) {
    const arr = linesByDoc.get(l.doc_id) ?? []
    arr.push(l)
    linesByDoc.set(l.doc_id, arr)
  }
  const docNo = new Map(docs.map((d) => [d.id, d.doc_no]))
  const daoBoi = new Map(
    docs.filter((d) => d.reverses_doc_id).map((d) => [d.reverses_doc_id!, d.doc_no]),
  )
  return docs.map((d) => {
    const own = lsxById.get(d.production_order_id)
    return {
      ...tomTatPhieu(linesByDoc.get(d.id) ?? [], d.status === 'da_nhan'),
      id: d.id,
      doc_no: d.doc_no,
      entry_date: d.entry_date,
      lsx_id: d.production_order_id,
      lsx_code: own?.code ?? codes.get(d.production_order_id) ?? '',
      customer_name: own?.customer_name ?? '',
      lsx_closed: !own || own.status === 'completed',
      from_stage: d.from_stage,
      from_team_id: d.from_team_id,
      to_stage: d.to_stage,
      to_team_id: d.to_team_id,
      status: d.status,
      reverses_doc_id: d.reverses_doc_id,
      reverses_doc_no: d.reverses_doc_id ? (docNo.get(d.reverses_doc_id) ?? null) : null,
      reversed_by_no: daoBoi.get(d.id) ?? null,
      created_by_name: d.created_by ? (names.get(d.created_by) ?? null) : null,
      receiver_name: d.receiver_name?.trim() || null,
    }
  })
}

/** Dòng nguồn của lệnh tại `stage` — thuần trên ngữ cảnh đã tải. */
/** Chi tiết / 1 cụm (trong cụm) hoặc / 1 bộ SP (chi tiết rời) — xem `TransferSourceRow.per_cum`. */
function perCumOf(c: ComponentRow, lineQty: number): number | null {
  if (c.kind !== 'part') return null
  if (c.cluster)
    return c.qty_per_assembly && c.qty_per_assembly > 0 ? c.qty_per_assembly : null
  const q = Number(lineQty) || 0
  if (q <= 0) return null
  const n = calcComponent(
    { qty_per_unit: c.qty_per_unit, dm_kg: c.dm_kg, pcs_per_bar: c.pcs_per_bar },
    q,
  ).total_needed
  return n > 0 ? Math.round((n / q) * 1e6) / 1e6 : null
}

function tinhNguon(ctx: NguonCtx, stage: string): TransferSourceRow[] {
  const { components, lines, planned, counting, totals } = ctx
  const doneAt = (id: string) => ctx.done.get(`${stage}|${id}`) ?? 0
  const rows: TransferSourceRow[] = []
  for (const line of lines) {
    const lineComps = components.filter((c) => c.production_order_line_id === line.id)
    const plan = resolveCountingPlan(lineComps, planned.get(line.id), counting)
    const routeOf = (c: ComponentRow) =>
      finishRouteOverride(c, counting.finish) ??
      plan.own_route.get(c.id) ??
      componentRoute(planned.get(line.id), c)
    for (const c of lineComps) {
      const route = routeOf(c)
      const i = route.indexOf(stage)
      if (i < 0) continue
      const t = totals.get(totalKey(c.id, stage))
      // Lỗi đang sửa (B4): phiếu trả lỗi đã trừ "đã giao" nhưng hàng chưa sửa xong
      // thì không khả dụng — cộng vào số đã ra khỏi khả dụng.
      const dangSua = t?.dang_sua ?? 0
      const n = wipNumbers({
        done: doneAt(c.id),
        shipped: (t?.shipped ?? 0) + dangSua,
        received: null,
        used: 0,
      })
      // Chi tiết bị gộp: lộ trình riêng bị cắt trước mốc ghép, nên bước kế
      // tiếp của nó là chính mốc ghép (tổ Phôi giao cho tổ Hàn) — không phải
      // "không còn gì".
      // Chi tiết trong CỤM THẬT (02/12/2026): hết lộ trình riêng thì đi vào cụm
      // cùng tên — bước kế là công đoạn ĐẦU của cụm (thường là Hàn). Trước đó
      // lệnh có cụm (02 ROSCO, 790 dòng) không gợi ý được tổ nhận nào.
      const absorbed = plan.own_route.has(c.id)
      const cum =
        c.kind === 'part' && c.cluster && i === route.length - 1
          ? lineComps.find(
              (x) => x.kind === 'assembly' && khoaCum(x.cluster) === khoaCum(c.cluster),
            )
          : undefined
      const next =
        route[i + 1] ??
        (cum ? (routeOf(cum)[0] ?? counting.join) : null) ??
        (absorbed && i === route.length - 1 ? counting.join : null) ??
        // Cụm hết lộ trình riêng (thường ở Sơn) đi tiếp vào chặng thành phẩm — trước
        // 12/12/2026 ra null, màn bày "Sơn → –" / "hết lộ trình".
        (c.kind === 'assembly' && !counting.finish.includes(stage)
          ? (counting.finish[0] ?? null)
          : null)
      rows.push({
        component_id: c.id,
        name: c.name,
        cluster: c.cluster,
        product_code: line.product_code,
        product_name: line.name_vi ?? line.name_foreign ?? null,
        line_id: line.id,
        dot: dotOf(line),
        dot_date: line.ship_date ?? null,
        unit: c.unit,
        kind: c.kind,
        need: calcComponent(
          { qty_per_unit: c.qty_per_unit, dm_kg: c.dm_kg, pcs_per_bar: c.pcs_per_bar },
          line.qty,
        ).total_needed,
        spec: quyCachChiTiet(c),
        per_cum: perCumOf(c, line.qty),
        done: n.done,
        shipped: t?.shipped ?? 0,
        nhan_dat: t?.delivered ?? 0,
        dang_sua: dangSua,
        on_hand: n.on_hand,
        next_stage: next,
      })
    }
    // Cụm mặc nhiên chưa vật chất hoá: xong = SUY từ sổ chi tiết bị gộp tại
    // công đoạn này (min chi tiết chậm nhất, cùng `defaultAssemblyOutputs` với
    // Ghi sản lượng); chưa có id thật nên "đã giao" = 0.
    const vi = plan.virtual_stages.indexOf(stage)
    if (vi >= 0) {
      const absorbed = lineComps
        .filter((c) => plan.own_route.has(c.id))
        .map((c) => ({
          total_needed: calcComponent(
            { qty_per_unit: c.qty_per_unit, dm_kg: c.dm_kg, pcs_per_bar: c.pcs_per_bar },
            line.qty,
          ).total_needed,
          outputs: [{ stage, done: doneAt(c.id), defect: 0 }],
        }))
      const out = defaultAssemblyOutputs([stage], line.qty, absorbed)[0]
      const n = wipNumbers({ done: out.done, shipped: 0, received: null, used: 0 })
      rows.push({
        component_id: defaultAssemblyId(line.id),
        name: DEFAULT_ASSEMBLY_NAME,
        cluster: null,
        product_code: line.product_code,
        product_name: line.name_vi ?? line.name_foreign ?? null,
        line_id: line.id,
        dot: dotOf(line),
        dot_date: line.ship_date ?? null,
        unit: lineUnit(line.unit),
        kind: 'assembly',
        need: line.qty,
        spec: null,
        done: n.done,
        shipped: n.shipped,
        on_hand: n.on_hand,
        next_stage:
          plan.virtual_stages[vi + 1] ??
          (counting.finish.includes(stage) ? null : (counting.finish[0] ?? null)),
        virtual: true,
      })
    }
    // Bộ THÀNH PHẨM chưa ghi sổ (chặng sau sơn, đếm theo dòng SP — lib/finish-stages):
    // id ảo `finish:<line>` như Ghi sản lượng bày. Thiếu khối này thì từ Lắp ráp trở
    // đi lập phiếu ra 0 dòng (đo 03/12/2026 trên 02/26-27 ROSCO). Chưa ghi sổ nên
    // xong = 0; bộ đã ghi sổ là dòng thật, đi vòng lặp trên qua finishRouteOverride.
    const fi = counting.finish.indexOf(stage)
    if (
      fi >= 0 &&
      lineComps.length > 0 &&
      !lineComps.some((c) => isFinishRow(c, counting.finish))
    ) {
      rows.push({
        component_id: finishRowId(line.id),
        name: FINISH_ROW_NAME,
        cluster: null,
        product_code: line.product_code,
        product_name: line.name_vi ?? line.name_foreign ?? null,
        line_id: line.id,
        dot: dotOf(line),
        dot_date: line.ship_date ?? null,
        unit: lineUnit(line.unit),
        kind: 'assembly',
        need: Number(line.qty) || 0,
        spec: null,
        done: 0,
        shipped: 0,
        on_hand: 0,
        next_stage: counting.finish[fi + 1] ?? null,
        virtual: true,
      })
    }
  }
  return rows
}

/**
 * Kế hoạch SỬA SỐ GIAO (thuần, có test): dòng đổi số → `doi` (kèm vết
 * "sửa giao a → b: lý do" nối vào `reason` cũ), dòng về 0 → `bo`. Bỏ hết
 * dòng thì chặn — muốn bỏ cả phiếu là Huỷ.
 */
export function suaSoGiao(
  lines: Pick<Transfer, 'id' | 'qty' | 'reason'>[],
  want: { transfer_id: string; qty: number }[],
  reason: string,
  today: string,
): { doi: { id: string; qty: number; reason: string }[]; bo: string[]; tomTat: string } {
  const byId = new Map(lines.map((t) => [t.id, t]))
  const dd = `${today.slice(8, 10)}/${today.slice(5, 7)}`
  const doi: { id: string; qty: number; reason: string }[] = []
  const bo: string[] = []
  for (const w of want) {
    const t = byId.get(w.transfer_id)
    if (!t) throw BadRequest('Dòng không thuộc phiếu này')
    const q = Math.round(w.qty * 1000) / 1000
    if (Math.abs(q - t.qty) < 0.0005) continue
    if (q === 0) {
      bo.push(t.id)
      continue
    }
    const vet = `${dd} sửa giao ${t.qty} → ${q}: ${reason.trim()}`
    doi.push({
      id: t.id,
      qty: q,
      reason: [t.reason, vet].filter(Boolean).join(' · ').slice(-300),
    })
  }
  if (!doi.length && !bo.length) throw BadRequest('Chưa đổi số dòng nào')
  if (bo.length >= lines.length) {
    throw BadRequest('Bỏ hết mọi dòng thì Huỷ phiếu, không sửa về 0')
  }
  const phan = [
    doi.length ? `${doi.length} dòng đổi số` : '',
    bo.length ? `bỏ ${bo.length} dòng` : '',
  ].filter(Boolean)
  return { doi, bo, tomTat: `${dd} sửa giao: ${phan.join(', ')} — ${reason.trim()}` }
}

/** Phiếu GIAO BÙ đã nhận → dòng chênh Thiếu nó xử lý đóng (B3). */
async function dongChenhBu(diffId: string, docId: string, by: string) {
  await transferDocsRepo.patchDiff(diffId, 'mo', {
    status: 'xong',
    cach: 'giao_bu',
    ref_doc_id: docId,
    resolved_by: by,
    resolved_at: new Date().toISOString(),
  })
}

export const transferDocsService = {
  /** Tab Chờ giao — mọi lệnh đang chạy × công đoạn còn tồn chưa giao. */
  choGiao: tinhChoGiao,

  /** Hộp giao nhận: mọi phiếu của các lệnh đang chạy (lọc một lệnh nếu có). */
  async inbox(user: User, filter: { lsxId?: string } = {}): Promise<GiaoNhanPayload> {
    const active = await productionRepo.listActive()
    const scope = filter.lsxId ? active.filter((l) => l.id === filter.lsxId) : active
    const ids = scope.map((l) => l.id)
    const [docs, rawLines, components, lines, depts, stagesCat] = await Promise.all([
      transferDocsRepo.listByLsxBulk(ids),
      transfersRepo.listRawByLsxBulk(ids),
      componentsRepo.listByLsxBulk(ids),
      lsxLinesRepo.listLinesBulk(ids),
      departmentsRepo.list(),
      productionRepo.listStages(),
    ])
    const compById = new Map(components.map((c) => [c.id, c]))
    const lineById = new Map(lines.map((l) => [l.id, l]))
    const lsxById = new Map(scope.map((l) => [l.id, l]))
    const docNo = new Map(docs.map((d) => [d.id, d.doc_no]))
    const linesByDoc = new Map<string, Transfer[]>()
    for (const t of rawLines) {
      if (!t.doc_id) continue
      const arr = linesByDoc.get(t.doc_id) ?? []
      arr.push(t)
      linesByDoc.set(t.doc_id, arr)
    }
    const teams = depts
      .filter((d) => d.workspace_id === 'production')
      .map((d) => ({
        id: d.id,
        name: d.name,
        stage_code: resolveTeamStage(d, stagesCat),
      }))
    const myTeam = user.department_id
      ? teams.find((t) => t.id === user.department_id)
      : null
    return {
      me: myTeam ? { team_id: myTeam.id, stage: myTeam.stage_code } : null,
      teams,
      stages: stagesCat.map((s) => ({ code: s.code, label: s.label })),
      lsx: active.map((l) => ({
        id: l.id,
        code: l.code,
        customer_name: l.customer_name,
        ship_date: l.ship_date,
      })),
      lsx_chon: filter.lsxId && lsxById.has(filter.lsxId) ? filter.lsxId : null,
      docs: docs.map((d) => {
        const own = lsxById.get(d.production_order_id)
        return {
          id: d.id,
          doc_no: d.doc_no,
          lsx_id: d.production_order_id,
          lsx_code: own?.code ?? '',
          customer_name: own?.customer_name ?? '',
          ship_date: own?.ship_date ?? null,
          from_stage: d.from_stage,
          from_team_id: d.from_team_id,
          to_stage: d.to_stage,
          to_team_id: d.to_team_id,
          entry_date: d.entry_date,
          status: d.status,
          note: d.note,
          cancel_reason: d.cancel_reason,
          reverses_doc_id: d.reverses_doc_id,
          reverses_doc_no: d.reverses_doc_id
            ? (docNo.get(d.reverses_doc_id) ?? null)
            : null,
          received_at: d.received_at,
          lines: (linesByDoc.get(d.id) ?? []).map((t) => {
            const c = compById.get(t.component_id)
            return {
              id: t.id,
              component_id: t.component_id,
              name: c?.name ?? '(dòng đã xoá)',
              cluster: c?.cluster ?? null,
              product_code: c
                ? (lineById.get(c.production_order_line_id)?.product_code ?? '')
                : '',
              unit: c?.unit ?? null,
              qty: t.qty,
              received_qty: t.received_qty,
              diff_reason: t.diff_reason,
            }
          }),
        }
      }),
      today: vnTodayIso(),
      can_record: true,
    }
  },

  /**
   * DANH SÁCH phiếu (B3, bản vẽ C3CFrTWY… mục A): phiếu trong kỳ tu–den CỘNG
   * mọi phiếu còn chờ nhận, gồm cả lệnh đã xong. Mỗi phiếu một hàng tóm tắt
   * (tomTatPhieu); dòng chi tiết xem ở trang phiếu.
   */
  async danhSach(
    user: User,
    f: { tu: string; den: string; lsxId?: string | null },
  ): Promise<DanhSachPayload> {
    const p: Partial<LuanChuyenPayload> = await this.luanChuyen(user, f)
    delete p.ton
    delete p.sp
    delete p.phieu_cho
    return p as DanhSachPayload
  },

  /**
   * Tổng quan + Tồn BTP (GĐ1·2, 10/12/2026): như danh sách + dòng tồn từng
   * (lệnh × dòng × công đoạn). Ô đếm Tổng quan = số trên tab danh sách (cùng
   * `trongTab` ở client), lưới công đoạn = Σ dòng tồn — không hàm đếm thứ hai.
   */
  async luanChuyen(
    user: User,
    f: { tu: string; den: string; lsxId?: string | null },
  ): Promise<LuanChuyenPayload> {
    const [docs, lsxAll, depts, stagesCat, bulk, laTk, laTt] = await Promise.all([
      transferDocsRepo.listForRange(f),
      productionRepo.listByStatus(['approved', 'in_progress', 'completed']),
      departmentsRepo.list(),
      productionRepo.listStages(),
      tinhBulk(),
      isProductionStat(user),
      isProductionLeader(user),
    ])
    const choGiao = bulk.cho_giao
    const teams = depts
      .filter((d) => d.workspace_id === 'production')
      .map((d) => ({
        id: d.id,
        name: d.name,
        stage_code: resolveTeamStage(d, stagesCat),
      }))
    const mine = user.department_id && teams.some((t) => t.id === user.department_id)
    return {
      me: mine ? { team_id: user.department_id! } : null,
      teams,
      stages: stagesCat.map((s) => ({ code: s.code, label: s.label })),
      lsx: lsxAll.map((l) => ({
        id: l.id,
        code: l.code,
        customer_name: l.customer_name,
        ship_date: l.ship_date,
        closed: l.status === 'completed',
      })),
      ky: { tu: f.tu, den: f.den, lsx: f.lsxId ?? null },
      rows: await hangPhieu(docs, lsxAll),
      cho_giao: f.lsxId ? choGiao.filter((r) => r.lsx_id === f.lsxId) : choGiao,
      vai: laTk ? 'thong_ke' : laTt ? 'to_truong' : 'quan_ly',
      today: vnTodayIso(),
      ton: gopTon(f.lsxId ? bulk.ton.filter((r) => r.lsx_id === f.lsxId) : bulk.ton),
      sp: bulk.sp,
      phieu_cho: bulk.phieu_cho,
      dau_vao: gopDauVao(
        f.lsxId ? bulk.dau_vao.filter((r) => r.lsx_id === f.lsxId) : bulk.dau_vao,
      ),
      chua_bang: bulk.chua_bang,
    }
  },

  /**
   * THEO LỆNH — giao đủ chưa (B1, bản vẽ CDbbzH7k… khung 3, duyệt A1–A5
   * 12/12/2026): mọi lệnh đang chạy × công đoạn, ô = Σ còn thiếu theo bậc đếm.
   * Cùng dòng nguồn với tab Chờ giao (`tinhBulk`) — "có hàng chờ giao" là CHÍNH
   * tập lệnh của tab đó.
   */
  async theoLenh(): Promise<TheoLenhPayload> {
    const [bulk, stagesCat, active] = await Promise.all([
      tinhBulk(),
      productionRepo.listStages(),
      productionRepo.listActive(),
    ])
    const codes = stagesCat.map((s) => s.code)
    const choLenh = new Set(bulk.cho_giao.map((r) => r.lsx_id))
    const nMa = new Map<string, number>()
    for (const s of bulk.sp) nMa.set(s.lsx_id, (nMa.get(s.lsx_id) ?? 0) + 1)
    return {
      stages: stagesCat.map((s) => ({ code: s.code, label: s.label })),
      lsx: [...active]
        .sort((a, b) => a.code.localeCompare(b.code))
        .map((l) => ({
          id: l.id,
          code: l.code,
          customer_name: l.customer_name,
          ship_date: l.ship_date,
          n_ma: nMa.get(l.id) ?? 0,
          co_bang: !bulk.chua_bang.some((x) => x.id === l.id),
          cho_giao: choLenh.has(l.id),
          cells: theoCongDoan(bulk.du_thieu.get(l.id) ?? [], codes),
        })),
      today: vnTodayIso(),
    }
  },

  /**
   * Trang giao nhận của một lệnh — đọc DB một lượt cho lệnh, chạy CHÍNH
   * `tinhNguon` của lưới Lập phiếu ở từng công đoạn (cùng số với Chờ giao), rồi
   * gom theo đơn vị. Lệnh đã xong vẫn xem được (tra phiếu cũ). null = không có lệnh.
   */
  async trangLenh(_user: User, lsxId: string): Promise<TrangLenhPayload | null> {
    const lsx = await productionRepo.findById(lsxId)
    if (!lsx) return null
    const [
      components,
      lines,
      jobs,
      entries,
      docsRaw,
      rawLines,
      stagesCat,
      depts,
      docs,
      cutoff,
      gc,
    ] = await Promise.all([
      componentsRepo.listByLsx(lsxId),
      lsxLinesRepo.listLines(lsxId),
      jobsRepo.listByLsx(lsxId),
      entriesRepo.listByLsxWithStatusBulk([lsxId]),
      transferDocsRepo.listByLsxBulk([lsxId]),
      transfersRepo.listRawByLsx(lsxId),
      productionRepo.listStages(),
      departmentsRepo.list(),
      transferDocsRepo.listForRange({ tu: '2000-01-01', den: '9999-12-31', lsxId }),
      ngayApDungPgt(),
      giaCongCacLenh([lsxId]),
    ])
    // Số dư đầu (GĐ1·1) cộng như ở Chờ giao / Tồn BTP — trước 12/12/2026 trang này
    // bỏ `cutoff` nên "còn" = mọi hàng đã làm, lệch tab Chờ giao.
    const counting = countingOf(stagesCat)
    const ctx = dungNguon(
      { components, lines, jobs, entries, docs: docsRaw, rawLines },
      counting,
      cutoff,
      gc.get(lsxId),
    )
    const dtNguon: DtNguon[] = []
    const maxNgay = (xs: string[]) =>
      xs.length ? xs.reduce((a, b) => (a > b ? a : b)) : null
    const nguon: ChangNguon[] = []
    for (const st of stagesCat) {
      const rs = tinhNguon(ctx, st.code)
      if (!rs.length) continue
      for (const r of rs) dtNguon.push({ ...r, stage: st.code })
      const theo = (pick: (r: TransferSourceRow) => number) =>
        congDv(rs.map((r) => [[dvOf(r), pick(r)] as [string, number]])).filter(
          ([, q]) => Math.abs(q) > 0.0005,
        )
      const tom = tomChoGiao(rs)
      const next = new Map<string, number>()
      for (const r of rs)
        if (r.next_stage) next.set(r.next_stage, (next.get(r.next_stage) ?? 0) + 1)
      nguon.push({
        stage: st.code,
        next_stage:
          tom?.next_stage ?? [...next].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
        xong: theo((r) => r.done),
        giao: theo((r) => r.shipped),
        con: tom?.ton ?? [],
        ghi_cuoi: maxNgay(
          entries
            .filter(
              (e) =>
                e.stage === st.code && countsAsOfficial(e.doc_status as EntryDocStatus),
            )
            .map((e) => e.entry_date),
        ),
        giao_cuoi: maxNgay(
          docsRaw
            .filter(
              (d) =>
                d.from_stage === st.code && d.status !== 'da_huy' && !d.reverses_doc_id,
            )
            .map((d) => d.entry_date),
        ),
      })
    }
    return {
      lsx: {
        id: lsx.id,
        code: lsx.code,
        customer_name: lsx.customer_name,
        ship_date: lsx.ship_date,
        closed: lsx.status !== 'approved' && lsx.status !== 'in_progress',
        sp: new Set(lines.map((l) => l.product_code)).size,
      },
      teams: depts
        .filter((d) => d.workspace_id === 'production')
        .map((d) => ({
          id: d.id,
          name: d.name,
          stage_code: resolveTeamStage(d, stagesCat),
        })),
      stages: stagesCat.map((s) => ({ code: s.code, label: s.label })),
      rows: await hangPhieu(docs, [lsx]),
      nguon,
      du_thieu: gopDuThieu(dtNguon, counting.finish),
      sp_ten: Object.fromEntries(
        lines.map((l) => [
          l.product_code,
          (l.name_vi || l.name_foreign || '').replace(/\s+/g, ' ').trim(),
        ]),
      ),
      sp_sl: lines.reduce<Record<string, number>>((m, l) => {
        m[l.product_code] = (m[l.product_code] ?? 0) + Number(l.qty)
        return m
      }, {}),
      today: vnTodayIso(),
    }
  },

  /**
   * Danh mục cho trang lập phiếu: tổ xưởng (kèm công đoạn + tổ trưởng), công
   * đoạn, lệnh đang chạy. Tổ trưởng là tài khoản "Thống kê …" thì không lấy làm
   * mặc định — đó là người ghi sổ, không phải người đứng ra giao hàng.
   */
  async lapPhieuMeta(
    user: User,
    filter: { lsxId?: string } = {},
  ): Promise<LapPhieuPayload> {
    const [active, depts, stagesCat] = await Promise.all([
      productionRepo.listActive(),
      departmentsRepo.list(),
      productionRepo.listStages(),
    ])
    const prod = depts.filter((d) => d.workspace_id === 'production')
    const heads = await usersRepo.displayNamesByIds(
      prod.map((d) => d.head_user_id).filter((x): x is string => !!x),
    )
    const teams = prod.map((d) => {
      const h = d.head_user_id ? (heads.get(d.head_user_id) ?? null) : null
      return {
        id: d.id,
        name: d.name,
        stage_code: resolveTeamStage(d, stagesCat),
        head: h && !/^thống kê/i.test(h.trim()) ? h : null,
      }
    })
    const mine = user.department_id
      ? teams.find((t) => t.id === user.department_id)
      : null
    return {
      me: mine ? { team_id: mine.id, stage: mine.stage_code } : null,
      teams,
      stages: stagesCat.map((s) => ({ code: s.code, label: s.label })),
      lsx: active.map((l) => ({
        id: l.id,
        code: l.code,
        customer_name: l.customer_name,
        ship_date: l.ship_date,
      })),
      lsx_chon:
        filter.lsxId && active.some((l) => l.id === filter.lsxId) ? filter.lsxId : null,
      today: vnTodayIso(),
    }
  },

  /**
   * Nguồn để LẬP PHIẾU: dòng của lệnh có đi qua `stage`, kèm xong · đã giao ·
   * tồn tại công đoạn đó.
   *
   * Cụm mặc nhiên (BOM phẳng, lib/default-assembly) CHƯA vật chất hoá cũng
   * được bày — với id ảo `default-asm:<line>` và "xong" SUY từ sổ chi tiết,
   * y như Ghi sản lượng. Trước 06/11/2026 chỉ dòng thật được bày, nên tổ Hàn
   * không giao được cụm cho Nguội trước lượt ghi sổ đầu — trong khi xưởng
   * thật là hàng đi trước sổ. `create` vật chất hoá nó lúc lập phiếu.
   */
  /**
   * Hàng Chờ giao của MỘT lệnh (lệnh × công đoạn còn hàng) — bảng "cặp tổ" ở Lập
   * phiếu khi chưa chọn tổ (Q2 bản vẽ RZL2DquF…). Cùng tinhBulk với tab Chờ giao.
   */
  /**
   * Đầu vào chờ làm của MỘT lệnh — dòng báo trước ở Ghi sản lượng (bản vẽ
   * FWUQk21p… khung 4, Q2 duyệt 11/12/2026). Cùng `tinhBulk` với Tồn BTP.
   */
  async dauVaoLenh(lsxId: string): Promise<DauVaoNhom[]> {
    return gopDauVao((await tinhBulk(undefined, lsxId)).dau_vao)
  },

  async choGiaoLenh(_user: User, lsxId: string): Promise<ChoGiaoRow[]> {
    return (await tinhBulk(undefined, lsxId)).cho_giao
  },

  async source(user: User, lsxId: string, stage: string): Promise<TransferSourceRow[]> {
    return (await loadSource(user, lsxId, stage)).rows
  },

  /**
   * Nguồn của MỌI công đoạn một lượt (12/12/2026, chủ dự án: "mỗi khi chọn tổ sẽ
   * load lại"). Dữ liệu vốn tải theo cả lệnh, chỉ `tinhNguon` cắt theo công đoạn —
   * nên tính hết một lần, Lập phiếu đổi tổ / công đoạn là lấy ra, không gọi lại.
   * Công đoạn không có dòng nào thì bỏ khỏi kết quả.
   */
  async sourceAll(
    user: User,
    lsxId: string,
  ): Promise<Record<string, TransferSourceRow[]>> {
    const [{ ctx }, stagesCat] = await Promise.all([
      loadSource(user, lsxId, null),
      productionRepo.listStages(),
    ])
    const out: Record<string, TransferSourceRow[]> = {}
    for (const s of stagesCat) {
      const rows = tinhNguon(ctx, s.code)
      if (rows.length) out[s.code] = rows
    }
    return out
  },

  /** Tổ giao lập phiếu → da_giao. Giao vượt tồn: cảnh báo, không chặn. */
  /**
   * XEM TRƯỚC PHIẾU IN từ bản đang lập (03/12/2026) — KHÔNG ghi gì. Dựng đúng
   * hình `PgtDetail` như `detail()` để tờ in là MỘT bản vẽ (`GiaoToSheet`):
   * tên / cụm / quy cách / đợt lấy từ CÙNG nguồn lập phiếu (`loadSource`), số
   * phiếu "(cấp khi gửi)", người lập = người đang lập.
   */
  async xemTruoc(user: User, input: TransferDocCreateInput): Promise<PgtDetail> {
    await assertAction(user, 'production.transfers.record')
    const lsx = await loadLsx(input.production_order_id)
    const [{ rows: src }, depts, stagesCat] = await Promise.all([
      loadSource(user, lsx.id, input.from_stage),
      departmentsRepo.list(),
      productionRepo.listStages(),
    ])
    const stageLabel = (c: string) => stagesCat.find((s) => s.code === c)?.label ?? c
    const team = (id: string) => depts.find((d) => d.id === id)?.name ?? '—'
    const byId = new Map(src.map((r) => [r.component_id, r]))
    const lines: PgtDetailLine[] = input.lines.map((l) => {
      const r = byId.get(l.component_id)
      if (!r) {
        throw BadRequest(
          `Có dòng không đi qua công đoạn ${stageLabel(input.from_stage)} — tải lại màn lập phiếu`,
        )
      }
      return {
        id: r.component_id,
        component_id: r.component_id,
        product_code: r.product_code,
        dot: r.dot,
        cluster: r.cluster,
        name: r.name,
        spec: r.spec,
        unit: r.unit ?? (r.kind === 'assembly' ? 'cụm' : 'cái'),
        qty: l.qty,
        received_qty: null,
        defect_qty: 0,
        defect_reason: null,
        diff_reason: null,
        note: l.note?.trim() || null,
        sua_vet: null,
      }
    })
    return {
      id: '',
      doc_no: '(cấp khi gửi)',
      status: 'da_giao',
      lsx: {
        id: lsx.id,
        code: lsx.code,
        customer_name: lsx.customer_name ?? '',
        ship_date: lsx.ship_date ?? null,
      },
      from: {
        team_id: input.from_team_id,
        team: team(input.from_team_id),
        stage: input.from_stage,
        stage_label: stageLabel(input.from_stage),
      },
      to: {
        team_id: input.to_team_id,
        team: team(input.to_team_id),
        stage: input.to_stage,
        stage_label: stageLabel(input.to_stage),
      },
      entry_date: input.entry_date,
      note: input.note?.trim() || null,
      cancel_reason: null,
      giver_name: input.giver_name?.trim() || null,
      receiver_name: input.receiver_name?.trim() || null,
      created_by_name: user.name?.trim() || user.email,
      created_at: new Date().toISOString(),
      received_by_name: null,
      received_at: null,
      kind: 'giao',
      chenh: [],
      ke_tiep: null,
      noi: null,
      tra_loi: null,
      nhan_ho: false,
      reverses: null,
      reversed_by: [],
      lines,
      can: { nhan: false, huy: false, dao: false, sua: false },
      se_nhan_ho: false,
      to_head: null,
    }
  },

  async create(
    user: User,
    input: TransferDocCreateInput,
  ): Promise<{ doc_no: string; id: string; warnings: string[] }> {
    await assertAction(user, 'production.transfers.record')
    const lsx = await loadLsx(input.production_order_id)
    const [depts, stagesCat] = await Promise.all([
      departmentsRepo.list(),
      productionRepo.listStages(),
    ])
    const stageLabel = (c: string) => stagesCat.find((s) => s.code === c)?.label ?? c
    if (!stagesCat.some((s) => s.code === input.from_stage)) {
      throw BadRequest('Công đoạn giao không có trong danh mục')
    }
    if (!stagesCat.some((s) => s.code === input.to_stage)) {
      throw BadRequest('Công đoạn nhận không có trong danh mục')
    }
    const teamOk = (id: string) =>
      depts.some((d) => d.id === id && d.workspace_id === 'production')
    if (!teamOk(input.from_team_id) || !teamOk(input.to_team_id)) {
      throw BadRequest('Tổ giao / tổ nhận phải là tổ xưởng')
    }
    // Nhận ngay = nhận hộ lúc lập: cùng luật với `act` nhận — người ngoài tổ
    // nhận phải ghi tên người nhận hàng thật.
    const nhanNgay = input.nhan_ngay === true
    if (
      nhanNgay &&
      !input.receiver_name?.trim() &&
      !(isMgmt(user) || user.department_id === input.to_team_id)
    ) {
      throw BadRequest('Nhận luôn hộ tổ nhận — ghi tên người nhận hàng thật')
    }
    // Nguồn đọc TRƯỚC khi vật chất hoá: hàng cụm mặc nhiên còn mang "xong" suy
    // từ sổ chi tiết; sau khi thành dòng thật nó chưa có sổ riêng (= 0) và
    // cảnh báo vượt tồn sẽ kêu oan.
    const { rows: src, ctx } = await loadSource(user, lsx.id, input.from_stage)
    const byId = new Map(ctx.components.map((c) => [c.id, c]))
    const onHand = new Map(src.map((r) => [r.component_id, r]))
    const warnings: string[] = []
    for (const l of input.lines) {
      const r = onHand.get(l.component_id)
      if (!r) {
        const known = byId.get(l.component_id)
        if (
          !known &&
          !isDefaultAssemblyId(l.component_id) &&
          !isFinishRowId(l.component_id)
        ) {
          throw BadRequest('Có dòng không thuộc lệnh này')
        }
        throw BadRequest(
          `"${known?.name ?? (isFinishRowId(l.component_id) ? FINISH_ROW_NAME : DEFAULT_ASSEMBLY_NAME)}" không đi qua công đoạn ${stageLabel(input.from_stage)} — không giao từ đó được`,
        )
      }
      if (l.qty - r.on_hand > 0.001) {
        warnings.push(
          `${r.name}: giao ${l.qty} nhưng tồn tại ${stageLabel(input.from_stage)} chỉ ${r.on_hand} (xong ${r.done} − đã giao ${r.shipped})`,
        )
      }
    }
    // Ngoài lộ trình (Q3 02/12/2026): cho giao, chỉ cảnh báo — trả hàng về tổ
    // trước, đưa thẳng sang tổ sau khi bỏ một công đoạn là việc có thật ở xưởng.
    const lacTuyen = input.lines.filter((l) => {
      const nx = onHand.get(l.component_id)?.next_stage
      return nx != null && nx !== input.to_stage
    })
    if (lacTuyen.length > 0) {
      warnings.push(
        `${lacTuyen.length} dòng không đi tiếp sang ${stageLabel(input.to_stage)} ngay sau ${stageLabel(input.from_stage)} (ngoài lộ trình)`,
      )
    }
    // Cụm mặc nhiên → dòng thật (cùng hàm với Ghi sản lượng), rồi trỏ phiếu
    // vào id thật. Hai dòng cùng dòng SP trong một phiếu thì schema đã chặn.
    const idRemap = new Map<string, string>()
    for (const vid of input.lines
      .map((l) => l.component_id)
      .filter(isDefaultAssemblyId)) {
      const lineId = defaultAssemblyLineId(vid)!
      const line = ctx.lines.find((l) => l.id === lineId)
      if (!line) throw BadRequest('Có dòng gắn cụm mặc nhiên không thuộc lệnh này')
      const { real, created } = await materializeDefaultAssembly({
        lsxId: lsx.id,
        line,
        lineComps: ctx.components.filter((c) => c.production_order_line_id === lineId),
        plannedRoute: ctx.planned.get(lineId),
        counting: ctx.counting,
      })
      if (created) ctx.components.push(real)
      idRemap.set(vid, real.id)
    }
    // Bộ thành phẩm chưa ghi sổ → dòng thật (cùng hàm với Ghi sản lượng, 03/12/2026).
    for (const vid of input.lines.map((l) => l.component_id).filter(isFinishRowId)) {
      const lineId = finishRowLineId(vid)!
      const line = ctx.lines.find((l) => l.id === lineId)
      if (!line) throw BadRequest('Có dòng gắn bộ thành phẩm không thuộc lệnh này')
      const { real, created } = await materializeFinishRow({
        lsxId: lsx.id,
        line,
        lineComps: ctx.components.filter((c) => c.production_order_line_id === lineId),
        counting: ctx.counting,
      })
      if (created) ctx.components.push(real)
      idRemap.set(vid, real.id)
    }
    // B3/B4: phiếu bù cho dòng chênh Thiếu / phiếu giao lại hàng đã sửa.
    if (input.diff_id) {
      const ch = await transferDocsRepo.findDiff(input.diff_id)
      if (!ch || ch.production_order_id !== lsx.id)
        throw BadRequest('Dòng chênh không thuộc lệnh này')
      if (ch.status !== 'mo' || ch.kind !== 'thieu')
        throw BadRequest('Chỉ giao bù cho dòng chênh Thiếu còn mở')
      if (ch.ref_doc_id)
        throw BadRequest('Dòng chênh này đã có phiếu bù — nhận hoặc huỷ phiếu đó')
    }
    if (input.repair_doc_id) {
      const ptl = await transferDocsRepo.findById(input.repair_doc_id)
      if (!ptl || ptl.kind !== 'tra_loi' || ptl.production_order_id !== lsx.id)
        throw BadRequest('Phiếu trả lỗi không thuộc lệnh này')
    }
    const doc = await transferDocsRepo.insert({
      doc_no: await transferDocsRepo.nextDocNo(),
      production_order_id: lsx.id,
      ...(input.diff_id ? { diff_id: input.diff_id } : {}),
      ...(input.repair_doc_id ? { repair_doc_id: input.repair_doc_id } : {}),
      from_stage: input.from_stage,
      from_team_id: input.from_team_id,
      to_stage: input.to_stage,
      to_team_id: input.to_team_id,
      entry_date: input.entry_date,
      note: input.note?.trim() || null,
      reverses_doc_id: null,
      created_by: user.id,
      // Chỉ gửi khi có chữ: phiếu không ghi tên vẫn lập được khi 0310 chưa áp.
      ...(input.giver_name?.trim() ? { giver_name: input.giver_name.trim() } : {}),
      ...(input.receiver_name?.trim()
        ? { receiver_name: input.receiver_name.trim() }
        : {}),
      ...(nhanNgay
        ? {
            status: 'da_nhan',
            received_by: user.id,
            received_at: new Date().toISOString(),
          }
        : {}),
    })
    // Dòng = 'issue' VÀO tổ nhận cho công đoạn nhận (đúng nghĩa 0090).
    await transferDocsRepo.insertLines(
      input.lines.map((l) => ({
        production_order_id: lsx.id,
        component_id: idRemap.get(l.component_id) ?? l.component_id,
        stage: input.to_stage,
        team_department_id: input.to_team_id,
        direction: 'issue' as const,
        entry_date: input.entry_date,
        qty: l.qty,
        reason: null,
        note: l.note?.trim() || null,
        created_by: user.id,
        doc_id: doc.id,
        received_qty: nhanNgay ? l.qty : null,
        diff_reason: null,
      })),
    )
    if (input.diff_id) {
      if (nhanNgay) await dongChenhBu(input.diff_id, doc.id, user.id)
      else await transferDocsRepo.patchDiff(input.diff_id, 'mo', { ref_doc_id: doc.id })
    }
    return { doc_no: doc.doc_no, id: doc.id, warnings }
  },

  /**
   * Chi tiết MỘT phiếu theo số (hoặc id) — trang `/thongke/giao-nhan/[so]` và
   * phiếu in đọc cùng hàm này, nên giấy và màn ra cùng một số. Quyền nút (`can`)
   * cùng luật với `act`.
   */
  async detail(user: User, soOrId: string): Promise<PgtDetail | null> {
    const doc = /^[0-9a-f-]{36}$/i.test(soOrId)
      ? await transferDocsRepo.findById(soOrId)
      : await transferDocsRepo.findByDocNo(soOrId)
    if (!doc) return null
    const [lsx, lines, components, lsxLines, siblings, depts, stagesCat] =
      await Promise.all([
        productionRepo.findById(doc.production_order_id),
        transferDocsRepo.listLines(doc.id),
        componentsRepo.listByLsx(doc.production_order_id),
        lsxLinesRepo.listLines(doc.production_order_id),
        transferDocsRepo.listByLsxBulk([doc.production_order_id]),
        departmentsRepo.list(),
        productionRepo.listStages(),
      ])
    const names = await usersRepo.displayNamesByIds(
      [
        doc.created_by,
        doc.received_by,
        ...depts.filter((d) => d.id === doc.to_team_id).map((d) => d.head_user_id),
      ].filter((x): x is string => !!x),
    )
    const comp = new Map(components.map((c) => [c.id, c]))
    const lineById = new Map(lsxLines.map((l) => [l.id, l]))
    const dept = (id: string | null) => depts.find((d) => d.id === id) ?? null
    const stageLabel = (c: string) => stagesCat.find((s) => s.code === c)?.label ?? c
    const inTeam = (teamId: string | null) =>
      isMgmt(user) || (teamId != null && user.department_id === teamId)
    const byId = new Map(siblings.map((d) => [d.id, d]))
    const toHeadId = dept(doc.to_team_id)?.head_user_id
    const toHead = toHeadId ? (names.get(toHeadId) ?? null) : null
    const [chenh, cho, goc] = await Promise.all([
      transferDocsRepo.listDiffs({ docId: doc.id }),
      doc.to_team_id
        ? transferDocsRepo.listChoNhanCuaTo(doc.to_team_id)
        : Promise.resolve([] as TransferDoc[]),
      doc.diff_id ? transferDocsRepo.findDiff(doc.diff_id) : Promise.resolve(null),
    ])
    const keTiep =
      cho
        .filter((d) => d.id !== doc.id && d.kind !== 'tra_loi')
        .sort((a, b) =>
          a.entry_date === b.entry_date
            ? a.doc_no.localeCompare(b.doc_no)
            : a.entry_date.localeCompare(b.entry_date),
        )[0]?.doc_no ?? null
    return {
      id: doc.id,
      doc_no: doc.doc_no,
      status: doc.status,
      lsx: {
        id: doc.production_order_id,
        code: lsx?.code ?? '',
        customer_name: lsx?.customer_name ?? '',
        ship_date: lsx?.ship_date ?? null,
      },
      from: {
        team_id: doc.from_team_id,
        team: dept(doc.from_team_id)?.name ?? '—',
        stage: doc.from_stage,
        stage_label: stageLabel(doc.from_stage),
      },
      to: {
        team_id: doc.to_team_id,
        team: dept(doc.to_team_id)?.name ?? '—',
        stage: doc.to_stage,
        stage_label: stageLabel(doc.to_stage),
      },
      entry_date: doc.entry_date,
      note: doc.note,
      cancel_reason: doc.cancel_reason,
      giver_name: doc.giver_name,
      receiver_name: doc.receiver_name,
      created_by_name: doc.created_by ? (names.get(doc.created_by) ?? null) : null,
      created_at: doc.created_at,
      received_by_name: doc.received_by ? (names.get(doc.received_by) ?? null) : null,
      received_at: doc.received_at,
      nhan_ho: await (async () => {
        if (!doc.received_by || doc.reverses_doc_id) return false
        if (doc.received_by === user.id) return !inTeam(doc.to_team_id)
        const u = await usersRepo.findById(doc.received_by)
        return (
          !!u &&
          u.role !== 'admin' &&
          u.role !== 'manager' &&
          u.department_id !== doc.to_team_id
        )
      })(),
      reverses: doc.reverses_doc_id
        ? {
            id: doc.reverses_doc_id,
            doc_no: byId.get(doc.reverses_doc_id)?.doc_no ?? '',
          }
        : null,
      reversed_by: siblings
        .filter((d) => d.reverses_doc_id === doc.id)
        .map((d) => ({ id: d.id, doc_no: d.doc_no })),
      lines: lines.map((t) => {
        const c = comp.get(t.component_id)
        const l = c ? lineById.get(c.production_order_line_id) : undefined
        return {
          id: t.id,
          component_id: t.component_id,
          product_code: l?.product_code ?? '',
          dot: l ? dotOf(l) : null,
          cluster: c?.cluster ?? null,
          name: c?.name ?? '(dòng đã xoá)',
          spec: c ? quyCachChiTiet(c) : null,
          unit:
            c?.unit ?? (c?.kind === 'assembly' ? (l ? lineUnit(l.unit) : 'cụm') : 'cái'),
          qty: t.qty,
          received_qty: t.received_qty,
          defect_qty: t.defect_qty ?? 0,
          defect_reason: t.defect_reason ?? null,
          diff_reason: t.diff_reason,
          note: t.note,
          sua_vet: t.direction === 'issue' ? t.reason : null,
        }
      }),
      can: {
        nhan: doc.status === 'da_giao',
        huy:
          doc.status === 'da_giao' &&
          (inTeam(doc.from_team_id) || doc.created_by === user.id),
        sua:
          doc.status === 'da_giao' &&
          !doc.reverses_doc_id &&
          (await canAction(user, 'production.transfers.record')),
        dao:
          doc.status === 'da_nhan' &&
          !doc.reverses_doc_id &&
          doc.kind !== 'tra_loi' &&
          (inTeam(doc.to_team_id) || inTeam(doc.from_team_id)),
      },
      se_nhan_ho: !inTeam(doc.to_team_id),
      to_head: toHead && !/^thống kê/i.test(toHead.trim()) ? toHead : null,
      kind: doc.kind ?? 'giao',
      chenh: chenh.map((x) => ({
        id: x.id,
        transfer_id: x.transfer_id,
        kind: x.kind,
        qty: x.qty,
        status: x.status,
        cach: x.cach,
        reason: x.reason,
        ref_doc_no: x.ref_doc_id ? (byId.get(x.ref_doc_id)?.doc_no ?? null) : null,
      })),
      ke_tiep: keTiep,
      noi:
        doc.kind === 'tra_loi'
          ? null
          : doc.diff_id
            ? { loai: 'bu', doc_no: goc ? (byId.get(goc.doc_id)?.doc_no ?? null) : null }
            : doc.repair_doc_id
              ? { loai: 'giao_lai', doc_no: byId.get(doc.repair_doc_id)?.doc_no ?? null }
              : null,
      tra_loi:
        doc.kind === 'tra_loi'
          ? {
              tu_phieu: goc ? (byId.get(goc.doc_id)?.doc_no ?? null) : null,
              giao_lai: await Promise.all(
                siblings
                  .filter((d) => d.repair_doc_id === doc.id && d.status !== 'da_huy')
                  .map(async (d) => ({
                    doc_no: d.doc_no,
                    status: d.status,
                    qty: (await transferDocsRepo.listLines(d.id)).reduce(
                      (a, t) => a + t.qty,
                      0,
                    ),
                  })),
              ),
            }
          : null,
    }
  },

  /**
   * NHẬN ĐỦ NHIỀU PHIẾU (B2, Q3 bản vẽ KjjNMh9p…, 03/12/2026): chỉ nhận ĐỦ —
   * nhận lệch thì mở từng phiếu. Mỗi phiếu đi qua đúng `act(nhan)` (cùng quyền,
   * cùng kiểm trạng thái); phiếu lỗi không chặn phiếu khác. `receiverName` chỉ
   * dùng cho phiếu CHƯA ghi người nhận — không đè tên đã ghi lúc lập.
   */
  async nhanDuNhieu(
    user: User,
    ids: string[],
    receiverName: string | null,
  ): Promise<{ ok: string[]; loi: { doc_no: string; msg: string }[] }> {
    await assertAction(user, 'production.transfers.record')
    const ok: string[] = []
    const loi: { doc_no: string; msg: string }[] = []
    for (const id of ids) {
      const doc = await transferDocsRepo.findById(id)
      if (!doc) {
        loi.push({ doc_no: id.slice(0, 8), msg: 'Phiếu không tồn tại' })
        continue
      }
      try {
        await this.act(user, id, {
          action: 'nhan',
          receiver_name: doc.receiver_name?.trim() ? null : receiverName,
        })
        ok.push(doc.doc_no)
      } catch (e) {
        loi.push({ doc_no: doc.doc_no, msg: e instanceof Error ? e.message : String(e) })
      }
    }
    return { ok, loi }
  },

  /**
   * IN PHIẾU CẢ NGÀY (B2, Q5 03/12/2026): mọi phiếu lập trong `ngay` (trừ đã
   * huỷ), lọc tổ giao HOẶC tổ nhận nếu có. Mỗi phiếu qua `detail` — giấy cùng
   * số với trang phiếu. Xếp theo số phiếu.
   */
  async phieuTrongNgay(
    user: User,
    ngay: string,
    teamId: string | null,
  ): Promise<PgtDetail[]> {
    const docs = (await transferDocsRepo.listForRange({ tu: ngay, den: ngay }))
      .filter(
        (d) =>
          d.entry_date === ngay &&
          d.status !== 'da_huy' &&
          (!teamId || d.from_team_id === teamId || d.to_team_id === teamId),
      )
      .sort((a, b) => a.doc_no.localeCompare(b.doc_no))
    const out = await Promise.all(docs.map((d) => this.detail(user, d.id)))
    return out.filter((x): x is PgtDetail => x != null)
  },

  /**
   * IN MỌI PHIẾU CỦA MỘT LỆNH (trang giao nhận của lệnh, 04/12/2026): trừ đã
   * huỷ, xếp theo số phiếu — mỗi phiếu qua `detail` như in từng phiếu.
   */
  async phieuCuaLenh(user: User, lsxId: string): Promise<PgtDetail[]> {
    const docs = (
      await transferDocsRepo.listForRange({ tu: '2000-01-01', den: '9999-12-31', lsxId })
    )
      .filter((d) => d.status !== 'da_huy')
      .sort((a, b) => a.doc_no.localeCompare(b.doc_no))
    const out = await Promise.all(docs.map((d) => this.detail(user, d.id)))
    return out.filter((x): x is PgtDetail => x != null)
  },

  /** Nhận · huỷ · đảo — một cửa, kiểm trạng thái + quyền theo tổ. */
  async act(
    user: User,
    docId: string,
    input: TransferDocActionInput,
  ): Promise<{ doc_no: string }> {
    await assertAction(user, 'production.transfers.record')
    const doc = await transferDocsRepo.findById(docId)
    if (!doc) throw NotFound('Phiếu giao không tồn tại')
    const lines = await transferDocsRepo.listLines(doc.id)
    const inTeam = (teamId: string | null) =>
      isMgmt(user) || (teamId != null && user.department_id === teamId)

    if (input.action === 'nhan') {
      if (doc.status !== 'da_giao') throw BadRequest('Phiếu không ở trạng thái chờ nhận')
      // NHẬN HỘ (Q2 02/12/2026): người có quyền ghi giao nhận (Thống kê) xác
      // nhận thay tổ nhận — tổ trưởng không có tài khoản. Bắt ghi tên người nhận
      // thật để giấy và máy cùng nói ai cầm hàng.
      const nguoiNhan = input.receiver_name?.trim() || doc.receiver_name?.trim() || null
      if (!inTeam(doc.to_team_id) && !nguoiNhan) {
        throw BadRequest('Nhận hộ tổ nhận — ghi tên người nhận hàng thật')
      }
      if (doc.kind === 'tra_loi') throw BadRequest('Phiếu trả lỗi nhận ngay lúc lập')
      // NHẬN TÁCH Đạt / Lỗi / Thiếu / Thừa (B2, bản vẽ YGuhv8bp… 12/12/2026): luật
      // chặn + dòng chênh dùng CHUNG lib/pgt-nhan với trang phiếu.
      const byId = new Map((input.lines ?? []).map((l) => [l.transfer_id, l]))
      const comps = new Map(
        (await componentsRepo.listByLsx(doc.production_order_id)).map((c) => [c.id, c]),
      )
      const ds: DongNhan[] = lines.map((t) => {
        const got = byId.get(t.id)
        return {
          id: t.id,
          name: comps.get(t.component_id)?.name ?? 'Dòng',
          qty: t.qty,
          dat: got ? got.received_qty : t.qty,
          loi: got?.defect_qty ?? 0,
          ly_do_loi: got?.defect_reason?.trim() || null,
          ghi_chu: got?.diff_reason?.trim() || null,
        }
      })
      const vuong = vuongNhan(ds)
      if (vuong.length) throw BadRequest(vuong[0].msg)
      const ghi = ds.map((d) => ({
        id: d.id,
        received_qty: d.dat,
        diff_reason: d.dat !== d.qty || d.loi > 0 ? d.ghi_chu : null,
      }))
      await transferDocsRepo.setReceivedMany(ghi)
      await transferDocsRepo.setDefectMany(
        ds
          .filter((d) => d.loi > 0)
          .map((d) => ({ id: d.id, defect_qty: d.loi, defect_reason: d.ly_do_loi })),
      )
      if (doc.diff_id) await dongChenhBu(doc.diff_id, doc.id, user.id)
      await transferDocsRepo.insertDiffs(
        sinhChenh(ds).map((x) => ({
          ...x,
          doc_id: doc.id,
          production_order_id: doc.production_order_id,
        })),
      )
      await transferDocsRepo.patch(doc.id, {
        status: 'da_nhan',
        received_by: user.id,
        received_at: new Date().toISOString(),
        ...(input.receiver_name?.trim()
          ? { receiver_name: input.receiver_name.trim() }
          : {}),
      })
      return { doc_no: doc.doc_no }
    }

    if (doc.kind === 'tra_loi')
      throw BadRequest(
        'Phiếu trả lỗi không sửa / huỷ / đảo — mở lại dòng chênh ở Xử lý chênh',
      )

    if (input.action === 'sua') {
      if (doc.status !== 'da_giao')
        throw BadRequest(
          'Phiếu đã nhận / đã huỷ — không sửa số giao được (đã nhận thì đảo)',
        )
      if (doc.reverses_doc_id) throw BadRequest('Phiếu đảo không sửa số')
      // Quyền: `production.transfers.record` đã kiểm ở đầu hàm — Thống kê nào cũng sửa được.
      const ke = suaSoGiao(lines, input.lines, input.reason, vnTodayIso())
      await transferDocsRepo.setQtyMany(ke.doi)
      await transferDocsRepo.deleteLines(ke.bo)
      const ai = user.name?.trim() || user.email
      await transferDocsRepo.patch(doc.id, {
        note: [doc.note, `${ke.tomTat} · ${ai}`].filter(Boolean).join(' | ').slice(-500),
      })
      return { doc_no: doc.doc_no }
    }

    if (input.action === 'huy') {
      if (doc.status !== 'da_giao')
        throw BadRequest('Chỉ huỷ được phiếu chưa nhận — đã nhận thì đảo')
      if (!inTeam(doc.from_team_id) && doc.created_by !== user.id) {
        throw Forbidden('Chỉ tổ giao / người lập (hoặc Ban quản lý) huỷ được')
      }
      await transferDocsRepo.patch(doc.id, {
        status: 'da_huy',
        cancel_reason: input.reason,
      })
      // Huỷ phiếu bù → dòng chênh Thiếu trở lại "chưa ai lo".
      if (doc.diff_id)
        await transferDocsRepo.patchDiff(doc.diff_id, 'mo', { ref_doc_id: null })
      return { doc_no: doc.doc_no }
    }

    // ── đảo ──
    if (doc.status !== 'da_nhan')
      throw BadRequest('Chỉ đảo được phiếu đã nhận — chưa nhận thì huỷ')
    if (doc.reverses_doc_id)
      throw BadRequest('Phiếu đảo không đảo tiếp — lập phiếu giao mới')
    if (!inTeam(doc.to_team_id) && !inTeam(doc.from_team_id)) {
      throw Forbidden('Chỉ hai tổ trên phiếu (hoặc Ban quản lý) đảo được')
    }
    // Chênh đã xử lý BẰNG PHIẾU (trả sửa / giao bù) thì đảo gốc là đếm đôi —
    // mở lại dòng chênh (huỷ phiếu nối) trước (B3, 12/12/2026).
    const chenh = await transferDocsRepo.listDiffs({ docId: doc.id })
    if (chenh.some((x) => x.status === 'xong' && x.ref_doc_id)) {
      throw BadRequest(
        'Phiếu có dòng chênh đã xử lý bằng phiếu trả / phiếu bù — mở lại dòng chênh đó trước',
      )
    }
    // Số ĐI của một dòng = max(giao, đạt + lỗi) (lib/wip-numbers) — đảo trọn
    // phải trừ đúng chừng ấy; phần nhận trừ bằng ĐẠT.
    const di = (t: Transfer) =>
      Math.max(t.qty, (t.received_qty ?? t.qty) + (t.defect_qty ?? 0))
    const want = new Map((input.lines ?? []).map((l) => [l.transfer_id, l.qty]))
    const rev = lines
      .map((t) => ({
        t,
        qty: want.has(t.id) ? want.get(t.id)! : di(t),
      }))
      .filter((x) => x.qty > 0)
    if (!rev.length) throw BadRequest('Không có dòng nào để đảo')
    for (const x of rev) {
      const max = di(x.t)
      if (x.qty - max > 0.001) {
        throw BadRequest(`Đảo ${x.qty} vượt số đã giao ${max} của dòng`)
      }
    }
    const now = new Date().toISOString()
    const ndoc = await transferDocsRepo.insert({
      doc_no: await transferDocsRepo.nextDocNo(),
      production_order_id: doc.production_order_id,
      from_stage: doc.to_stage,
      from_team_id: doc.to_team_id,
      to_stage: doc.from_stage,
      to_team_id: doc.from_team_id,
      entry_date: vnTodayIso(),
      note: `Đảo ${doc.doc_no}: ${input.reason}`,
      reverses_doc_id: doc.id,
      created_by: user.id,
      status: 'da_nhan',
      received_by: user.id,
      received_at: now,
    })
    // Dòng đảo = 'return' trên cùng (công đoạn, tổ) của phiếu gốc → cảnh báo
    // WIP cũ (issued − returned) vẫn đúng.
    await transferDocsRepo.insertLines(
      rev.map((x) => ({
        production_order_id: doc.production_order_id,
        component_id: x.t.component_id,
        stage: doc.to_stage,
        team_department_id: doc.to_team_id ?? x.t.team_department_id,
        direction: 'return' as const,
        entry_date: vnTodayIso(),
        qty: x.qty,
        reason: input.reason,
        note: null,
        created_by: user.id,
        doc_id: ndoc.id,
        received_qty: Math.min(x.qty, x.t.received_qty ?? x.t.qty),
        diff_reason: null,
      })),
    )
    await transferDocsRepo.closeDiffsOfDoc(doc.id, user.id, `Đảo bằng ${ndoc.doc_no}`)
    return { doc_no: ndoc.doc_no }
  },
}
