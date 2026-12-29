import { O_CHU_VE_DU, type AdjChange, type AdjPlan } from '@/lib/po-adjust'
import { fmtSoVn, giaTriO, laCotTuTao, type PoField } from '@/lib/po-fields'
import { poTemplateMeta } from '@/lib/po-template'
import type { Line } from '../_lib/po-line'
import type { PoHeader } from '../_lib/po-draft'
import { dmy } from './don-chung-tu.shared'

/**
 * SO BẢN ĐANG SỬA VỚI BẢN ĐANG CHẠY (sửa đơn đã duyệt, 29/12/2026) — một chỗ cho ô tô
 * vàng trên lưới, danh sách ở khung bên phải và câu "N thay đổi chưa lưu". Tiền và luật
 * chặn KHÔNG tính ở đây: vẫn là `planAdjustment`.
 */

const chu = (v: unknown) => {
  if (v == null || v === '') return 'trống'
  return typeof v === 'number' ? fmtSoVn(v) : String(v)
}
const bang = (a: unknown, b: unknown) => (a ?? '') === (b ?? '')

/** Phần của dòng mà ô `f` ghi vào. */
const phan = (f: PoField, l: Line): unknown[] => {
  if (f.kind === 'inner') return [l.inner_l_mm, l.inner_w_mm, l.inner_h_mm]
  if (f.kind === 'unit2') return [l.unit2_per_unit, l.unit2_label]
  if (f.kind === 'cartonBasis') return [l.carton_basis]
  if (f.kind === 'calc') return [l.qty2_manual]
  if (f.kind === 'm3sheet') return []
  return [giaTriO(f, l)]
}

/** Ô thông số `f` đã khác bản đang chạy chưa. */
export const khacO = (f: PoField, l: Line, goc: Line) => {
  const b = phan(f, goc)
  return phan(f, l).some((x, i) => !bang(x, b[i]))
}

/** Ô chữ của mẫu còn sửa được khi đơn đã về đủ — cùng danh sách máy chủ ghi. */
export const laOChu = (f: PoField) =>
  f.kind === 'text' &&
  (laCotTuTao(f.key) || (O_CHU_VE_DU as readonly string[]).includes(f.field ?? ''))

/** Cột chữ / số mà mọi dòng đều bỏ trống. */
export const oTrong = (f: PoField, lines: Line[]) =>
  (f.kind === 'text' || f.kind === 'number') &&
  lines.every((l) => (giaTriO(f, l) ?? '') === '')

const nguyen = (l: Line, goc: Line | undefined) =>
  !!goc && JSON.stringify(l) === JSON.stringify(goc)

/**
 * Thay đổi dòng hàng do NGƯỜI sửa. Vài mẫu đơn cũ (kính, bao bì) lưu ô ẩn khác giá trị
 * mặc định của màn nên `planAdjustment` báo dòng "đổi" ngay khi vừa mở — không tính.
 */
export function doiDongThat(
  plan: AdjPlan | null,
  lines: Line[],
  goc: Line[],
): AdjChange[] {
  if (!plan) return []
  const theoId = new Map(goc.map((l) => [l.po_line_id, l]))
  return plan.changes.filter(
    (c) =>
      c.kind !== 'changed' || !nguyen(lines[c.no - 1], theoId.get(c.line_id ?? undefined)), // prettier-ignore
  )
}

/** Có đổi dòng hàng, thuế hay chiết khấu — tức lần lưu này phải có nguyên nhân. */
export const coDoiDong = (plan: AdjPlan | null, lines: Line[], goc: Line[]) =>
  !!plan && (!!plan.headerChanges || doiDongThat(plan, lines, goc).length > 0)

/** Dòng đã bỏ khỏi đơn, kèm chỗ của nó: đứng ngay trước dòng `truoc` của lưới. */
export function dongDaBo(lines: Line[], goc: Line[]): { l: Line; truoc: number }[] {
  const cho = new Map(lines.map((l, i) => [l.po_line_id, i]))
  let truoc = lines.findLastIndex((l) => l.po_line_id) + 1
  const kq: { l: Line; truoc: number }[] = []
  for (const l of [...goc].reverse()) {
    const i = cho.get(l.po_line_id)
    if (i == null) kq.unshift({ l, truoc })
    else truoc = i
  }
  return kq
}

