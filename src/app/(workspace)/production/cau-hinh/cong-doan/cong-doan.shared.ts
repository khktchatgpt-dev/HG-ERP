import type {
  StageConfigPayload,
  StageConfigView,
} from '@/modules/dept/production/stage-config.service'
import {
  CORE_FIELDS,
  CORE_FIELD_LABEL,
  type CoreField,
  type CoreMode,
  type CountLevel,
  type StageMeta,
} from '@/lib/stage-config'

/**
 * Kiểu + hàm thuần dùng chung giữa danh sách (`CongDoanScreen` · `useCongDoan`) và
 * trang một công đoạn (`[code]/*`). Chỉ `import type` từ `@/modules/*` (luật
 * hg/client-server-boundary). Không JSX, không state — có test riêng.
 */

export type ORieng = {
  /** id dòng thật, hoặc null khi vừa thêm trên màn. */
  id: string | null
  field_key: string
  label: string
  kind: 'text' | 'number' | 'select'
  /** Lựa chọn gõ một ô, cách nhau bằng dấu phẩy — tách lúc gửi. */
  options_text: string
  required: boolean
  min_value: string
  max_value: string
}

export type MaLoi = { id: string | null; code: string; label: string }

/** Bản nháp của công đoạn đang sửa — so với bản gốc để biết "đã đổi gì". */
export type BanNhap = {
  code: string
  label: string
  meta: StageMeta
  team_ids: string[]
  fields: ORieng[]
  defect_codes: MaLoi[]
}

export type ThemCongDoan = {
  code: string
  label: string
  count_level: CountLevel
  /** Đứng ngay sau công đoạn này (Q5); null = cuối danh mục. */
  after: string | null
}

/** Tên ngắn của bậc đếm trên màn (bảng, ô chọn) — câu dài dùng `COUNT_LEVEL_LABEL`. */
export const DEM_TEN: Record<CountLevel, string> = {
  part: 'Chi tiết',
  cluster: 'Cụm',
  unit: 'Bộ',
}

/** Bốn tab của danh sách — đếm và lọc bằng CÙNG `trongTab`. */
export const TABS = ['dang', 'chua_to', 'chua_phieu', 'ngung'] as const
export type TabCd = (typeof TABS)[number]
export const TAB_LABEL: Record<TabCd, string> = {
  dang: 'Đang dùng',
  chua_to: 'Chưa có tổ',
  chua_phieu: 'Chưa ghi phiếu nào',
  ngung: 'Ngừng dùng',
}

export function trongTab(
  s: Pick<StageConfigView, 'is_active' | 'team_ids' | 'doc_count'>,
  tab: TabCd,
): boolean {
  if (tab === 'ngung') return !s.is_active
  if (!s.is_active) return false
  if (tab === 'chua_to') return s.team_ids.length === 0
  if (tab === 'chua_phieu') return s.doc_count === 0
  return true
}

/** Ngữ cảnh danh sách (khối `them-cong-doan` nhận `d` này). */
export type CongDoanCtx = {
  data: StageConfigPayload
  stages: StageConfigView[]
  tab: TabCd
  setTab: (t: TabCd) => void
  /** Công đoạn đang chọn — đích của ↑ ↓ và "Mở …". */
  chon: StageConfigView | null
  chonCongDoan: (code: string) => void
  busy: boolean
  loi: string | null
  /** Thông báo tại chỗ sau khi ghi (không toast). */
  thongBao: string | null
  them: ThemCongDoan | null
  moThem: () => void
  dongThem: () => void
  doiThem: (patch: Partial<ThemCongDoan>) => void
  taoCongDoan: () => Promise<void>
  /** Vì sao thứ tự khi thêm công đoạn (bản nháp `them`) không dùng được; null = được. */
  themWhy: string | null
  /** Vì sao không nhích công đoạn lên (-1) / xuống (1) được; null = nhích được. */
  lyDoNhich: (code: string, huong: -1 | 1) => string | null
  /** Nút ↑ ↓ — ghi thứ tự mới ngay. */
  nhich: (code: string, huong: -1 | 1) => Promise<void>
}

