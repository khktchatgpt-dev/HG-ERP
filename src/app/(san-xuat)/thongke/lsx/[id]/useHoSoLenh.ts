'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { api, apiErrorText } from '@/lib/api'
import { lsxStatusLabel } from '@/lib/lsx-status'
import { crewProblem, parseCrew } from '@/lib/gio-cong'
import { gomTheoDot, khopTim } from '@/lib/ho-so-lenh'
import {
  maDiNgoaiTron,
  phamViTuLenh,
  tenDiemGon,
  traDaiNgoai,
  traDiemNgoai,
} from '@/lib/lam-ngoai'
import type { LamNgoaiPayload } from '@/modules/dept/production/lam-ngoai.service'
import { daysLeft, type Payload, type Pick, type TabKey } from './ho-so-lenh.shared'

export type HoSoLenhProps = {
  data: Payload
  canRecord: boolean
  canComplete: boolean
  canForceComplete: boolean
  canPlan: boolean
  meId: string
  meName: string
  /** `?tab=` trên URL — Sổ đã ghi mở thẳng tab Phiếu. */
  initialTab?: TabKey
  /** Phương án làm ngoài (gia công ngoài B1) — null khi đọc hỏng, tab vẫn mở được. */
  lamNgoai: LamNgoaiPayload | null
}

/**
 * State + xử lý Hồ sơ lệnh (S3, B5). Mọi số đã tính ở server (một hàm với Ghi
 * sản lượng + Giao nhận); hook này chỉ lọc, chọn ô, và gọi ba mutation: đóng
 * lệnh · phiếu PBS (ghi chính thức / xoá nháp) · sửa job (tổ / hạn).
 */
