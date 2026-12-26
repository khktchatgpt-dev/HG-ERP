import { PO_SHARED_FIELD_MEANING } from '@/lib/po-fields'
import { sameUnit, type PastedPoLine } from '@/lib/po-paste'
import type { PoTemplate } from '@/lib/po-template'
import {
  HAI_GIA,
  haiGiaPatch,
  lineAmount,
  lineProblem,
  newFreeLine,
  type Line,
  type Num,
} from './po-line'

/**
 * MỘT DÒNG TRÊN TỜ EXCEL → MỘT DÒNG ĐƠN (25/12/2026). Hộp dán dùng hàm này để đối chiếu
 * tiền với tờ, màn đơn dùng đúng hàm này để thêm dòng — số người dùng soát trong hộp
 * phải là số nằm trên đơn.
 */

/** Đơn vị ghi ở tiêu đề giá ("/m3", "/kg") có đúng là đơn vị quy đổi của mẫu không. */
const dungDv = (per: string, dv: string) =>
  per === dv.replace('³', '3').replace('²', '2').toLowerCase()

/** Mẫu có ô vật liệu ĐÚNG NGHĨA vật liệu — mây / sơn / MRO mượn ô này cho việc khác. */
const coOVatLieu = (t: PoTemplate) =>
  !!PO_SHARED_FIELD_MEANING.material_grade?.[t] && !['rattan', 'paint', 'mro'].includes(t)

/** Giá trên tờ tính theo đơn vị mà đơn này không dùng (vd giá /kg cho dòng tính theo Cái). */
export function giaKhacDv(t: PoTemplate, unit: string, p: PastedPoLine): boolean {
  if (!p.pricePer || p.pricePer === 'dvt') return false
  const hai = HAI_GIA[t]
  return !(hai && dungDv(p.pricePer, hai.dv)) && !sameUnit(p.pricePer, unit)
}

export function dongTuDan(t: PoTemplate, base: Line, p: PastedPoLine): Line {
  const hai = HAI_GIA[t]
  const ghi = [p.note, p.grade && !coOVatLieu(t) ? p.grade : null].filter(Boolean)
  const l: Line = {
    ...base,
    qty: p.qty ?? base.qty,
    note: ghi.join(' · ').slice(0, 500) || base.note,
    // Quy cách của tờ thắng danh mục: đó là thứ người mua đang đặt lần này.
    ...(p.spec ? { spec: p.spec.slice(0, 100) } : {}),
    ...(p.grade && coOVatLieu(t) ? { material_grade: p.grade.slice(0, 100) } : {}),
    ...(p.product ? { product_code: p.product.slice(0, 100) } : {}),
    ...(p.forProduct ? { for_product: p.forProduct.slice(0, 200) } : {}),
    ...(p.m3 != null && t === 'wood' ? { m3_per_unit: p.m3 } : {}),
    ...(p.kgm != null && t === 'aluminium' ? { weight_per_m: p.kgm } : {}),
  }
  if (p.price == null) return l
  if (giaKhacDv(t, base.unit, p)) return { ...l, price: '' }
  if (hai && p.pricePer) {
    const theo = dungDv(p.pricePer, hai.dv) ? 'dv2' : 'dvt'
    return { ...l, ...haiGiaPatch(t, theo, p.price as Num) }
  }
  return { ...l, price: p.price }
}

/** Dòng tự gõ giữ tên và ĐVT của tờ. */
export const dongTuDoTuDan = (t: PoTemplate, p: PastedPoLine): Line => {
  const f = newFreeLine()
  return dongTuDan(t, { ...f, name: p.name, unit: p.unit || f.unit }, p)
}

/** Hai số tiền coi như một: tờ hay làm tròn khi hiển thị. */
export const tienKhop = (a: number, b: number, currency: string) =>
  Math.abs(a - b) <= Math.max(currency === 'VND' ? 500 : 0.05, Math.abs(b) * 0.002)

/**
 * Tiền dòng do app tính LỆCH với "Thành tiền" ghi trên tờ — trả số app tính. null = khớp,
 * hoặc chưa so được (tờ không ghi, dòng còn thiếu số).
 */
export function lechTien(
  t: PoTemplate,
  l: Line,
  p: PastedPoLine,
  currency: string,
): number | null {
  if (p.amount == null || lineProblem(t, l)) return null
  const app = lineAmount(t, l)
  return tienKhop(app, p.amount, currency) ? null : app
}
