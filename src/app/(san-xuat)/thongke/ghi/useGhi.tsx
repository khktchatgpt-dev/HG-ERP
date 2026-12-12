'use client'

import { useEffect, useMemo, useState, useSyncExternalStore, useTransition } from 'react'
import { baoTruTheoDong, type DauVaoNhom } from '@/lib/dau-vao-ghep'
import { useRouterBao } from '@/lib/tai-trang'
import { api, apiErrorText } from '@/lib/api'
import type { LenhOption, LenhTinhTrang } from '@/lib/ma-chua-ghi'
import { isSingleCell, parsePasteGrid, pasteFootprint } from '@/lib/entry-paste'
import { chuanHoaO } from '@/lib/so-o-luoi'
import { phieuHref, phieuNgayHref } from '@/lib/phieu-da-ghi'
import { timPhieuCong, type PhieuSan } from '@/lib/phieu-cong'
import { khaiHref } from './ma-chua-ghi'
import {
  crewProblem,
  laborHours,
  linesKg,
  parseCrew,
  productivity,
  type CrewInput,
} from '@/lib/gio-cong'
import { dongBo, maMacDinh, TAT_CA_MA, xepTheoCum, type DongBo } from '@/lib/ghi-nhom'
import { khoaCum } from '@/lib/khoa-cum'
import { chiaDot } from '@/lib/ghi-gom-dot'
import {
  buildEditCols,
  cellId,
  dmy,
  draftKg,
  draftKey,
  FIELD_PREFIX,
  hasAnyValue,
  isTyped,
  num,
  readDraftRaw,
  readMore,
  readSp,
  rowProblems,
  subscribeDraft,
  subscribeMore,
  subscribeSp,
  writeDraftRaw,
  writeMore,
  writeSp,
  type Drafts,
  type LineDraft,
  type SavedDraft,
  type Sheet,
} from './ghi.shared'

export type GhiProps = {
  /**
   * Đầu vào chờ làm của lệnh đang mở ở công đoạn đang ghi (bản vẽ FWUQk21p…
   * khung 4) — dòng báo trước "ghi N cụm sẽ trừ…". Không có thì không báo.
   */
  dauVao?: DauVaoNhom[]
  sheet: Sheet
  userTeamId: string | null
  /**
   * MỌI lệnh đang chạy — đổi lệnh ngay trên đầu phiếu. Hai nhóm (bản vẽ 15/11
   * MRFoxWgh… Q1): ghi được · chưa ghi được (chưa có bảng chi tiết).
   */
  lsxOptions: LenhOption[]
  /** Tình trạng định mức của lệnh đang mở — dải "n mã chưa ghi được" (Q3). */
  chuaGhi?: LenhTinhTrang | null
  /** `?lsx=` trỏ tới lệnh không còn chạy (Q5) — màn nói thẳng thay vì lặng lẽ đổi. */
  lenhKhongChay?: { code: string | null; status: string | null } | null
  /** Người nhập sửa được bảng chi tiết → dải "mã chưa ghi được" có lối Tự khai (15/11). */
  canKhai?: boolean
  /** Bảng chi tiết của lệnh đang mở đã khoá chưa (lệnh có sổ) + số phiếu — nút đầu màn. */
  bangChiTiet?: { khoa: boolean; nPhieu: number }
  /**
   * `?date=` / `?team=` trên đường dẫn (bản vẽ 14/11/2026, Q5): Sổ ngày "Ghi sổ ›"
   * và Sổ đã ghi "Ghi thêm" mở ĐÚNG ngày + tổ. Trước đó trang bỏ qua hai tham
   * số này → bấm "Ghi sổ" cho ngày 10/11 mở ra ngày hôm nay.
   */
  initialDate?: string | null
  initialTeamId?: string | null
  /** `?ca=` — "Ghi thêm dòng" ở trang phiếu mở đúng ca của phiếu (08/12/2026). */
  initialShift?: number | null
  /**
   * Phiếu NHẬN ĐƯỢC ghi thêm của công đoạn đang mở, từ ngày `phieuSanTu` tới hôm nay
   * (08/12/2026, Bước 5) — màn nói trước "lượt này cộng vào PBS-…". Không có (đọc
   * hỏng) hoặc ngày ghi nằm trước `phieuSanTu` thì màn không nói gì: máy chủ vẫn tự
   * tìm phiếu lúc ghi và dải xanh sau khi ghi nói kết quả.
   */
  phieuSan?: PhieuSan[]
  phieuSanTu?: string
  /** Đã ghi theo `tổ|ngày` (14 ngày gần nhất) — dòng "đã ghi n dòng" (Q6). */
  daGhi?: Record<string, { lines: number; docs: number; drafts: number }>
}