export function useHoSoLenh(p: HoSoLenhProps) {
  const { data } = p
  const router = useRouter()
  const [tab, setTab] = useState<TabKey>(p.initialTab ?? 'dong_bo')
  // Bản gọn 12/11 (Q1, Q8 bản vẽ T2otDmrh…): lọc = ô tìm + đợt; bảng gom theo
  // ĐỢT, đợt mở sẵn, MÃ HÀNG gập — 41 dòng thay 537.
  const [tim, setTim] = useState('')
  const [dotLoc, setDotLoc] = useState('')
  /** Mã hàng đang MỞ (cụm / chi tiết bên dưới). */
  const [spMo, setSpMo] = useState<Set<string>>(() => new Set())
  /** Đợt đang GẬP (mặc định mở hết). */
  const [dotGap, setDotGap] = useState<Set<string>>(() => new Set())
  /** Cụm đang BUNG chi tiết (mặc định gấp — 104 chi tiết là không đọc nổi). */
  const [bung, setBung] = useState<Set<string>>(() => new Set())
  const [pick, setPick] = useState<Pick | null>(null)
  /** Dải công đoạn: ô đang chọn → bảng tô cột đó. */
  const [congDoanChon, setCongDoanChon] = useState<string | null>(null)
  const chonCongDoan = (code: string) => {
    const next = congDoanChon === code ? null : code
    setCongDoanChon(next)
    if (next && typeof document !== 'undefined') {
      document
        .querySelector(`[data-stage-col="${next}"]`)
        ?.scrollIntoView({ inline: 'center', block: 'nearest' })
    }
  }
  const [busy, setBusy] = useState(false)
  // Đóng lệnh / ghi / xoá phiếu xong còn chờ máy chủ dựng lại hồ sơ (router.refresh)
  // — giữ nút khoá + báo "đang cập nhật" tới khi số mới về (16/11/2026).
  const [taiLai, startTaiLai] = useTransition()
  const ban = busy || taiLai
  const [loi, setLoi] = useState<string | null>(null)
  const [thongBao, setThongBao] = useState<string | null>(null)

  /** Dòng đang bày + mã hàng tự mở vì ô tìm khớp ở cụm / chi tiết bên trong. */
  const { lines, tuMo } = useMemo(() => {
    const tuMo = new Set<string>()
    const lines = data.lines.filter((l) => {
      if (dotLoc && l.group_id !== dotLoc) return false
      const k = khopTim(l, tim)
      if (k.trongDong) tuMo.add(l.order_line_id)
      return k.khop
    })
    return { lines, tuMo }
  }, [data.lines, dotLoc, tim])
  const dots = useMemo(() => gomTheoDot(data.groups, lines), [data.groups, lines])
  const flip = (set: (f: (s: Set<string>) => Set<string>) => void) => (id: string) =>
    set((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const toggleBung = flip(setBung)
  const toggleSp = flip(setSpMo)
  const toggleDot = flip(setDotGap)
  const spOpen = (id: string) => spMo.has(id) || tuMo.has(id)
  const moHet = () => {
    setDotGap(new Set())
    setSpMo(new Set(lines.map((l) => l.order_line_id)))
  }
  const gapHet = () => {
    setSpMo(new Set())
    setBung(new Set())
  }

  // ── Số đầu trang (mỗi ô kèm mẫu số) ───────────────────────────────────
  const tongDat = data.lines.reduce((a, l) => a + l.qty, 0)
  const soDinhHinh = data.lines.filter((l) => l.has_components).length
  const soChiTiet = data.lines.reduce(
    (a, l) => a + l.rows.filter((r) => r.tier === 'part').length,
    0,
  )
  const finishStage =
    data.stages.filter((s) => s.count_level === 'unit').at(-1)?.code ?? null
  const hoanThien = finishStage
    ? data.lines.reduce(
        (a, l) =>
          a + (l.rows.find((r) => r.tier === 'finish')?.cells[finishStage]?.done ?? 0),
        0,
      )
    : 0
  const tonCongDoan = data.lines.reduce(
    (a, l) =>
      a +
      l.rows
        .filter((r) => r.parent_id == null && r.tier !== 'part')
        .reduce(
          (b, r) =>
            b + Object.values(r.cells).reduce((c, x) => c + Math.max(0, x.on_hand), 0),
          0,
        ),
    0,
  )
  const pgtChoNhan = data.pgt.filter(
    (d) => d.status === 'da_giao' && !d.reverses_doc_id,
  ).length
  const jobsTre = data.jobs.filter(
    (j) =>
      j.status !== 'done' && j.planned_end && j.planned_end.slice(0, 10) < data.today,
  ).length
  const shipLeft = daysLeft(data.lsx.ship_date, data.today)
  /** Khoảng ngày xuất của các đợt — đầu trang nói một lần, đợt nói phần mình. */
  const shipDates = data.groups
    .map((g) => g.ship_date)
    .filter((x): x is string => !!x)
    .sort()
  // Màn 4 gia công B1: ô công đoạn đi ngoài ghi tên điểm; mã đi ngoài trọn SP thôi
  // đòi "chưa định hình". Cùng luật lib/lam-ngoai với tab Làm ngoài.
  // UX vòng 1 (U-5): `daiNgoai` = đoạn công đoạn đi ngoài của một dòng → dải gộp ô.
  const { diemNgoai, diNgoaiTron, daiNgoai } = useMemo(() => {
    const plans = p.lamNgoai?.plans ?? []
    const stagesLn = p.lamNgoai?.stages ?? data.stages
    const can = new Map(phamViTuLenh(data.lines).map((x) => [x.product_code, x.qty]))
    return {
      diemNgoai: traDiemNgoai(plans, stagesLn),
      diNgoaiTron: maDiNgoaiTron(plans, can),
      daiNgoai: traDaiNgoai(plans, p.lamNgoai?.so ?? {}, stagesLn),
    }
  }, [p.lamNgoai, data.lines, data.stages])
  /** Tên điểm của mọi phương án đụng mã này (cả SP lẫn cụm). */
  const diemCuaMa = (code: string) => [
    ...new Set(
      (p.lamNgoai?.plans ?? [])
        .filter((x) => x.product_code === code)
        .map((x) => tenDiemGon(x.supplier_name)),
    ),
  ]
  const unshapedLines = data.lines
    // Mã đi ngoài trọn SP không cần bảng chi tiết (gia công B1-6).
    .filter((l) => !l.has_components && !diNgoaiTron.has(l.product_code ?? ''))
    .map((l) => ({
      ...l,
      dot: data.groups.find((g) => g.id === l.group_id)?.title ?? null,
    }))

  // ── Đóng lệnh ──────────────────────────────────────────────────────────
  const closable = data.lsx.status === 'approved' || data.lsx.status === 'in_progress'
  const viecDo = data.jobs.filter((j) => j.status !== 'done').length
  const noPlan = data.jobs.length === 0
  const dongWhy = !p.canComplete
    ? 'Quản đốc / Giám đốc mới đóng được lệnh'
    : !closable
      ? data.lsx.status === 'completed' || data.lsx.status === 'cancelled'
        ? `Lệnh đã ${lsxStatusLabel(data.lsx.status).toLowerCase()} — không đóng lại được`
        : `Lệnh đang ${lsxStatusLabel(data.lsx.status).toLowerCase()}`
      : noPlan
        ? 'Chưa có công việc nào — định hình + lên kế hoạch trước'
        : viecDo > 0
          ? `${viecDo} việc chưa xong${p.canForceComplete ? ' — ép đóng kèm lý do' : ''}`
          : null
  const [epMo, setEpMo] = useState(false)
  const [epLyDo, setEpLyDo] = useState('')
  // Hộp xác nhận TRƯỚC khi đóng (10/11/2026): đóng lệnh khép vòng đời + đổi
  // trạng thái đơn hàng, trước đó một cú bấm là xong, không hỏi, không kiểm
  // hoàn thiện đủ chưa (lệnh TEST bấm nhầm là đóng ngay).
  const [xacNhanMo, setXacNhanMo] = useState(false)
  const hoiDong = () => {
    if (ban || dongWhy) return
    setLoi(null)
    setXacNhanMo(true)
  }
  const dongLenh = async (override: boolean) => {
    if (ban) return
    if (override && !epLyDo.trim()) {
      setLoi('Ép đóng lệnh phải ghi lý do')
      return
    }
    setBusy(true)
    setLoi(null)
    try {
      await api(`/api/dept/production/lsx/${data.lsx.id}/complete`, {
        method: 'POST',
        body: { override, note: override ? epLyDo.trim() : null },
      })
      setEpMo(false)
      setXacNhanMo(false)
      setEpLyDo('')
      setThongBao(`Đã đóng lệnh ${data.lsx.code} — đơn hàng chuyển sang hoàn thành`)
      startTaiLai(() => router.refresh())
    } catch (e) {
      setLoi(apiErrorText(e, 'Không đóng được lệnh'))
    } finally {
      setBusy(false)
    }
  }

  // ── Phiếu PBS ──────────────────────────────────────────────────────────
  const [xoaHoi, setXoaHoi] = useState<string | null>(null)
  const run = async (label: string, fn: () => Promise<unknown>) => {
    if (ban) return
    setBusy(true)
    setLoi(null)
    try {
      await fn()
      setThongBao(label)
      startTaiLai(() => router.refresh())
    } catch (e) {
      setLoi(apiErrorText(e, 'Không thực hiện được'))
    } finally {
      setBusy(false)
    }
  }
  /**
   * Ghi chính thức phiếu nháp. Số chính thức phải có GIỜ CÔNG (0296): nháp chưa
   * có thì bấm lần đầu mở ô Số CN · Giờ ngay trên dòng, bấm lần hai mới gửi.
   */
  const [gioPhieu, setGioPhieu] = useState<{
    id: string
    cn: string
    gio: string
  } | null>(null)
  const gioPhieuLoi =
    gioPhieu &&
    (crewProblem(parseCrew({ shift: '', workers: gioPhieu.cn, hours: gioPhieu.gio }))
      ?.msg ??
      null)
  const pbsChinhThuc = (x: {
    id: string
    doc_no: string
    labor_hours: number | null
  }) => {
    if (x.labor_hours != null && x.labor_hours > 0) {
      return run(`Phiếu ${x.doc_no} đã ghi chính thức`, () =>
        api(`/api/dept/production/entry-docs/${x.id}`, { method: 'PATCH' }),
      )
    }
    if (gioPhieu?.id !== x.id) {
      setGioPhieu({ id: x.id, cn: '', gio: '' })
      return
    }
    if (gioPhieuLoi) return
    const crew = parseCrew({ shift: '', workers: gioPhieu.cn, hours: gioPhieu.gio })
    setGioPhieu(null)
    return run(`Phiếu ${x.doc_no} đã ghi chính thức`, () =>
      api(`/api/dept/production/entry-docs/${x.id}`, {
        method: 'PATCH',
        body: {
          worker_count: crew.worker_count,
          hours_per_worker: crew.hours_per_worker,
        },
      }),
    )
  }
  const pbsXoa = (id: string, no: string) => {
    if (xoaHoi !== id) {
      setXoaHoi(id)
      return
    }
    setXoaHoi(null)
    void run(`Đã xoá phiếu ${no}`, () =>
      api(`/api/dept/production/entry-docs/${id}`, { method: 'DELETE' }),
    )
  }

  // ── Kế hoạch tổ & hạn: sửa từng job ────────────────────────────────────
  type JobDraft = { team: string; start: string; end: string; reason: string }
  const [jobNhap, setJobNhap] = useState<Record<string, JobDraft>>({})
  const jobDraft = (j: Payload['jobs'][number]): JobDraft =>
    jobNhap[j.id] ?? {
      team: j.team_department_id ?? '',
      start: j.planned_start?.slice(0, 10) ?? '',
      end: j.planned_end?.slice(0, 10) ?? '',
      reason: '',
    }
  const patchJob = (id: string, patch: Partial<JobDraft>, j: Payload['jobs'][number]) =>
    setJobNhap((m) => ({ ...m, [id]: { ...jobDraft(j), ...(m[id] ?? {}), ...patch } }))
  const jobDirty = (j: Payload['jobs'][number]) => {
    const d = jobNhap[j.id]
    if (!d) return false
    return (
      d.team !== (j.team_department_id ?? '') ||
      d.start !== (j.planned_start?.slice(0, 10) ?? '') ||
      d.end !== (j.planned_end?.slice(0, 10) ?? '')
    )
  }
  const luuJob = (j: Payload['jobs'][number]) => {
    const d = jobDraft(j)
    if (j.status !== 'todo' && !d.reason.trim()) {
      setLoi(`Việc "${j.stage}" đã chạy — đổi tổ / hạn phải ghi lý do`)
      return
    }
    void run('Đã lưu kế hoạch', async () => {
      await api(`/api/dept/production/jobs/${j.id}`, {
        method: 'PATCH',
        body: {
          team_department_id: d.team || null,
          planned_start: d.start || null,
          planned_end: d.end || null,
          reason: d.reason.trim() || null,
        },
      })
      setJobNhap((m) => {
        const n = { ...m }
        delete n[j.id]
        return n
      })
    })
  }

  const stageLabel = (code: string) =>
    data.stages.find((s) => s.code === code)?.label ?? code
  const teamName = (id: string | null) =>
    data.teams.find((t) => t.id === id)?.name ?? null
  const jobOf = (lineId: string, stage: string) =>
    data.jobs.find((j) => j.production_order_line_id === lineId && j.stage === stage) ??
    null

  return {
    p,
    data,
    tab,
    setTab,
    tim,
    setTim,
    dotLoc,
    setDotLoc,
    lines,
    dots,
    dotGap,
    toggleDot,
    spOpen,
    toggleSp,
    moHet,
    gapHet,
    bung,
    toggleBung,
    pick,
    setPick,
    congDoanChon,
    chonCongDoan,
    busy: ban,
    taiLai,
    loi,
    setLoi,
    thongBao,
    setThongBao,
    tongDat,
    soDinhHinh,
    soChiTiet,
    finishStage,
    hoanThien,
    tonCongDoan,
    pgtChoNhan,
    jobsTre,
    shipLeft,
    shipDates,
    unshapedLines,
    closable,
    viecDo,
    dongWhy,
    epMo,
    setEpMo,
    epLyDo,
    setEpLyDo,
    xacNhanMo,
    setXacNhanMo,
    hoiDong,
    dongLenh,
    xoaHoi,
    pbsChinhThuc,
    gioPhieu,
    setGioPhieu,
    gioPhieuLoi,
    pbsXoa,
    jobDraft,
    patchJob,
    jobDirty,
    luuJob,
    stageLabel,
    diemNgoai,
    diNgoaiTron,
    daiNgoai,
    diemCuaMa,
    teamName,
    jobOf,
  } as const
}

export type HoSoLenhCtx = ReturnType<typeof useHoSoLenh>
