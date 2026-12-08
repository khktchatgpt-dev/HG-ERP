/**
 * PHIẾU ĐÃ GHI — phần tính THUẦN của màn `/thongke/phieu` (bản vẽ duyệt 08/12/2026
 * https://claude.ai/artifact/WufCimq4WxjUSDFPrzMqUX, Artboard B). Dùng chung cho
 * service (gom dòng sổ thành phiếu), màn (lọc · đếm tab · gom ngày · chân tổng) và
 * file Excel — MỘT hàm lọc cho cả ba, nên số trên tab, số dòng bảng bày và số dòng
 * file tải về là một.
 *
 * Màn trả lời: "phiếu nào đã ghi, ai ghi, phiếu nào cần sửa?" — một phiếu một hàng,
 * tìm được qua nhiều ngày (bốn nơi xem phiếu cũ không nơi nào làm được việc này).
 */
import { normalizeSearch, searchTokens } from './search-text'
import { COUNT_LEVEL_LABEL, COUNT_LEVELS, type CountLevel } from './stage-config'

/** Một phiếu = một hàng của bảng. */
export type PdgRow = {
  id: string
  doc_no: string
  /** Ngày sổ của phiếu (yyyy-mm-dd) — không phải ngày gõ. */
  date: string
  created_at: string
  lsx_id: string
  lsx_code: string
  stage: string
  team_id: string | null
  team_name: string | null
  actor_id: string | null
  actor_name: string | null
  /** Giờ công đầu phiếu (số CN × giờ/người); null = chưa khai. */
  labor_hours: number | null
  /** Phiếu nạp bù từ sổ Excel — không có giờ công theo thiết kế, không tính "thiếu". */
  nhap_bu: boolean
  n_lines: number
  /** Σ Đạt của các dòng — đơn vị theo bậc đếm của công đoạn. */
  qty: number
  /** Σ phế. */
  defect: number
  /** Σ sửa lại (hỏng cứu được). */
  rework: number
  /** Σ kg; null = không dòng nào có kg. */
  kg: number | null
  /** Mã hàng + tên chi tiết của DÒNG ĐẦU phiếu (cột "Mã hàng · chi tiết"). */
  first_code: string | null
  first_name: string | null
  /** Chuỗi tìm đã bỏ dấu + hạ thường: số phiếu, lệnh, MỌI mã hàng và tên chi tiết / cụm. */
  tim: string
  /** Đã có ít nhất một dòng bị sửa số (nhật ký 0308). */
  edited: boolean
}

export type PdgDocIn = {
  id: string
  doc_no: string
  entry_date: string
  created_at: string
  production_order_id: string
  lsx_code: string | null
  stage: string
  team_department_id: string | null
  team_name: string | null
  created_by: string | null
  created_by_name: string | null
  labor_hours: number | null
  nhap_bu: boolean
}

export type PdgLineIn = {
  id: string
  doc_id: string | null
  qty: number
  kg: number | null
  defect_qty: number
  rework_qty: number
  created_at: string
  component_name: string | null
  component_cluster: string | null
  /** Thứ tự trong Bảng chi tiết — phá thế hoà khi các dòng cùng giờ ghi. */
  component_sort: number | null
  product_code: string | null
}

const lamTron = (n: number) => Math.round(n * 1000) / 1000

/**
 * Gom dòng sổ thành phiếu. Phiếu không dòng nào vẫn ra một hàng (0 dòng) — để người
 * xem thấy và mở ra xoá, không âm thầm biến mất. Xếp: ngày sổ mới trước, cùng ngày
 * thì phiếu ghi sau đứng trên.
 */