/**
 * Toàn bộ state + xử lý của màn Ghi sản lượng (B3, không kit).
 *
 * ĐÁNH ĐỔI CÓ CHỦ ĐÍCH: ô chốt giá trị lúc RỜI Ô (blur) chứ không mỗi phím —
 * lưới có thể vài trăm dòng × 12 cột, nâng state mỗi phím là vẽ lại cả bảng.
 */
export function useGhi(p: GhiProps) {
  const { sheet } = p
  const router = useRouterBao()
  const [date, setDate] = useState(p.initialDate ?? sheet.today)
  // Tổ mặc định: tổ trên đường dẫn → tổ của người nhập NẾU tổ đó làm công đoạn
  // đang mở (Sơn Nhôm / Sơn Sắt cùng công đoạn — đừng lấy tổ đầu danh sách) →
  // tổ phụ trách công đoạn → tổ của người nhập → trống.
  const [teamId, setTeamId] = useState(() => {
    const has = (id: string | null | undefined) =>
      !!id && sheet.teams.some((t) => t.id === id)
    if (has(p.initialTeamId)) return p.initialTeamId as string
    const mine = sheet.teams.find((t) => t.id === p.userTeamId)
    if (mine && mine.stage_code === sheet.stage) return mine.id
    const byStage = sheet.teams.find((t) => t.stage_code === sheet.stage)
    if (byStage) return byStage.id
    if (has(p.userTeamId)) return p.userTeamId as string
    return ''
  })
  const [docNote, setDocNote] = useState('')
  // GIỜ CÔNG đầu phiếu (0296): một lần cho cả phiếu, không phải mỗi dòng.
  const [crew, setCrewState] = useState<CrewInput>(() =>
    p.initialShift ? { ...CREW_EMPTY, shift: String(p.initialShift) } : CREW_EMPTY,
  )
  const [drafts, setDrafts] = useState<Drafts>({})
  const [warnings, setWarnings] = useState<string[]>([])
  const [loi, setLoi] = useState<string | null>(null)
  const [thongBao, setThongBao] = useState<string | null>(null)
  /** Lối sang Sổ đã ghi sau một lượt ghi (Q7 bản vẽ 13/11/2026). */
  const [vuaGhi, setVuaGhi] = useState<string | null>(null)
  /**
   * Phiếu CHÍNH THỨC vừa ghi có Lỗi / Sửa lại → lối tắt Lập biên bản (bản vẽ
   * 3vDLL5jp… artboard 4, học SAP tạo QM notification từ phiếu xác nhận).
   */
  const [vuaGhiLoi, setVuaGhiLoi] = useState<
    { doc_no: string; defect: number; rework: number }[]
  >([])
  const [busy, setBusy] = useState(false)
  // Lượt tải lại sau Lưu / Ghi sổ mất 5–8 s (thử lệnh TEST 14/11): trong lúc đó
  // màn còn số cũ cạnh câu "Đã lưu" — giữ cờ chờ tới khi số mới về, khoá nút.
  const [taiLai, startTaiLai] = useTransition()
  /** Đã bấm Ghi sổ ít nhất một lần — câu đỏ chỉ hiện từ lúc đó (Q5). */
  const [daBam, setDaBam] = useState(false)
  const [chiGoiY, setChiGoiY] = useState(false)
  const more = useSyncExternalStore(subscribeMore, readMore, () => false)
  const toggleMore = () => writeMore(!more)

  const cols = useMemo(() => buildEditCols(sheet, more), [sheet, more])
  // Đặt con trỏ vào ô đầu MỘT LẦN lúc mở màn — không dùng `autoFocus` trên ô,
  // vì ô chốt giá trị bằng cách thay `key`, mỗi lần chốt là một lần mount lại
  // và `autoFocus` sẽ giật con trỏ về ô đầu (dính 03/11: Tab không đi đâu được).
  useEffect(() => {
    if (!sheet.can_record) return
    const el = document.querySelector<HTMLInputElement>(
      '[data-cell="0:0"]:not([disabled])',
    )
    el?.focus()
  }, [sheet.can_record])
  const colIdx = useMemo(() => new Map(cols.map((c, i) => [c.key, i])), [cols])

  // ── Bản gõ dở ──────────────────────────────────────────────────────────
  const dKey = draftKey(sheet.lsx?.id ?? 'all', sheet.stage)
  const savedRaw = useSyncExternalStore(
    subscribeDraft,
    () => readDraftRaw(dKey),
    () => null,
  )
  const saved = useMemo(() => {
    if (!savedRaw) return null
    try {
      const s = JSON.parse(savedRaw) as SavedDraft
      return s && s.lines ? s : null
    } catch {
      return null
    }
  }, [savedRaw])
  const [draftHidden, setDraftHidden] = useState(false)
  const persist = (lines: Drafts, c: CrewInput = crew) =>
    writeDraftRaw(
      dKey,
      hasAnyValue(lines)
        ? { date, team_id: teamId, note: docNote, crew: c, lines }
        : null,
    )
  const setCrew = (k: keyof CrewInput, v: string) => {
    const next = { ...crew, [k]: v }
    setCrewState(next)
    persist(drafts, next)
    setLoi(null)
  }

  const draftOf = (id: string): LineDraft => drafts[id] ?? {}
  const patch = (id: string, k: string, v: string) => {
    const next = { ...drafts, [id]: { ...(drafts[id] ?? {}), [k]: v } }
    setDrafts(next)
    persist(next)
    setLoi(null)
  }
  const khoiPhuc = () => {
    if (!saved) return
    setDrafts(saved.lines)
    setDate(saved.date)
    setTeamId(saved.team_id)
    setDocNote(saved.note)
    setCrewState(saved.crew ?? CREW_EMPTY)
    setDraftHidden(true)
    setThongBao('Đã khôi phục bản gõ dở — kiểm lại ngày và tổ trước khi ghi sổ')
  }
  const boNhap = () => {
    writeDraftRaw(dKey, null)
    setDraftHidden(true)
  }
  const huy = () => {
    setDrafts({})
    setDocNote('')
    writeDraftRaw(dKey, null)
    setLoi(null)
    // Huỷ là về màn sạch: câu đỏ "Chưa ghi sổ được…" của lượt bấm trước không ở lại.
    setDaBam(false)
  }

  // ── Dòng ───────────────────────────────────────────────────────────────
  // Gợi ý trả theo component THẬT; dòng đã gom đợt sáng khi bất kỳ đợt nào được gợi ý.
  const suggestedSet = useMemo(() => {
    const real = new Set(
      sheet.suggested.filter((s) => s.team_id === teamId).map((s) => s.component_id),
    )
    const out = new Set<string>()
    for (const g of sheet.groups)
      for (const l of g.lines)
        if (l.parts.some((p) => real.has(p.component_id))) out.add(l.component_id)
    return out
  }, [sheet.suggested, sheet.groups, teamId])
  // Mã hàng → cụm → chi tiết (bản vẽ 11/11): xếp chi tiết theo cụm để mỗi cụm
  // một đầu nhóm, không rải rác.
  const allRows = useMemo(
    () => sheet.groups.flatMap((g) => xepTheoCum(g.lines).map((l) => ({ g, l }))),
    [sheet.groups],
  )

  // ── Chọn MÃ HÀNG (Q11–Q13 bản vẽ 12/11) ────────────────────────────────
  // Nhớ theo máy × lệnh; mã lạ / chưa nhớ → mã đầu còn việc (lib/ghi-nhom).
  const spKey = sheet.lsx?.id ?? 'all'
  const spNho = useSyncExternalStore(
    subscribeSp,
    () => readSp(spKey),
    () => null,
  )
  const spChon = maMacDinh(sheet.groups, spNho)
  const chonSp = (code: string) => writeSp(spKey, code)
  /** Thanh chọn mã chỉ có nghĩa khi lệnh có ≥ 2 mã hàng ở công đoạn này. */
  const nhieuMa = sheet.groups.length > 1
  const motMa = nhieuMa && spChon !== TAT_CA_MA
  const nhomChon = motMa
    ? (sheet.groups.find((g) => g.product_code === spChon) ?? null)
    : null
  /** Bộ đồng bộ ở công đoạn đang ghi — theo mã hàng và theo từng cụm (MỌI dòng, không theo lọc). */
  const nhom = useMemo(() => {
    const sp = new Map<string, DongBo>()
    const cum = new Map<string, { sets: number | null; n: number }>()
    for (const g of sheet.groups) {
      const ls = g.lines.map((l) => ({
        name: l.name,
        cluster: l.cluster,
        needed: l.needed,
        done: l.done,
      }))
      sp.set(g.order_line_id, dongBo(ls, g.qty))
      // Khoá cụm không phân biệt hoa thường (Q20) — "cụm tựa" là "Cụm tựa".
      for (const c of new Set(ls.map((l) => khoaCum(l.cluster)))) {
        if (!c) continue
        const of = ls.filter((l) => khoaCum(l.cluster) === c)
        cum.set(`${g.order_line_id}|${c}`, { sets: dongBo(of, g.qty).sets, n: of.length })
      }
    }
    return { sp, cum }
  }, [sheet.groups])
  /** Dòng đang BÀY: theo mã đang chọn; lọc "dòng gợi ý" khi bật (dòng đã gõ luôn giữ). */
  const rows = useMemo(() => {
    const cuaMa = motMa ? allRows.filter(({ g }) => g.product_code === spChon) : allRows
    return chiGoiY
      ? cuaMa.filter(
          ({ l }) => suggestedSet.has(l.component_id) || isTyped(drafts[l.component_id]),
        )
      : cuaMa
  }, [allRows, motMa, spChon, chiGoiY, suggestedSet, drafts])
  const order = useMemo(() => rows.map((r) => r.l.component_id), [rows])
  const lsxOfComponent = useMemo(() => {
    const m = new Map<string, string>()
    for (const g of sheet.groups) for (const l of g.lines) m.set(l.component_id, g.lsx_id)
    return m
  }, [sheet.groups])

  const typed = useMemo(
    () =>
      allRows
        .filter(({ l }) => isTyped(drafts[l.component_id]))
        .map(({ l }) => ({
          component_id: l.component_id,
          name: l.name,
          dm_kg: l.dm_kg,
          parts: l.parts,
          d: drafts[l.component_id],
        })),
    [drafts, allRows],
  )
  /** Dòng báo trước khi ghi cụm / bộ: trừ chi tiết nào, chi tiết nào sẽ âm (Q2, không chặn). */
  const baoTru = useMemo(
    () =>
      p.dauVao?.length
        ? baoTruTheoDong(
            p.dauVao,
            sheet.stage,
            allRows
              .filter(({ l }) => isTyped(drafts[l.component_id]))
              .map(({ g, l }) => ({
                lsx_id: g.lsx_id,
                product_code: g.product_code,
                kind: l.kind,
                cluster: l.cluster,
                so: num(drafts[l.component_id].qty) + num(drafts[l.component_id].defect),
              })),
          )
        : [],
    [p.dauVao, sheet.stage, allRows, drafts],
  )
  const typedQty = typed.reduce((a, t) => a + num(t.d.qty), 0)
  const typedDefect = typed.reduce((a, t) => a + num(t.d.defect), 0)
  const typedRework = typed.reduce((a, t) => a + num(t.d.rework), 0)
  // Kg + năng suất của phiếu — cùng hàm với báo cáo (lib/gio-cong).
  const typedKg = linesKg(
    typed.map((t) => ({ qty: num(t.d.qty), kg: draftKg(t.d), dm_kg: t.dm_kg })),
  )
  const crewParsed = useMemo(() => parseCrew(crew), [crew])

  /**
   * PHIẾU ĐÍCH (bản vẽ WufCimq4… Q2): lượt ghi này cộng vào phiếu nào — CÙNG hàm
   * `timPhieuCong` với máy chủ. Phạm vi = lệnh của các dòng đang gõ (chưa gõ thì
   * lệnh đang mở). `null` = màn không biết (ngày ngoài khoảng đã tải / chưa chọn tổ).
   */
  const phieuDich = (() => {
    if (!p.phieuSan || !teamId || !p.phieuSanTu || date < p.phieuSanTu) return null
    if (date > sheet.today || !Number.isInteger(crewParsed.shift)) return null
    const lenh = new Set<string>()
    for (const t of typed) {
      const id = lsxOfComponent.get(t.component_id)
      if (id) lenh.add(id)
    }
    if (!lenh.size && sheet.lsx) lenh.add(sheet.lsx.id)
    if (!lenh.size) return null
    const co = [...lenh]
      .map((lsx_id) =>
        timPhieuCong(p.phieuSan!, {
          lsx_id,
          stage: sheet.stage,
          team_id: teamId,
          entry_date: date,
          shift: crewParsed.shift,
        }),
      )
      .filter((x): x is PhieuSan => x != null)
    return { co, moi: lenh.size - co.length }
  })()
  /**
   * GIỜ CÔNG LÀ CỦA PHIẾU, ghi một chỗ: lượt này cộng trọn vào MỘT phiếu đã có đủ
   * giờ công → hai ô CN / Giờ bày số của phiếu và khoá; sửa thì sửa ở trang phiếu.
   * (Máy chủ cũng không nhận số gõ khác — `gopGioCong`.)
   */
  const gioCongPhieu =
    phieuDich &&
    phieuDich.moi === 0 &&
    phieuDich.co.length === 1 &&
    laborHours(phieuDich.co[0]) != null
      ? {
          doc_no: phieuDich.co[0].doc_no,
          workers: phieuDich.co[0].worker_count!,
          hours: phieuDich.co[0].hours_per_worker!,
          gio: laborHours(phieuDich.co[0])!,
        }
      : null
  /** Giờ công GỬI đi — phiếu đã có giờ công thì không gửi lại (giữ ca: ca là khoá). */
  const crewGui = gioCongPhieu
    ? { shift: crewParsed.shift, worker_count: null, hours_per_worker: null }
    : crewParsed
  const crewBad = crewProblem(crewGui)
  const gioCong = laborHours(crewGui)
  const nangSuat = productivity(typedKg.kg, gioCong)

  /** Mọi ô còn thiếu trên các dòng ĐÃ GÕ — phần tử đầu là thứ thanh chốt chỉ tới. */
  const problems = useMemo(
    () =>
      typed.flatMap((t) =>
        rowProblems(t.d, cols).map((pb) => ({
          ...pb,
          component_id: t.component_id,
          name: t.name,
        })),
      ),
    [typed, cols],
  )
  const firstProblem = problems[0] ?? null
  const errCells = useMemo(
    () => new Set(problems.map((pb) => cellId(pb.component_id, pb.key))),
    [problems],
  )
  /** Câu lỗi theo ô — tooltip ô đỏ nói đúng vì sao. */
  const errMsg = useMemo(
    () => new Map(problems.map((pb) => [cellId(pb.component_id, pb.key), pb.msg])),
    [problems],
  )

  // ── Mã lý do: gõ trúng nhãn danh mục → lưu MÃ ─────────────────────────
  const pickableCodes = useMemo(
    () => sheet.defect_codes.filter((c) => c.code !== 'khac'),
    [sheet.defect_codes],
  )
  const codeByLabel = useMemo(
    () => new Map(pickableCodes.map((c) => [c.label.toLowerCase(), c.code])),
    [pickableCodes],
  )

  // ── Ngày (chốt sổ ngày đã gỡ 08/12/2026 — ghi là vào sổ, sai thì sửa phiếu) ──
  const dateFuture = date > sheet.today
  const datePast = date < sheet.today
  const teamName = sheet.teams.find((t) => t.id === teamId)?.name ?? null

  const blocked = !sheet.can_record
    ? 'lệnh chưa được duyệt hoặc đã kết thúc — màn chỉ để xem'
    : dateFuture
      ? `ngày ${dmy(date)} chưa tới — sổ chỉ ghi cho hôm nay hoặc ngày đã qua`
      : !teamId
        ? 'chưa chọn tổ — số phải thuộc về một tổ'
        : typed.length === 0
          ? 'chưa gõ số nào — điền số đạt hoặc lỗi vào ít nhất một dòng'
          : firstProblem
            ? `"${firstProblem.name}" ${firstProblem.msg}`
            : null

  /**
   * GHI LÀ VÀO SỔ (chốt 08/12/2026, bản vẽ WufCimq4… Q1): không còn "Lưu nháp",
   * và giờ công TRỐNG không chặn nữa — chỉ giờ công gõ SAI mới chặn (server cũng đá).
   */
  const blockedGhi =
    blocked ?? (crewBad && !crewBad.missing ? `giờ công: ${crewBad.msg}` : null)

  // Cột trống CẢ CỘT thì ẩn (Q3): Khả dụng ở công đoạn đầu (mọi dòng null), 14
  // ngày khi chưa ai ghi trong 14 ngày. Có số thì cột tự hiện lại.
  const cotKhaDung = allRows.some(({ l }) => l.available != null)
  const cot14 = allRows.some(({ l }) => l.days.some((x) => x.qty > 0))
  // Nhóm cột ĐỊNH MỨC (Q10): ẩn cột nào cả cột trống ở mã đang bày (SL / SP luôn có).
  const cotQuyCach = rows.some(({ l }) => l.spec != null)
  const cotKgCt = rows.some(({ l }) => l.dm_kg != null)
  /** Chỉ tiêu hôm nay của tổ đang chọn (0168 — giao theo tổ × công đoạn × ngày). */
  const chiTieu =
    date === sheet.today
      ? (sheet.targets.find((t) => t.team_id === teamId)?.qty ?? null)
      : null

  /** Nhãn của liên kết gỡ chặn + việc nó làm (theo mức chặn của nút Ghi sổ). */
  const goBlocked = (): { label: string; run: () => void } | null => {
    if (!blockedGhi || !sheet.can_record || dateFuture) return null
    if (!blocked && crewBad)
      return { label: 'Sửa giờ công', run: () => focusEl(`crew-${crewBad.field}`) }
    if (!teamId) return { label: 'Chọn tổ', run: () => focusEl('sheet-team') }
    if (typed.length === 0)
      return {
        label: 'Tới ô đầu',
        run: () => order[0] && focusEl(cellId(order[0], 'qty')),
      }
    if (firstProblem) {
      const c = cols.find((x) => x.key === firstProblem.key)
      return {
        label: `Tới ô ${c?.label ?? firstProblem.key}`,
        run: () => focusEl(cellId(firstProblem.component_id, firstProblem.key)),
      }
    }
    return null
  }

  // ── Ghi sổ ─────────────────────────────────────────────────────────────
  /**
   * Một dòng gõ → MỘT HAY NHIỀU dòng sổ: dòng đã gom đợt chia số đạt cho đợt
   * xuất sớm trước (lib/ghi-gom-dot, Q1). Lý do, ô riêng, người làm, ghi chú đi
   * theo mọi phần; phế / sửa lại vào đợt đầu nhận số.
   */
  const toPayload = ({ parts, d }: (typeof typed)[number]) => {
    const r = (d.reason ?? '').trim()
    const code = codeByLabel.get(r.toLowerCase()) ?? null
    const meta: Record<string, string> = {}
    for (const c of cols) {
      if (!c.key.startsWith(FIELD_PREFIX)) continue
      const v = (d[c.key] ?? '').trim()
      if (v) meta[c.key.slice(FIELD_PREFIX.length)] = v
    }
    const chia = chiaDot(parts, {
      qty: num(d.qty),
      defect: num(d.defect),
      rework: num(d.rework),
      kg: (d.kg ?? '').trim() ? num(d.kg) : null,
    })
    return chia.map((x) => {
      const bad = x.defect > 0 || x.rework > 0
      return {
        component_id: x.component_id,
        qty: x.qty,
        kg: x.kg,
        defect_qty: x.defect,
        rework_qty: x.rework,
        defect_code: bad ? code : null,
        defect_reason: bad ? (code ? null : r || null) : null,
        stage_meta: Object.keys(meta).length ? meta : null,
        worker_name: (d.worker ?? '').trim() || null,
        note: (d.note ?? '').trim() || null,
      }
    })
  }

  /** Một lượt gõ có thể trải nhiều lệnh → mỗi lệnh một phiếu. Gọi TUẦN TỰ (số phiếu). */
  const save = async () => {
    setDaBam(true)
    if (busy || blockedGhi) return
    setBusy(true)
    setLoi(null)
    try {
      const byLsx = new Map<string, typeof typed>()
      for (const t of typed) {
        const id = lsxOfComponent.get(t.component_id)
        if (id) byLsx.set(id, [...(byLsx.get(id) ?? []), t])
      }
      const docNos: string[] = []
      const kq: { doc_no: string; them: boolean; dong: number }[] = []
      const all: string[] = []
      const loiPhieu: { doc_no: string; defect: number; rework: number }[] = []
      for (const [lsxId, rowsOf] of byLsx) {
        const res = await api<{
          warnings: string[]
          doc_no: string
          cong_vao?: boolean
          so_dong?: number
        }>(`/api/dept/production/lsx/${lsxId}/entries`, {
          method: 'POST',
          body: {
            stage: sheet.stage,
            entry_date: date,
            team_department_id: teamId || null,
            note: docNote.trim() || null,
            shift: crewGui.shift,
            worker_count: crewGui.worker_count,
            hours_per_worker: crewGui.hours_per_worker,
            entries: rowsOf.flatMap(toPayload),
          },
        })
        docNos.push(res.doc_no)
        kq.push({
          doc_no: res.doc_no,
          them: !!res.cong_vao,
          dong: res.so_dong ?? rowsOf.flatMap(toPayload).length,
        })
        all.push(...res.warnings)
        const ps = rowsOf.flatMap(toPayload)
        const defect = ps.reduce((a, x) => a + (Number(x.defect_qty) || 0), 0)
        const rework = ps.reduce((a, x) => a + (Number(x.rework_qty) || 0), 0)
        if (defect + rework > 0) loiPhieu.push({ doc_no: res.doc_no, defect, rework })
      }
      setWarnings(all)
      setVuaGhiLoi(loiPhieu)
      setDaBam(false)
      setDrafts({})
      setDocNote('')
      // Xoá số người + giờ sau mỗi phiếu (giữ ca): phiếu kế — lệnh khác cùng ca —
      // phải tự ghi phần giờ của nó, không mang nguyên ca sang (lỗi chép lặp).
      setCrewState((c) => ({ ...CREW_EMPTY, shift: c.shift }))
      writeDraftRaw(dKey, null)
      setDraftHidden(true)
      const gio = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      })
      // Câu báo nói luôn phiếu mang NGÀY nào (07/12/2026) — ghi nhầm ngày thấy ngay —
      // và dòng vào phiếu MỚI hay cộng vào phiếu ĐÃ CÓ (08/12/2026, bản vẽ Q2).
      const cau = (x: (typeof kq)[number]) =>
        x.them
          ? `ghi thêm ${x.dong} dòng vào ${x.doc_no} (phiếu đã có)`
          : `ghi ${x.dong} dòng vào phiếu mới ${x.doc_no}`
      setThongBao(
        kq.length === 1
          ? `Đã ${cau(kq[0])} cho ngày ${dmy(date)} lúc ${gio}`
          : `Đã ghi sổ cho ngày ${dmy(date)} lúc ${gio}: ${kq.map(cau).join(' · ')}`,
      )
      setVuaGhi(
        docNos.length === 1
          ? phieuHref(docNos[0])
          : phieuNgayHref(date, { to: teamId || null }),
      )
      startTaiLai(() => router.refresh())
    } catch (e) {
      // Trải nhiều lệnh mà hỏng giữa chừng: phiếu đã ghi vẫn còn — nói rõ để
      // người dùng không gõ lại từ đầu rồi ghi đúp.
      setLoi(apiErrorText(e, 'Không lưu được phiếu'))
      startTaiLai(() => router.refresh())
    } finally {
      setBusy(false)
    }
  }

  // ── Bàn phím & dán (nếp Excel) ─────────────────────────────────────────
  const focusCell = (row: number, col: number) => {
    const el = document.querySelector<HTMLInputElement>(
      `[data-cell="${row}:${col}"]:not([disabled])`,
    )
    if (!el) return false
    el.focus()
    el.select?.()
    return true
  }
  const step = (row: number, col: number, dr: number, dc: number) => {
    for (let i = 1; i <= (dr !== 0 ? order.length : cols.length); i++) {
      if (focusCell(row + dr * i, col + dc * i)) return
    }
  }
  const onCellKey =
    (row: number, col: number) =>
    (e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => {
      if (e.ctrlKey || e.metaKey) return
      const el = e.currentTarget
      const isInput = el instanceof HTMLInputElement
      if (e.key === 'Enter' || e.key === 'ArrowDown') {
        e.preventDefault()
        step(row, col, e.key === 'Enter' && e.shiftKey ? -1 : 1, 0)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        step(row, col, -1, 0)
      } else if (e.key === 'ArrowLeft' && (!isInput || el.selectionStart === 0)) {
        e.preventDefault()
        step(row, col, 0, -1)
      } else if (
        e.key === 'ArrowRight' &&
        (!isInput || el.selectionEnd === el.value.length)
      ) {
        e.preventDefault()
        step(row, col, 0, 1)
      }
    }
  /** Dán vùng ô: chảy sang phải / xuống dưới từ ô đang đứng. Phần tràn bị bỏ và NÓI RA. */
  const onCellPaste =
    (row: number, col: number) => (e: React.ClipboardEvent<HTMLInputElement>) => {
      const grid = parsePasteGrid(e.clipboardData.getData('text/plain'))
      if (grid.length === 0 || isSingleCell(grid)) return
      e.preventDefault()
      const { fills, dropped } = pasteFootprint(
        grid,
        { row, col },
        { rows: order.length, cols: cols.length },
      )
      const next = { ...drafts }
      for (let r = 0; r < grid.length; r++) {
        const id = order[row + r]
        if (!id) continue
        const cur = { ...(next[id] ?? {}) }
        for (let c = 0; c < grid[r].length; c++) {
          const colDef = cols[col + c]
          if (!colDef) continue
          const raw = grid[r][c]
          // Cùng luật với gõ tay (lib/so-o-luoi); ô không đọc được GIỮ chữ để tô
          // đỏ — trước 15/11/2026 nó thành ô trống, dòng rơi khỏi phiếu.
          cur[colDef.key] = colDef.kind === 'num' ? chuanHoaO(raw) : raw
        }
        next[id] = cur
      }
      setDrafts(next)
      persist(next)
      setThongBao(
        `Đã dán ${fills} ô${dropped > 0 ? ` — ${dropped} ô rơi ngoài lưới nên bị bỏ, kiểm lại dòng cuối` : ''}`,
      )
    }

  /**
   * Đường dẫn của màn — mang theo NGÀY đang chọn (14/11/2026):
   * trước đó đổi tab công đoạn là ngày ghi lùi nhảy về hôm nay. Tổ chỉ mang khi
   * công đoạn không đổi (đổi công đoạn thì tổ theo công đoạn mới).
   */
  const ghiHref = (o: { lsx?: string | null; stage: string; team?: string | null }) =>
    `/thongke/ghi?${new URLSearchParams({
      ...(o.lsx ? { lsx: o.lsx } : {}),
      stage: o.stage,
      ...(o.team ? { team: o.team } : {}),
      ...(date !== sheet.today ? { date } : {}),
    }).toString()}`
  const doiLenh = (id: string) => {
    if (!id) return
    document.cookie = `sx_ghi_lsx=${id}; path=/; max-age=${60 * 60 * 24 * 90}; samesite=lax`
    router.push(ghiHref({ lsx: id, stage: sheet.stage, team: teamId }))
  }
  const doiCongDoan = (code: string) =>
    router.push(ghiHref({ lsx: sheet.lsx?.id, stage: code }))

  return {
    baoTru,
    sheet,
    lsxOptions: p.lsxOptions,
    cols,
    colIdx,
    rows,
    order,
    date,
    setDate,
    teamId,
    setTeamId,
    teamName,
    docNote,
    setDocNote,
    crew,
    setCrew,
    gioCong,
    phieuDich,
    gioCongPhieu,
    crewBad,
    /** Ô giờ công nào tô đỏ: chỉ khi gõ SAI — để trống là được (08/12/2026). */
    crewRed: (field: 'workers' | 'hours' | 'shift') =>
      crewBad?.field === field && !crewBad.missing,
    nangSuat,
    typedKg,
    nhom,
    drafts,
    draftOf,
    patch,
    typed,
    typedQty,
    typedDefect,
    typedRework,
    errCells,
    errMsg,
    suggestedSet,
    chiGoiY,
    setChiGoiY,
    more,
    toggleMore,
    saved,
    draftHidden,
    khoiPhuc,
    boNhap,
    huy,
    dateFuture,
    datePast,
    blocked,
    blockedGhi,
    daBam,
    setDaBam,
    goBlocked,
    cotKhaDung,
    cot14,
    cotQuyCach,
    cotKgCt,
    spChon,
    chonSp,
    nhieuMa,
    motMa,
    nhomChon,
    chiTieu,
    warnings,
    setWarnings,
    loi,
    thongBao,
    vuaGhi,
    vuaGhiLoi,
    /** Tổ đang chọn đã ghi gì ở ngày đang chọn (Q6) — null = chưa có dòng nào. */
    daGhiNay: teamId ? (p.daGhi?.[`${teamId}|${date}`] ?? null) : null,
    /** Bảng chi tiết của lệnh, mở đúng mã hàng đang xem (15/11/2026). */
    bangChiTietHref: sheet.lsx
      ? khaiHref(sheet.lsx.id, motMa ? spChon : undefined)
      : null,
    /** Các phiếu của ngày + tổ đang chọn, ở màn Phiếu đã ghi. */
    phieuNgayHref: phieuNgayHref(date, { to: teamId || null }),
    setThongBao,
    busy,
    taiLai,
    save,
    onCellKey,
    onCellPaste,
    pickableCodes,
    codeByLabel,
    doiLenh,
    doiCongDoan,
  } as const
}

export type GhiCtx = ReturnType<typeof useGhi>

const CREW_EMPTY: CrewInput = { shift: '1', workers: '', hours: '' }

function focusEl(id: string) {
  const el = document.getElementById(id)
  el?.scrollIntoView({ block: 'center' })
  ;(el as HTMLElement | null)?.focus()
}