export function fromView(v: StageConfigView): BanNhap {
  return {
    code: v.code,
    label: v.label,
    meta: {
      count_level: v.meta.count_level,
      core: { ...v.meta.core },
      input_from: v.meta.input_from,
      dm_ns: v.meta.dm_ns,
      ap_cho: v.meta.ap_cho ?? null,
    },
    team_ids: [...v.team_ids],
    fields: v.fields.map((f) => ({
      id: f.id,
      field_key: f.field_key,
      label: f.label,
      kind: f.kind,
      options_text: (f.options ?? []).join(', '),
      required: f.required,
      min_value: f.min_value == null ? '' : String(f.min_value),
      max_value: f.max_value == null ? '' : String(f.max_value),
    })),
    defect_codes: v.defect_codes.map((d) => ({ id: d.id, code: d.code, label: d.label })),
  }
}

/** Khoá/mã tự sinh từ nhãn: "Loại máy hàn" → "loai_may_han". */
export function toKey(label: string): string {
  return label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50)
}

/** "Đứng sau" ở trang công đoạn: '' = đầu danh mục, còn lại là mã công đoạn đứng ngay trước. */
export const DAU = ''

/** Thứ tự mã nếu công đoạn `code` đứng ngay sau `sau` (giữ chỗ các công đoạn khác). */
export function thuTuMoi(codes: readonly string[], code: string, sau: string): string[] {
  const khac = codes.filter((c) => c !== code)
  if (sau === DAU) return [code, ...khac]
  const i = khac.indexOf(sau)
  return i < 0 ? [...khac, code] : [...khac.slice(0, i + 1), code, ...khac.slice(i + 1)]
}

/* ── Ô TRÊN PHIẾU (Q4): một lưới cho ô lõi + ô riêng, Hiện / Bắt buộc là hai ô tick ── */

/** Tick "Hiện" của một ô lõi: tắt = ẩn (bỏ luôn bắt buộc); bật = hiện, giữ bắt buộc nếu có. */
export function doiHien(mode: CoreMode, hien: boolean): CoreMode {
  if (!hien) return 'off'
  return mode === 'off' ? 'on' : mode
}

/** Tick "Bắt buộc": bật = bắt buộc (kéo theo hiện); tắt = còn hiện, không bắt buộc. */
export function doiBatBuoc(mode: CoreMode, batBuoc: boolean): CoreMode {
  if (batBuoc) return 'required'
  return mode === 'required' ? 'on' : mode
}

/**
 * Số ô trên phiếu ghi sổ — SL đạt (luôn hiện, luôn bắt buộc) + ô lõi đang hiện + ô
 * riêng. Danh sách (cột "Ô phiếu"), dải trường và tiêu đề gập của trang công đoạn
 * đếm bằng hàm này — một con số, ba chỗ bày.
 */
export function demOPhieu(
  core: StageMeta['core'],
  fields: readonly { required: boolean }[],
): { hien: number; batBuoc: number } {
  let hien = 1
  let batBuoc = 1
  for (const f of CORE_FIELDS) {
    if (core[f] !== 'off') hien++
    if (core[f] === 'required') batBuoc++
  }
  return {
    hien: hien + fields.length,
    batBuoc: batBuoc + fields.filter((f) => f.required).length,
  }
}

/* ── ĐÃ ĐỔI GÌ: nút "Lưu · N thay đổi" đếm bằng danh sách này; ô có khoá trong danh
   sách thì tô nền (`.chg`) ── */

export type ThayDoi = {
  /** Khoá ô để tô: `ten` `sau` `dem` `vao` `dm` `ap` `core:<f>:hien|bb` `f:<id>` `fnew:<i>` `to:<id>` `loi:<id>` `loinew:<i>`. */
  k: string
  txt: string
}

const giongMang = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((x, i) => x === b[i])