export function gomPhieu(
  docs: PdgDocIn[],
  lines: PdgLineIn[],
  editedEntryIds: ReadonlySet<string>,
  /** Phiếu có lượt sửa ở trang phiếu (0312) — sửa đầu phiếu, xoá dòng cũng là "đã sửa". */
  editedDocIds: ReadonlySet<string> = new Set(),
): PdgRow[] {
  const theoPhieu = new Map<string, PdgLineIn[]>()
  for (const l of lines) {
    if (!l.doc_id) continue
    const ds = theoPhieu.get(l.doc_id)
    if (ds) ds.push(l)
    else theoPhieu.set(l.doc_id, [l])
  }
  const rows = docs.map((d): PdgRow => {
    const ls = (theoPhieu.get(d.id) ?? [])
      .slice()
      .sort(
        (a, b) =>
          a.created_at.localeCompare(b.created_at) ||
          (a.component_sort ?? 1e9) - (b.component_sort ?? 1e9) ||
          a.id.localeCompare(b.id),
      )
    const coKg = ls.some((l) => l.kg != null)
    const chu = new Set<string>([d.doc_no, d.lsx_code ?? ''])
    for (const l of ls) {
      if (l.product_code) chu.add(l.product_code)
      if (l.component_name) chu.add(l.component_name)
      if (l.component_cluster) chu.add(l.component_cluster)
    }
    return {
      id: d.id,
      doc_no: d.doc_no,
      date: d.entry_date,
      created_at: d.created_at,
      lsx_id: d.production_order_id,
      lsx_code: d.lsx_code ?? '?',
      stage: d.stage,
      team_id: d.team_department_id,
      team_name: d.team_name,
      actor_id: d.created_by,
      actor_name: d.created_by_name,
      labor_hours: d.labor_hours,
      nhap_bu: d.nhap_bu,
      n_lines: ls.length,
      qty: lamTron(ls.reduce((a, l) => a + l.qty, 0)),
      defect: lamTron(ls.reduce((a, l) => a + l.defect_qty, 0)),
      rework: lamTron(ls.reduce((a, l) => a + l.rework_qty, 0)),
      kg: coKg ? lamTron(ls.reduce((a, l) => a + (l.kg ?? 0), 0)) : null,
      first_code: ls[0]?.product_code ?? null,
      first_name: ls[0]?.component_name ?? null,
      tim: normalizeSearch([...chu].filter(Boolean).join(' ')),
      edited: editedDocIds.has(d.id) || ls.some((l) => editedEntryIds.has(l.id)),
    }
  })
  return rows.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      b.created_at.localeCompare(a.created_at) ||
      b.doc_no.localeCompare(a.doc_no),
  )
}

// ── Lọc ─────────────────────────────────────────────────────────────────────

/** Khoá của tổ trong bộ lọc — phiếu không gắn tổ gom về một khoá riêng. */
export const KHONG_TO = '-'
export const khoaTo = (r: Pick<PdgRow, 'team_id'>) => r.team_id ?? KHONG_TO
export const khoaNguoi = (r: Pick<PdgRow, 'actor_id'>) => r.actor_id ?? KHONG_TO

export type PdgLoc = {
  lsx: string | null
  stage: string | null
  team: string | null
  actor: string | null
  tim: string
}
export const LOC_RONG: PdgLoc = {
  lsx: null,
  stage: null,
  team: null,
  actor: null,
  tim: '',
}
export const dangLoc = (l: PdgLoc) =>
  !!(l.lsx || l.stage || l.team || l.actor || l.tim.trim())

/** Lọc theo lệnh · công đoạn · tổ · người ghi · ô tìm (CHƯA áp tab). */
export function locPhieu(rows: PdgRow[], loc: PdgLoc): PdgRow[] {
  const toks = searchTokens(loc.tim, 8)
  return rows.filter(
    (r) =>
      (!loc.lsx || r.lsx_id === loc.lsx) &&
      (!loc.stage || r.stage === loc.stage) &&
      (!loc.team || khoaTo(r) === loc.team) &&
      (!loc.actor || khoaNguoi(r) === loc.actor) &&
      toks.every((t) => r.tim.includes(t)),
  )
}

export type PdgTab = 'all' | 'thieu_gio' | 'loi' | 'da_sua'

/** Thiếu giờ công: phiếu thống kê tự gõ mà chưa khai. Phiếu nạp bù được miễn. */
export const thieuGio = (r: PdgRow) => r.labor_hours == null && !r.nhap_bu
export const coLoi = (r: PdgRow) => r.defect + r.rework > 0

/** Bốn tab — số trên tab và dòng bảng bày dùng CHUNG vị từ này. */
export const PDG_TABS: { key: PdgTab; label: string; test: (r: PdgRow) => boolean }[] = [
  { key: 'all', label: 'Tất cả', test: () => true },
  { key: 'thieu_gio', label: 'Thiếu giờ công', test: thieuGio },
  { key: 'loi', label: 'Có lỗi / sửa lại', test: coLoi },
  { key: 'da_sua', label: 'Đã sửa', test: (r) => r.edited },
]
export const laTab = (v: unknown): v is PdgTab => PDG_TABS.some((t) => t.key === v)

