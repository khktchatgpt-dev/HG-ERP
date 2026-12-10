/**
 * TRANG PHIẾU `/thongke/phieu/[số]` (bản vẽ duyệt 08/12/2026 WufCimq4…, Artboard C,
 * Bước 4) — logic THUẦN dùng chung server + client: hình dữ liệu, so bản đang gõ với
 * phiếu (phần gửi máy chủ + câu "đã đổi gì"), kiểm ô gõ, vì sao chưa xoá được.
 *
 * Luật (Q3–Q5): sửa được đầu phiếu (ngày · tổ · ca · số người · giờ · ghi chú) và từng
 * dòng (Đạt · Lỗi · Sửa lại · lý do / ghi chú) tới khi LỆNH ĐÓNG; không bắt lý do sửa;
 * lệnh và công đoạn KHÔNG đổi được — ghi nhầm thì xoá phiếu, ghi lại.
 *
 * Câu "đã đổi gì" (`TpChange`) là thứ thanh đáy bày, cũng là thứ máy chủ ghi vào nhật
 * ký sửa phiếu (0312) — một hàm dựng, hai nơi dùng, nên hai nơi không lệch chữ.
 */
import { crewProblem, parseCrew } from './gio-cong'
import { parseSo } from './so-da-ghi'

export type TpChange = { nhan: string; truoc: string; sau: string }

/** Một lượt "Lưu thay đổi" trong tab Lịch sử sửa. */
export type TpLog = {
  id: string
  at: string
  actor: string | null
  reason: string | null
  changes: TpChange[]
}

export type TpDoc = {
  id: string
  doc_no: string
  lsx_id: string
  lsx_code: string
  /** 'completed' | 'cancelled' → phiếu chỉ xem. */
  lsx_status: string | null
  stage: string
  stage_label: string
  /** "chi tiết" · "cụm" · "bộ (cái)" — bậc đếm của công đoạn. */
  count_label: string
  team_id: string | null
  team_name: string | null
  entry_date: string
  shift: number | null
  worker_count: number | null
  hours_per_worker: number | null
  labor_hours: number | null
  note: string | null
  nhap_bu: boolean
  created_by: string | null
  created_by_name: string | null
  created_at: string
}

export type TpLine = {
  id: string
  component_id: string
  product_code: string | null
  product_name: string | null
  name: string
  cluster: string | null
  /** Thứ tự trong Bảng chi tiết. */
  sort: number
  /** Cần của ĐÚNG dòng chi tiết mà dòng sổ này ghi vào (một dòng lệnh) — cho luật, không bày. */
  needed: number | null
  /** Đã làm luỹ kế của đúng dòng chi tiết đó — cùng ô Hồ sơ lệnh (đã gồm dòng này). */
  done: number | null
  /**
   * Cần / Đã làm của CHI TIẾT trên CẢ LỆNH — cộng mọi dòng lệnh cùng mã (mỗi đợt giao một
   * dòng). Đây là số màn BÀY và so "vượt": thống kê làm theo tổng đơn hàng, không chia
   * đợt (chủ dự án 10/12/2026). Mã một dòng lệnh thì bằng `needed` / `done`.
   */
  needed_ma: number | null
  done_ma: number | null
  /** Đã giao tổ sau (phiếu giao tổ) — xoá phiếu mà "xong" tụt dưới số này thì chặn. */
  shipped: number | null
  qty: number
  defect: number
  rework: number
  kg: number | null
  dm_kg: number | null
  note: string
  defect_code: string | null
  defect_reason: string
}