export function thayDoi(
  goc: BanNhap,
  nhap: BanNhap,
  thuTu: { goc: string; moi: string },
  ten: { to: (id: string) => string },
): ThayDoi[] {
  const out: ThayDoi[] = []
  if (nhap.label !== goc.label) out.push({ k: 'ten', txt: 'Tên' })
  if (thuTu.moi !== thuTu.goc) out.push({ k: 'sau', txt: 'Đứng sau' })
  const a = goc.meta
  const b = nhap.meta
  if (a.count_level !== b.count_level) out.push({ k: 'dem', txt: 'Đếm bằng' })
  if ((a.input_from ?? null) !== (b.input_from ?? null))
    out.push({ k: 'vao', txt: 'Nhận hàng từ' })
  if ((a.dm_ns ?? null) !== (b.dm_ns ?? null))
    out.push({ k: 'dm', txt: 'Định mức năng suất' })
  if (
    !giongMang(a.ap_cho ?? [], b.ap_cho ?? []) ||
    (a.ap_cho == null) !== (b.ap_cho == null)
  )
    out.push({ k: 'ap', txt: 'Áp cho' })

  for (const f of CORE_FIELDS as readonly CoreField[]) {
    const ten = CORE_FIELD_LABEL[f]
    if ((a.core[f] !== 'off') !== (b.core[f] !== 'off'))
      out.push({
        k: `core:${f}:hien`,
        txt: `${b.core[f] === 'off' ? 'Ẩn' : 'Hiện'} ô ${ten}`,
      })
    else if ((a.core[f] === 'required') !== (b.core[f] === 'required'))
      out.push({ k: `core:${f}:bb`, txt: `Bắt buộc ô ${ten}` })
  }

  for (const id of nhap.team_ids)
    if (!goc.team_ids.includes(id)) out.push({ k: `to:${id}`, txt: `Thêm ${ten.to(id)}` })
  for (const id of goc.team_ids)
    if (!nhap.team_ids.includes(id)) out.push({ k: `to:${id}`, txt: `Bỏ ${ten.to(id)}` })

  const fGoc = new Map(goc.fields.map((f) => [f.id, f]))
  nhap.fields.forEach((f, i) => {
    if (f.id === null) {
      out.push({ k: `fnew:${i}`, txt: `Thêm ô ${f.label || 'mới'}` })
      return
    }
    const g = fGoc.get(f.id)
    if (!g) return
    if (g.required !== f.required)
      out.push({ k: `f:${f.id}:bb`, txt: `Bắt buộc ô ${f.label}` })
    if (
      g.label !== f.label ||
      g.kind !== f.kind ||
      g.options_text !== f.options_text ||
      g.min_value !== f.min_value ||
      g.max_value !== f.max_value
    )
      out.push({ k: `f:${f.id}`, txt: `Sửa ô ${f.label}` })
  })
  const fCon = new Set(nhap.fields.map((f) => f.id))
  for (const g of goc.fields)
    if (!fCon.has(g.id)) out.push({ k: `fbo:${g.id}`, txt: `Bỏ ô ${g.label}` })

  const lGoc = new Map(goc.defect_codes.map((d) => [d.id, d]))
  nhap.defect_codes.forEach((d, i) => {
    if (d.id === null)
      out.push({ k: `loinew:${i}`, txt: `Thêm mã lỗi ${d.label || 'mới'}` })
    else if (lGoc.get(d.id) && lGoc.get(d.id)!.label !== d.label)
      out.push({ k: `loi:${d.id}`, txt: `Sửa mã lỗi ${d.label}` })
  })
  const lCon = new Set(nhap.defect_codes.map((d) => d.id))
  for (const g of goc.defect_codes)
    if (!lCon.has(g.id)) out.push({ k: `loibo:${g.id}`, txt: `Bỏ mã lỗi ${g.label}` })
  return out
}

/**
 * Vì sao bản nháp chưa lưu được (null = được) — câu đứng cạnh nút Lưu. Luật thứ tự
 * (`lyDoThuTu`) truyền vào từ hook vì cần cả danh mục.
 */
export function lyDoChuaLuu(nhap: BanNhap): string | null {
  if (nhap.label.trim() === '') return 'Tên công đoạn đang trống'
  const khoa = new Set<string>()
  for (const f of nhap.fields) {
    if (f.label.trim() === '') return 'Có ô riêng chưa đặt tên'
    if (f.field_key === '') return `Ô "${f.label}" chưa sinh được khoá — đặt tên có chữ`
    if (khoa.has(f.field_key)) return `Hai ô riêng trùng tên "${f.label}"`
    khoa.add(f.field_key)
    if (f.kind === 'select' && f.options_text.trim() === '')
      return `Ô "${f.label}" kiểu Chọn chưa có lựa chọn`
  }
  const ma = new Set<string>()
  for (const d of nhap.defect_codes) {
    if (d.label.trim() === '') return 'Có mã lỗi chưa đặt tên'
    if (ma.has(d.code)) return `Hai mã lỗi trùng tên "${d.label}"`
    ma.add(d.code)
  }
  return null
}