export function demTab(rows: PdgRow[]): Record<PdgTab, number> {
  const out = { all: 0, thieu_gio: 0, loi: 0, da_sua: 0 }
  for (const t of PDG_TABS) out[t.key] = rows.filter(t.test).length
  return out
}
export function theoTab(rows: PdgRow[], tab: PdgTab): PdgRow[] {
  const t = PDG_TABS.find((x) => x.key === tab) ?? PDG_TABS[0]
  return rows.filter(t.test)
}

// ── Gom ngày + chân tổng ────────────────────────────────────────────────────

export type PdgNhom = { date: string; rows: PdgRow[]; n_lines: number }

/** Gom theo ngày sổ, giữ nguyên thứ tự đầu vào (đã xếp mới trước). */
export function gomNgay(rows: PdgRow[]): PdgNhom[] {
  const out: PdgNhom[] = []
  for (const r of rows) {
    const cuoi = out[out.length - 1]
    if (cuoi && cuoi.date === r.date) {
      cuoi.rows.push(r)
      cuoi.n_lines += r.n_lines
    } else out.push({ date: r.date, rows: [r], n_lines: r.n_lines })
  }
  return out
}

export type PdgTong = {
  n: number
  lines: number
  /** Σ Đạt — null khi các phiếu KHÁC bậc đếm (chi tiết / cụm / bộ không cộng dọc). */
  qty: number | null
  /** Vì sao Đạt không cộng (null = cộng được). */
  qty_note: string | null
  /** Σ phế + sửa lại. */
  loi: number
  kg: number | null
  thieu_gio: number
  /** Σ giờ công của các phiếu đã khai. */
  gio: number
}

/**
 * Chân tổng của các phiếu đang bày. `levelOf` / `labelOf` do nơi gọi đưa vào (cấu
 * hình công đoạn) để lib không tự đoán bậc đếm.
 */
export function tongPhieu(
  rows: PdgRow[],
  levelOf: (stage: string) => CountLevel,
  labelOf: (stage: string) => string,
): PdgTong {
  // Xếp theo bậc đếm (chi tiết → cụm → bộ) để câu chú không đổi theo thứ tự phiếu.
  const bac = (l: CountLevel) => COUNT_LEVELS.indexOf(l)
  const stages = [...new Set(rows.map((r) => r.stage))].sort(
    (a, b) => bac(levelOf(a)) - bac(levelOf(b)),
  )
  const levels = [...new Set(stages.map(levelOf))]
  const cong = levels.length <= 1
  let qty_note: string | null = null
  if (!cong) {
    qty_note =
      stages.length <= 3
        ? `${stages.map((s) => `${labelOf(s)} đếm ${COUNT_LEVEL_LABEL[levelOf(s)]}`).join(', ')} nên Đạt không cộng`
        : `có cả ${levels.map((l) => COUNT_LEVEL_LABEL[l]).join(', ')} nên Đạt không cộng`
  }
  const coKg = rows.some((r) => r.kg != null)
  return {
    n: rows.length,
    lines: rows.reduce((a, r) => a + r.n_lines, 0),
    qty: cong ? lamTron(rows.reduce((a, r) => a + r.qty, 0)) : null,
    qty_note,
    loi: lamTron(rows.reduce((a, r) => a + r.defect + r.rework, 0)),
    kg: coKg ? lamTron(rows.reduce((a, r) => a + (r.kg ?? 0), 0)) : null,
    thieu_gio: rows.filter(thieuGio).length,
    gio: lamTron(rows.reduce((a, r) => a + (r.labor_hours ?? 0), 0)),
  }
}

// ── Lựa chọn của bộ lọc ─────────────────────────────────────────────────────

export type PdgChon = { id: string; label: string }

/**
 * Bốn danh sách chọn, rút từ CHÍNH các phiếu của kỳ (không bày lệnh / tổ không có
 * phiếu nào). Không kèm số đếm: số đó chỉ đúng khi ba ô lọc kia để trống. `stageOrder`
 * = thứ tự lộ trình.
 */
