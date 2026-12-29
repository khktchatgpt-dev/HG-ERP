import { planAdjustment, theoBuocDon, type AdjBeforeLine, type AdjPlan } from '@/lib/po-adjust' // prettier-ignore
import { chiaTheoLenhMoi, heSoTien } from '@/lib/po-doi-dau-don'
import { deriveLine } from '@/lib/po-template'
import type { PoDoiDau } from '@/modules/dept/supply/pos.schema'
import { buildPoPayload, type PoHeader } from '../_lib/po-draft'
import type { Line } from '../_lib/po-line'
import { splitOf } from '../_lib/po-lsx-chia'
import { headerFromPo } from './chung-tu'
import type { Props } from './don-chung-tu.shared'
import { adjHeader } from './o-chiet-khau'

/*
  BẢN ĐIỀU CHỈNH TÍNH NGAY TRÊN MÀN (tách khỏi `useDonChungTu` 29/12/2026) — đúng hàm máy chủ
  dùng (`planAdjustment`) nên số người mua thấy trước khi Lưu là số sẽ vào sổ phát sinh.
*/

const lenhCua = (h: PoHeader) =>
  h.poType === 'lsx' ? [h.lsxId, ...h.extraLsxIds].filter(Boolean) : []

/** Ô đầu đơn đã đổi, đúng dạng `POST …/adjustments` nhận — null khi không đổi ô nào. */
export function dauDaDoi(cu: PoHeader, moi: PoHeader): PoDoiDau | null {
  const o: PoDoiDau = {}
  const [a, b] = [lenhCua(cu), lenhCua(moi)]
  if (
    a[0] !== b[0] ||
    [...a].sort().join() !== [...b].sort().join() ||
    cu.projectId !== moi.projectId
  ) {
    o.production_order_id = b[0] ?? null
    o.extra_lsx_ids = b.slice(1)
    o.project_id = b[0] ? null : moi.projectId || null
  }
  if (cu.supplierId !== moi.supplierId) o.supplier_id = moi.supplierId
  const shop = moi.marketplaceShop?.trim() ?? ''
  if (o.supplier_id || shop !== (cu.marketplaceShop?.trim() ?? ''))
    o.marketplace_shop = shop || null
  if (cu.template !== moi.template || (cu.mau?.id ?? null) !== (moi.mau?.id ?? null)) {
    o.template = moi.template
    o.form_id = moi.mau?.id ?? null
  }
  const ty = (h: PoHeader) => (h.currency === 'VND' ? null : Number(h.fxRate) || null)
  if (cu.currency !== moi.currency) o.currency = moi.currency as PoDoiDau['currency']
  if (o.currency || ty(cu) !== ty(moi)) o.fx_rate = ty(moi)
  return Object.keys(o).length ? o : null
}

/** Dòng hàng khi đơn đổi lệnh: phần chia theo lệnh cũ sang lệnh mới. */
export const dongTheoLenh = (lines: Line[], cu: PoHeader, moi: PoHeader): Line[] =>
  lines.map((l) => {
    const c = splitOf(l)
    if (c.length === 0) return l
    const m = chiaTheoLenhMoi(c, lenhCua(cu), lenhCua(moi))
    return { ...l, lsx_split: Object.fromEntries(m.map((x) => [x.production_order_id, x.qty])) } // prettier-ignore
  })

export function tinhDieuChinh(
  p: Pick<Props, 'lines' | 'extraLsx' | 'rangBuoc' | 'suppliers'>,
  po: NonNullable<Props['po']>,
  header: PoHeader,
  lines: Line[],
  nhan: { received: (id: string) => number; planned: (id: string) => number },
): AdjPlan {
  const body = buildPoPayload(header, lines)
  const coPhieu = new Set(p.rangBuoc?.dongCoHang)
  const before: AdjBeforeLine[] = p.lines.flatMap((l) =>
    l.id
      ? [{ ...(l as unknown as Record<string, unknown>), id: l.id, material_id: l.material_id, qty_ordered: Number(l.qty_ordered), unit_price: l.unit_price == null ? null : Number(l.unit_price), price_basis: l.price_basis === 'unit2' ? 'unit2' : 'unit', qty2: (l as { qty2?: number | null }).qty2 == null ? null : Number((l as { qty2?: number | null }).qty2), lsx_split: l.lsx_split ?? null, code: l.material_id ? l.material_code : null, name: l.material_name, unit: l.material_unit, received: nhan.received(l.id), planned: nhan.planned(l.id), invoiced: false, coPhieu: coPhieu.has(l.id) }] // prettier-ignore
      : [],
  )
  const doi = dauDaDoi(headerFromPo(po, p.extraLsx.map((x) => x.id)), header) // prettier-ignore
  const plan = planAdjustment({
    currency: body.currency,
    heSo: heSoTien(
      { currency: po.currency, fx_rate: po.fx_rate == null ? null : Number(po.fx_rate) },
      { currency: body.currency, fx_rate: body.fx_rate },
    ),
    doiDau: doi && Object.fromEntries(Object.keys(doi).map((k) => [k, [null, null]])),
    priceIncludesVat: po.price_includes_vat,
    before: { lines: before, header: adjHeader(po.vat_rate, po) },
    after: {
      header: adjHeader(body.vat_rate, body),
      lines: body.lines.map((pl, i) => ({ ...pl, ...deriveLine(header.template, pl as Parameters<typeof deriveLine>[1]), ...(lines[i].qty2_saved != null ? { qty2: lines[i].qty2_saved } : {}), id: lines[i].po_line_id ?? null, material_id: pl.material_id ?? null, unit_price: pl.unit_price ?? null, code: lines[i].is_free ? null : lines[i].code, name: lines[i].name, unit: lines[i].unit })), // prettier-ignore
    },
  })
  const loi: string[] = []
  if (doi?.fx_rate === null && header.currency !== 'VND' && !doi.currency)
    loi.push('Nhập tỷ giá của đơn')
  if (
    !header.marketplaceShop?.trim() &&
    p.suppliers.find((s) => s.id === header.supplierId)?.is_marketplace &&
    doi?.marketplace_shop !== undefined
  )
    loi.push('Mua trên sàn thì phải có tên shop')
  // Về đủ: chỉ giá, ô chữ và đầu đơn (0280, 0335).
  return theoBuocDon(po.status, before, {
    ...plan,
    errors: [...loi, ...plan.errors],
  })
}