/** Các câu "Quy cách M6 → M8" của một dòng đã sửa. */
export function cauDoiDong(l: Line, goc: Line, o: readonly PoField[]): string[] {
  const kq: string[] = []
  const them = (ten: string, a: unknown, b: unknown) =>
    !bang(a, b) && kq.push(`${ten} ${chu(a)} → ${chu(b)}`)
  them('SL đặt', goc.qty, l.qty)
  them('Đơn giá', goc.price, l.price)
  them(l.is_free ? 'Tên' : 'Vật tư', goc.name, l.name)
  them('Thuộc SP', goc.for_product, l.for_product)
  them('ĐVT', goc.unit, l.unit)
  for (const f of o) {
    if (!khacO(f, l, goc)) continue
    const [a, b] = [phan(f, goc), phan(f, l)]
    if (f.kind === 'cartonBasis') kq.push(`${f.label} đã đổi`)
    else kq.push(`${f.label} ${a.map(chu).join(' × ')} → ${b.map(chu).join(' × ')}`)
  }
  them('Ghi chú', goc.note, l.note)
  if (!bang(goc.price_per, l.price_per)) kq.push('Đổi cách tính giá')
  if (JSON.stringify(goc.lsx_split ?? {}) !== JSON.stringify(l.lsx_split ?? {}))
    kq.push('Đổi phần chia theo lệnh')
  return kq.length ? kq : ['Đổi thông số khác']
}

export type DoiO = { o: string; ten: string; cu: string; moi: string }

const ckChu = (h: PoHeader) =>
  h.discount === '' || !Number(h.discount)
    ? 'không'
    : `${chu(Number(h.discount))}${h.discountUnit === 'pct' ? '%' : ''} ${h.discountAfterVat ? 'sau VAT' : 'trước VAT'}${h.discountNote.trim() ? `, ${h.discountNote.trim()}` : ''}`

/** Tên để đọc của lệnh, hạng mục, nhà cung cấp — đầu đơn chỉ giữ mã khoá. */
export type TenDau = {
  viec: (h: PoHeader) => string
  ncc: (id: string) => string
}

/** Đổi ô này thì chỗ khác đổi theo — nói trước khi Lưu. */
export function canhBaoDoi(o: string, coHang: boolean): string | null {
  if (o === 'viec') return 'Tiền mua của đơn tính cho việc mới.'
  if (o === 'supplierId' && coHang)
    return 'Công nợ của hàng đã nhận chuyển sang nhà cung cấp mới.'
  if (o === 'fxRate' && coHang)
    return 'Giá trị tồn kho của hàng đã nhập tính lại theo tỷ giá mới, kể cả các tháng trước.'
  if (o === 'currency')
    return 'Đơn giá các dòng giữ nguyên con số, sửa lại theo loại tiền mới.'
  if (o === 'template')
    return 'Cách tính tiền theo mẫu mới, xem lại quy cách và đơn giá từng dòng.'
  return null
}

/** Ô đầu đơn đã đổi, theo thứ tự trên màn. `o` là khoá để ô tự nhận ra mình. */
export function doiDauDon(cu: PoHeader, moi: PoHeader, ten: TenDau): DoiO[] {
  const o = (khoa: string, ten: string, f: (h: PoHeader) => string): DoiO => ({
    o: khoa,
    ten,
    cu: f(cu).trim(),
    moi: f(moi).trim(),
  })
  return [
    o('viec', 'Cho việc', ten.viec),
    o('supplierId', 'Nhà cung cấp', (h) => ten.ncc(h.supplierId)),
    o('shop', 'Tên shop', (h) => h.marketplaceShop ?? ''),
    o('template', 'Mẫu đơn', (h) => h.mau?.name ?? poTemplateMeta(h.template).label),
    o('expectedAt', 'Hạn giao', (h) => (h.expectedAt ? dmy(h.expectedAt) : '')),
    o('vat', 'Thuế VAT', (h) => `${h.vat === '' ? 0 : h.vat}%`),
    o('currency', 'Tiền tệ', (h) => h.currency),
    o('fxRate', 'Tỷ giá', (h) =>
      h.currency !== 'VND' && Number(h.fxRate) ? chu(Number(h.fxRate)) : '',
    ),
    o('payment', 'Thanh toán', (h) => h.terms.payment),
    o('lead_time', 'Thời gian giao', (h) => h.terms.lead_time),
    o('delivery_place', 'Nơi giao', (h) => h.terms.delivery_place),
    o('quality', 'Chất lượng', (h) => h.terms.quality),
    o('note', 'Ghi chú đơn', (h) => h.note),
    o('contractNo', 'Số hợp đồng', (h) => h.contractNo),
    o('invoice', 'Hoá đơn', (h) => h.terms.invoice),
    o('signerRole', 'Chữ ký giữa phiếu', (h) => h.signerRole),
    o('discount', 'Chiết khấu', ckChu),
  ].filter((x) => x.cu !== x.moi)
}
