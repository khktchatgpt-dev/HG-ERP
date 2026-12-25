import {
  PO_PRINT_QTY_LABEL,
  PO_FIELDS,
  PO_PRINT_ORDER,
  poField,
  laCotTuTao,
  PO_EXTRA_FIELDS,
  type PoField,
} from './po-fields'
import type { PoTemplate } from './po-template'

/**
 * MẪU ĐƠN MUA PHÒNG CUNG ỨNG TỰ SỬA (0333, 26/12/2026) — phần thuần.
 *
 * Mẫu gồm hai thứ: CÁCH TÍNH TIỀN (`base_template`, ở code — kho và công nợ dựa vào)
 * và BỘ CỘT (dữ liệu). Bộ cột là danh sách khoá theo thứ tự in, kèm tên cột nếu đổi.
 * `null` = bộ cột gốc `PO_PRINT_ORDER`.
 */
/** `kind` chỉ có ở cột phòng tự tạo (khoá `u_…`, 0334). */
export type FormCol = { key: string; label?: string; kind?: 'text' | 'number' }

export type PoForm = {
  id: string
  base_template: PoTemplate
  name: string
  is_base: boolean
  columns: FormCol[]
}

/** Mẫu đang gắn trên một đơn: `id` null = mẫu có sẵn; `cols` null = bộ cột gốc. */
export type MauGan = { id: string | null; name: string; cols: FormCol[] | null }

export const FORM_LABEL_MAX = 60
/** Trần cột tự tạo mỗi mẫu — quá số này thì tờ A4 ngang không còn đọc được. */
export const COT_TU_TAO_MAX = 8

/** Cột luôn phải có — thiếu là NCC không đọc được đơn hoặc khối tổng mất chỗ đứng. */
const BAT_BUOC = ['@name', '@unit', '@qty', '@price', '@amount']

export const cotBatBuoc = (t: PoTemplate): string[] =>
  t === 'aluminium' || t === 'metal_kg' ? [...BAT_BUOC, 'kgtotal'] : BAT_BUOC

const NHAN_CO_DINH: Record<string, string> = {
  '@stt': 'STT',
  '@code': 'Mã vật tư',
  '@name': 'Tên sản phẩm / vật tư',
  '@unit': 'ĐVT',
  '@price': 'Đơn giá',
  '@amount': 'Thành tiền',
  '@note': 'Ghi chú',
}

/** Tên gốc của một cột (khi người dùng chưa đổi tên). */
export function nhanGoc(t: PoTemplate, key: string): string {
  if (key === '@qty') return PO_PRINT_QTY_LABEL[t]
  if (NHAN_CO_DINH[key]) return NHAN_CO_DINH[key]
  const f = poField(t, key)
  return f ? (f.printLabel ?? f.label) : key
}

export const cotGoc = (t: PoTemplate): FormCol[] =>
  PO_PRINT_ORDER[t].map((key) => ({ key }))

/**
 * Mọi cột dùng được ở một mẫu: cột cố định + cột của mẫu + cột chung mà mẫu chưa có
 * (cùng ô dữ liệu thì không bày hai lần). Tồn kho là số nội bộ; "Tính theo" đã nằm
 * trong ô đơn giá — hai thứ đó không cho in.
 */
export function cotDungDuoc(t: PoTemplate): string[] {
  const rieng = PO_FIELDS[t].filter((f) => f.kind !== 'cartonBasis' && f.key !== 'onhand')
  const daCo = new Set(PO_FIELDS[t].map((f) => f.field))
  return [
    '@stt',
    '@code',
    '@name',
    ...rieng.map((f) => f.key),
    ...PO_EXTRA_FIELDS.filter((f) => !daCo.has(f.field)).map((f) => f.key),
    '@unit',
    '@qty',
    '@price',
    '@amount',
    '@note',
  ]
}

/** So tên cột: bỏ khoảng trắng thừa, không phân biệt hoa thường. */
export const tenSoSanh = (s: string): string =>
  s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi')

/** Cột tự tạo của mọi mẫu, mỗi khoá một lần — để mẫu khác dùng lại đúng cột đó. */
export function cotTuTaoDaCo(ds: readonly (readonly FormCol[])[]): FormCol[] {
  const out = new Map<string, FormCol>()
  const ten = new Set<string>()
  for (const c of ds.flat()) {
    const n = c.label?.trim()
    if (!laCotTuTao(c.key) || !n || out.has(c.key) || ten.has(tenSoSanh(n))) continue
    out.set(c.key, c)
    ten.add(tenSoSanh(n))
  }
  return [...out.values()]
}