export function luaChon(
  rows: PdgRow[],
  labelOf: (stage: string) => string,
  stageOrder: string[],
): { lsx: PdgChon[]; stage: PdgChon[]; team: PdgChon[]; actor: PdgChon[] } {
  const gom = (key: (r: PdgRow) => string, label: (r: PdgRow) => string) => {
    const m = new Map<string, PdgChon>()
    for (const r of rows) {
      const k = key(r)
      if (!m.has(k)) m.set(k, { id: k, label: label(r) })
    }
    return [...m.values()]
  }
  const vi = (a: PdgChon, b: PdgChon) => a.label.localeCompare(b.label, 'vi')
  const thuTu = (s: string) => {
    const i = stageOrder.indexOf(s)
    return i < 0 ? 999 : i
  }
  return {
    lsx: gom(
      (r) => r.lsx_id,
      (r) => r.lsx_code,
    ).sort(vi),
    stage: gom(
      (r) => r.stage,
      (r) => labelOf(r.stage),
    ).sort((a, b) => thuTu(a.id) - thuTu(b.id)),
    team: gom(khoaTo, (r) => r.team_name ?? 'Chưa gắn tổ').sort(vi),
    actor: gom(khoaNguoi, (r) => r.actor_name ?? 'Không rõ').sort(vi),
  }
}

// ── Kỳ xem ──────────────────────────────────────────────────────────────────

const ISO = /^\d{4}-\d{2}-\d{2}$/
/** Trần của một kỳ — tháng nhiều nhất từng có 322 phiếu, 92 ngày vẫn là một vùng cuộn. */
export const KY_TOI_DA = 92

const congNgay = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const ngayThat = (v: unknown): v is string =>
  typeof v === 'string' && ISO.test(v) && congNgay(v, 0) === v

/**
 * Kỳ xem từ tham số URL. Mặc định = từ mùng 1 tháng này tới hôm nay. Ngày sai dạng
 * / chưa tới / ngược thì kéo về giá trị hợp lệ gần nhất; dài quá trần thì cắt đầu.
 */
export function kyXem(
  q: { tu?: string | null; den?: string | null },
  today: string,
): { tu: string; den: string; cat: boolean } {
  const den = ngayThat(q.den) && q.den <= today ? q.den : today
  let tu = ngayThat(q.tu) ? q.tu : `${den.slice(0, 7)}-01`
  if (tu > den) tu = den
  const sanTu = congNgay(den, -(KY_TOI_DA - 1))
  const cat = tu < sanTu
  if (cat) tu = sanTu
  return { tu, den, cat }
}

/**
 * Kỳ đang xem trùng nút kỳ nhanh nào (để tô "đang chọn"). Mùng 1 thì "Hôm nay" và
 * "Tháng này" là một kỳ — cả hai cùng sáng. `thang_nay` cũng là kỳ MẶC ĐỊNH của màn.
 */
export function kyNhanh(
  tu: string,
  den: string,
  today: string,
): { hom_nay: boolean; thang_nay: boolean } {
  return {
    hom_nay: tu === today && den === today,
    thang_nay: den === today && tu === `${today.slice(0, 7)}-01`,
  }
}

/**
 * Đường mở MỘT phiếu — trang phiếu `/thongke/phieu/<số>` (Bước 4, 08/12/2026). Mọi màn
 * dẫn tới một phiếu (danh sách, Hồ sơ lệnh, Ghi sản lượng, Sổ công đoạn, Báo cáo) gọi
 * hàm này, không tự ghép đường dẫn.
 */
export const phieuHref = (docNo: string) => `/thongke/phieu/${encodeURIComponent(docNo)}`

/**
 * Đường mở các phiếu của MỘT NGÀY trong danh sách Phiếu đã ghi — thay các lối cũ
 * sang "Sổ theo ngày" (`?date=`). Lọc thêm tổ / công đoạn nếu có.
 */
export function phieuNgayHref(
  date: string,
  loc: { to?: string | null; cd?: string | null } = {},
): string {
  const q = new URLSearchParams({ tu: date, den: date })
  if (loc.to) q.set('to', loc.to)
  if (loc.cd) q.set('cd', loc.cd)
  return `/thongke/phieu?${q}`
}

/** Tên người ghi rút gọn cho cột hẹp: họ tên ≥ 4 chữ lấy hai chữ cuối ("Kim Loan"). */
export function tenNgan(name: string | null): string {
  if (!name) return '—'
  const ps = name.trim().split(/\s+/)
  return ps.length >= 4 ? ps.slice(-2).join(' ') : ps.join(' ')
}