const r2 = (n: number) => Math.round(n * 100) / 100
const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 4 })
export const dmyDay = (iso: string) =>
  `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
const cat = (s: string, n = 80) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
const TRONG = '—'

// ── ĐẦU PHIẾU ───────────────────────────────────────────────────────────────

/** Sáu ô đầu phiếu, dạng chuỗi như người dùng gõ. */
export type TpDau = {
  date: string
  team: string
  shift: string
  workers: string
  hours: string
  note: string
}
export type TpDauField = keyof TpDau

export function dauGoc(
  d: Pick<
    TpDoc,
    'entry_date' | 'team_id' | 'shift' | 'worker_count' | 'hours_per_worker' | 'note'
  >,
): TpDau {
  return {
    date: d.entry_date,
    team: d.team_id ?? '',
    shift: d.shift == null ? '' : String(d.shift),
    workers: d.worker_count == null ? '' : String(d.worker_count),
    hours: d.hours_per_worker == null ? '' : so(d.hours_per_worker),
    note: d.note ?? '',
  }
}

/** Phần đầu phiếu gửi máy chủ — chỉ ô ĐÃ ĐỔI. */
export type TpDauGui = {
  entry_date?: string
  team_department_id?: string
  shift?: number | null
  worker_count?: number | null
  hours_per_worker?: number | null
  note?: string | null
}

const soHoacTrong = (n: number | null) =>
  n == null ? TRONG : Number.isFinite(n) ? so(n) : '?'

/**
 * So bản đang gõ với phiếu: `gui` cho máy chủ, `doi` là câu "đã đổi gì" từng ô.
 * Gõ lại đúng giá trị cũ thì không tính là đổi.
 */
export function dauDoi(
  doc: Pick<
    TpDoc,
    'entry_date' | 'team_id' | 'shift' | 'worker_count' | 'hours_per_worker' | 'note'
  >,
  dau: TpDau,
  tenTo: (id: string | null) => string,
): { gui: TpDauGui; doi: (TpChange & { field: TpDauField })[] } {
  const gui: TpDauGui = {}
  const doi: (TpChange & { field: TpDauField })[] = []
  if (dau.date !== doc.entry_date) {
    gui.entry_date = dau.date
    doi.push({
      field: 'date',
      nhan: 'Ngày ghi sổ',
      truoc: dmyDay(doc.entry_date),
      sau: /^\d{4}-\d{2}-\d{2}$/.test(dau.date) ? dmyDay(dau.date) : '?',
    })
  }
  if (dau.team !== (doc.team_id ?? '')) {
    gui.team_department_id = dau.team
    doi.push({
      field: 'team',
      nhan: 'Tổ',
      truoc: tenTo(doc.team_id) || TRONG,
      sau: tenTo(dau.team || null) || TRONG,
    })
  }
  const crew = parseCrew({ shift: dau.shift, workers: dau.workers, hours: dau.hours })
  const khac = (a: number | null, b: number | null) =>
    a !== b && !(a != null && b != null && Number.isNaN(a) && Number.isNaN(b))
  if (khac(crew.shift, doc.shift)) {
    gui.shift = crew.shift
    doi.push({
      field: 'shift',
      nhan: 'Ca',
      truoc: soHoacTrong(doc.shift),
      sau: soHoacTrong(crew.shift),
    })
  }
  if (khac(crew.worker_count, doc.worker_count)) {
    gui.worker_count = crew.worker_count
    doi.push({
      field: 'workers',
      nhan: 'Số công nhân',
      truoc: soHoacTrong(doc.worker_count),
      sau: soHoacTrong(crew.worker_count),
    })
  }
  if (khac(crew.hours_per_worker, doc.hours_per_worker)) {
    gui.hours_per_worker = crew.hours_per_worker
    doi.push({
      field: 'hours',
      nhan: 'Giờ mỗi người',
      truoc: soHoacTrong(doc.hours_per_worker),
      sau: soHoacTrong(crew.hours_per_worker),
    })
  }
  const note = dau.note.trim()
  if (note !== (doc.note ?? '').trim()) {
    gui.note = note || null
    doi.push({
      field: 'note',
      nhan: 'Ghi chú',
      truoc: cat((doc.note ?? '').trim()) || TRONG,
      sau: cat(note) || TRONG,
    })
  }
  return { gui, doi }
}

/**
 * Câu chặn của đầu phiếu — null = lưu được. Giờ công TRỐNG không chặn (08/12/2026);
 * gõ SAI mới chặn. Ngày không được sau hôm nay (bản vẽ: "Ngày chưa tới").
 */
export function dauProblem(
  dau: TpDau,
  today: string,
): { field: TpDauField; msg: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dau.date))
    return { field: 'date', msg: 'ngày ghi sổ chưa đúng' }
  if (dau.date > today)
    return { field: 'date', msg: 'ngày ghi sổ không được sau hôm nay' }
  if (!dau.team) return { field: 'team', msg: 'chưa chọn tổ' }
  const bad = crewProblem(
    parseCrew({ shift: dau.shift, workers: dau.workers, hours: dau.hours }),
  )
  if (bad && !bad.missing) return { field: bad.field, msg: `giờ công: ${bad.msg}` }
  if (dau.note.trim().length > 500)
    return { field: 'note', msg: 'ghi chú tối đa 500 ký tự' }
  return null
}

// ── DÒNG ────────────────────────────────────────────────────────────────────

/** Ô đang gõ của một dòng — vắng khoá = chưa đụng. */
export type TpDong = { qty?: string; defect?: string; rework?: string; text?: string }
export type TpDongField = keyof TpDong

/** Ba số + ô chữ của một dòng tại một thời điểm (trước hoặc sau sửa). */
export type TpSo = {
  qty: number
  defect: number
  rework: number
  /** Lý do lỗi khi có Lỗi / Sửa lại, ngược lại là ghi chú. */
  chu: string
}

/** Ô chữ đang là LÝ DO LỖI (có Lỗi hoặc Sửa lại) hay GHI CHÚ. */
export const laLyDo = (x: { defect: number; rework: number }) =>
  x.defect > 0 || x.rework > 0

/** Ba số + ô chữ đang lưu của dòng. */
export function soGoc(
  l: Pick<TpLine, 'qty' | 'defect' | 'rework' | 'note' | 'defect_code' | 'defect_reason'>,
  labelOf: (code: string) => string | undefined,
): TpSo {
  const lyDo =
    l.defect_reason || (l.defect_code ? (labelOf(l.defect_code) ?? l.defect_code) : '')
  return {
    qty: l.qty,
    defect: l.defect,
    rework: l.rework,
    chu: laLyDo(l) ? lyDo : l.note,
  }
}

/**
 * Ba số SAU sửa (null = ô gõ không ra số) + ô chữ. Đổi dòng từ "không lỗi" sang "có
 * lỗi" thì ô chữ đổi nghĩa (ghi chú → lý do) nên giá trị gốc của nó là rỗng.
 */
export function soSau(
  l: Pick<TpLine, 'qty' | 'defect' | 'rework' | 'note' | 'defect_code' | 'defect_reason'>,
  d: TpDong | undefined,
  labelOf: (code: string) => string | undefined,
): {
  qty: number | null
  defect: number | null
  rework: number | null
  mode: 'ly_do' | 'ghi_chu'
  chuGoc: string
  chu: string
} {
  const goc = soGoc(l, labelOf)
  const qty = d?.qty != null ? parseSo(d.qty) : l.qty
  const defect = d?.defect != null ? parseSo(d.defect) : l.defect
  const rework = d?.rework != null ? parseSo(d.rework) : l.rework
  const lyDo = laLyDo({ defect: defect ?? l.defect, rework: rework ?? l.rework })
  const chuGoc = lyDo ? (laLyDo(l) ? goc.chu : '') : l.note
  return {
    qty,
    defect,
    rework,
    mode: lyDo ? 'ly_do' : 'ghi_chu',
    chuGoc,
    chu: d?.text != null ? d.text : chuGoc,
  }
}

const TEN_O: Record<Exclude<TpDongField, 'text'>, string> = {
  qty: 'Đạt',
  defect: 'Lỗi',
  rework: 'Sửa lại',
}

/** Câu chặn của MỘT dòng đang sửa — null = lưu được. Cùng luật `entryLineSchema`. */
export function dongProblem(
  l: Pick<TpLine, 'qty' | 'defect' | 'rework' | 'note' | 'defect_code' | 'defect_reason'>,
  d: TpDong | undefined,
  labelOf: (code: string) => string | undefined,
): { field: TpDongField; msg: string } | null {
  if (!d) return null
  const s = soSau(l, d, labelOf)
  for (const f of ['qty', 'defect', 'rework'] as const) {
    if (s[f] == null) return { field: f, msg: `ô ${TEN_O[f]} không phải số` }
    if ((s[f] as number) < 0) return { field: f, msg: `ô ${TEN_O[f]} không được âm` }
  }
  if (s.qty! <= 0 && s.defect! <= 0 && s.rework! <= 0)
    return { field: 'qty', msg: 'không còn số nào — bấm Xoá dòng thay vì để 0' }
  if (
    s.mode === 'ly_do' &&
    !s.chu.trim() &&
    !(d.text == null && laLyDo(l) && l.defect_code)
  )
    return { field: 'text', msg: 'có Lỗi / Sửa lại thì phải ghi lý do' }
  if (s.chu.trim().length > 500) return { field: 'text', msg: 'ô chữ tối đa 500 ký tự' }
  return null
}

/** Câu "đã đổi gì" của một dòng — từ số TRƯỚC và SAU thật (máy chủ + thanh đáy). */
export function doiCuaDong(ten: string, truoc: TpSo, sau: TpSo): TpChange[] {
  const out: TpChange[] = []
  for (const f of ['qty', 'defect', 'rework'] as const)
    if (truoc[f] !== sau[f])
      out.push({ nhan: `${ten} · ${TEN_O[f]}`, truoc: so(truoc[f]), sau: so(sau[f]) })
  if (truoc.chu.trim() !== sau.chu.trim())
    out.push({
      nhan: `${ten} · ${laLyDo(sau) ? 'Lý do lỗi' : 'Ghi chú'}`,
      truoc: cat(truoc.chu.trim()) || TRONG,
      sau: cat(sau.chu.trim()) || TRONG,
    })
  return out
}

/** Câu "đã đổi gì" khi XOÁ một dòng. */
export const doiXoaDong = (ten: string, l: { qty: number }): TpChange => ({
  nhan: ten,
  truoc: `đạt ${so(l.qty)}`,
  sau: 'xoá dòng',
})

/** Phần của một dòng gửi máy chủ — chỉ ô ĐÃ ĐỔI. */
export type TpDongGui = {
  id: string
  qty?: number
  defect_qty?: number
  rework_qty?: number
  text?: string
}

/** So ô đang gõ với dòng: `gui` (null = không đổi gì) + câu "đã đổi gì". */
export function dongDoi(
  l: Pick<
    TpLine,
    'id' | 'name' | 'qty' | 'defect' | 'rework' | 'note' | 'defect_code' | 'defect_reason'
  >,
  d: TpDong | undefined,
  labelOf: (code: string) => string | undefined,
): { gui: TpDongGui | null; doi: TpChange[] } {
  if (!d) return { gui: null, doi: [] }
  const s = soSau(l, d, labelOf)
  const gui: TpDongGui = { id: l.id }
  // Ô gõ không ra số: vẫn tính là "đã đổi" (NaN) để thanh đáy hiện và câu chặn chỉ tới ô.
  if (d.qty != null && s.qty !== l.qty) gui.qty = s.qty ?? NaN
  if (d.defect != null && s.defect !== l.defect) gui.defect_qty = s.defect ?? NaN
  if (d.rework != null && s.rework !== l.rework) gui.rework_qty = s.rework ?? NaN
  if (s.chu.trim() !== s.chuGoc.trim()) gui.text = s.chu.trim()
  if (Object.keys(gui).length === 1) return { gui: null, doi: [] }
  const truoc = soGoc(l, labelOf)
  const sau: TpSo = {
    qty: s.qty ?? NaN,
    defect: s.defect ?? NaN,
    rework: s.rework ?? NaN,
    chu: s.chu,
  }
  // Ô chữ đổi NGHĨA (ghi chú ↔ lý do) mà chữ không đổi thì không phải một thay đổi.
  const doi = doiCuaDong(l.name, { ...truoc, chu: s.chuGoc }, sau).map((c) =>
    c.sau === 'NaN' ? { ...c, sau: '?' } : c,
  )
  return { gui, doi }
}

/**
 * Vượt phải làm — KHÔNG chặn, chỉ nói tại chỗ (bản vẽ: "Ống chân — đã làm 3.922 /
 * phải làm 3.060, vượt 862"). `qtyMoi` là ô Đạt đang gõ: số "đã làm" tính theo nó.
 * So trên TỔNG của chi tiết trên cả lệnh (`needed_ma` / `done_ma`), không theo từng đợt.
 */
export function vuotPhaiLam(
  l: Pick<TpLine, 'name' | 'needed_ma' | 'done_ma' | 'qty'>,
  qtyMoi: number,
): { done: number; vuot: number; text: string } | null {
  if (l.needed_ma == null || l.done_ma == null || l.needed_ma <= 0) return null
  const done = r2(l.done_ma - l.qty + qtyMoi)
  if (done <= l.needed_ma) return null
  const vuot = r2(done - l.needed_ma)
  return {
    done,
    vuot,
    text: `${l.name} — đã làm ${so(done)} / phải làm ${so(l.needed_ma)}, vượt ${so(vuot)}`,
  }
}

// ── XOÁ PHIẾU ───────────────────────────────────────────────────────────────

export type TpGiaoVuong = { name: string; shipped: number; con: number }

/**
 * Chi tiết mà xoá phiếu sẽ làm "xong" tụt dưới "đã giao tổ sau" (phiếu giao tổ) —
 * hàng đã đi mà sổ nói chưa làm. Nhiều dòng cùng chi tiết thì cộng lại rồi mới so.
 */
export function giaoVuong(
  lines: Pick<TpLine, 'component_id' | 'name' | 'qty' | 'done' | 'shipped'>[],
): TpGiaoVuong[] {
  const by = new Map<
    string,
    { name: string; qty: number; done: number; shipped: number }
  >()
  for (const l of lines) {
    if (l.done == null || l.shipped == null) continue
    const g = by.get(l.component_id) ?? {
      name: l.name,
      qty: 0,
      done: l.done,
      shipped: l.shipped,
    }
    g.qty += l.qty
    by.set(l.component_id, g)
  }
  return [...by.values()]
    .filter((g) => g.shipped > 0 && r2(g.done - g.qty) < g.shipped)
    .map((g) => ({ name: g.name, shipped: g.shipped, con: r2(g.done - g.qty) }))
}

/**
 * Vì sao CHƯA xoá được phiếu — câu ngắn đứng cạnh nút; null = xoá được.
 * Q4: xoá = người ghi phiếu + quản trị. Biên bản lỗi là chứng từ không xoá (0307).
 */
export function xoaVuong(x: {
  closed: boolean
  duocXoa: boolean
  nguoiGhi: string | null
  ncr: string | null
  giao: TpGiaoVuong[]
}): string | null {
  if (x.closed) return 'lệnh đã đóng'
  if (!x.duocXoa) return `chỉ ${x.nguoiGhi ?? 'người ghi'} và quản trị xoá được`
  if (x.ncr) return `có biên bản lỗi ${x.ncr} — huỷ biên bản trước`
  if (x.giao.length > 0) {
    const g = x.giao[0]
    const them = x.giao.length > 1 ? ` và ${x.giao.length - 1} chi tiết khác` : ''
    return `đã giao tổ sau ${so(g.shipped)} ${g.name}${them} — đảo phiếu giao trước`
  }
  return null
}

// ── Đường dẫn ───────────────────────────────────────────────────────────────

/**
 * Lối về danh sách Phiếu đã ghi ĐÚNG THÁNG của phiếu — phiếu tháng 10 mà về danh sách
 * tháng này thì không thấy nó đâu. Tháng hiện tại thì đường dẫn trần.
 */
export function dsPhieuHref(date: string, today: string): string {
  if (date.slice(0, 7) === today.slice(0, 7)) return '/thongke/phieu'
  const [y, m] = [Number(date.slice(0, 4)), Number(date.slice(5, 7))]
  const cuoi = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
  return `/thongke/phieu?tu=${date.slice(0, 7)}-01&den=${cuoi > today ? today : cuoi}`
}