/** Lỗi đầu tiên của bộ cột, hoặc null. Dùng chung màn sửa và máy chủ. */
export function loiBoCot(t: PoTemplate, cols: readonly FormCol[]): string | null {
  const keys = cols.map((c) => c.key)
  const duoc = new Set(cotDungDuoc(t))
  const la = keys.find((k) => !duoc.has(k) && !laCotTuTao(k))
  if (la) return `Mẫu này không có cột "${la}"`
  if (new Set(keys).size !== keys.length) return 'Có cột bị lặp hai lần'
  const tuTao = cols.filter((c) => laCotTuTao(c.key))
  if (tuTao.length > COT_TU_TAO_MAX) return `Mỗi mẫu tối đa ${COT_TU_TAO_MAX} cột tự tạo`
  if (tuTao.some((c) => !c.label?.trim())) return 'Có cột tự tạo chưa đặt tên'
  const ten = cols.map((c) => tenSoSanh(c.label?.trim() || nhanGoc(t, c.key)))
  const trung = tuTao.find((c) => ten.filter((x) => x === tenSoSanh(c.label!)).length > 1)
  if (trung) return `Có hai cột cùng tên "${trung.label!.trim()}"`
  const thieu = cotBatBuoc(t).find((k) => !keys.includes(k))
  if (thieu) return `Thiếu cột bắt buộc "${nhanGoc(t, thieu)}"`
  const vt = (k: string) => keys.indexOf(k)
  if (vt('@stt') > 0) return 'Cột STT phải đứng đầu'
  if (vt('@name') > vt('@qty')) return 'Cột tên hàng phải đứng trước cột số lượng'
  if (vt('@qty') > vt('@price')) return 'Cột số lượng phải đứng trước cột đơn giá'
  if (vt('@price') > vt('@amount')) return 'Cột đơn giá phải đứng trước cột thành tiền'
  if (cols.some((c) => (c.label ?? '').trim().length > FORM_LABEL_MAX))
    return `Tên cột tối đa ${FORM_LABEL_MAX} ký tự`
  return null
}

/** Bỏ tên trống / trùng tên gốc, cắt khoảng trắng — dạng lưu vào DB. */
export function gonBoCot(t: PoTemplate, cols: readonly FormCol[]): FormCol[] {
  return cols.map(({ key, label, kind }) => {
    const n = label?.trim()
    if (laCotTuTao(key)) return { key, label: n ?? '', kind: kind ?? 'text' }
    return n && n !== nhanGoc(t, key) ? { key, label: n } : { key }
  })
}

export const laCotGoc = (t: PoTemplate, cols: readonly FormCol[]): boolean =>
  JSON.stringify(gonBoCot(t, cols)) === JSON.stringify(cotGoc(t))

/** Nhãn in của cột: cột tiền giữ phần đơn vị "(VND/kg)" sau tên người dùng đặt. */
export function nhanIn(
  cols: readonly FormCol[] | null | undefined,
  key: string,
  goc: string,
): string {
  const n = cols?.find((c) => c.key === key)?.label?.trim()
  if (!n) return goc
  return key === '@price' || key === '@amount'
    ? n + (goc.match(/ \([^)]*\)$/)?.[0] ?? '')
    : n
}

/**
 * Ô NHẬP trên màn soạn đơn: ô của các cột trong mẫu theo đúng thứ tự (`hien`), rồi ô
 * của cách tính tiền không nằm trong bộ cột (`an`) — luôn còn ở Chi tiết dòng, vì bỏ
 * cột trên giấy không có nghĩa là thôi cần số để tính.
 */
export function oNhapTheoMau(
  t: PoTemplate,
  cols: readonly FormCol[] | null | undefined,
): { hien: PoField[]; an: PoField[] } {
  const goc = PO_FIELDS[t].filter((f) => !f.editHidden)
  if (!cols) return { hien: goc, an: [] }
  const hien = cols.flatMap((c) => {
    const f = c.key.startsWith('@') ? undefined : poField(t, c.key, cols)
    return f && !f.editHidden ? [{ ...f, label: c.label?.trim() || f.label }] : []
  })
  const co = new Set(hien.map((f) => f.key))
  return { hien, an: goc.filter((f) => !co.has(f.key)) }
}

/** Mẫu gắn lên đơn khi chọn mẫu có sẵn `t` hoặc mẫu tự đặt `f`. */
export function ganMau(
  t: PoTemplate,
  tenGoc: string,
  forms: readonly PoForm[],
  id: string | null,
): MauGan {
  const f = id
    ? forms.find((x) => x.id === id && !x.is_base && x.base_template === t)
    : forms.find((x) => x.is_base && x.base_template === t)
  return f
    ? { id: f.is_base ? null : f.id, name: f.is_base ? tenGoc : f.name, cols: f.columns }
    : { id: null, name: tenGoc, cols: null }
}
