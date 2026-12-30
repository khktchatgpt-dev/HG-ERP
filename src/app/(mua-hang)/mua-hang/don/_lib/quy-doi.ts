import { type DonViKhac } from '@/lib/don-vi-khac'
import { laDvtKg } from '@/lib/dvt-kg'
import { HAI_GIA } from '@/lib/po-hai-gia'
import { fmtSoVn } from '@/lib/po-fields'
import type { PoTemplate } from '@/lib/po-template'
import { normalizeUnit } from '@/lib/unit'
import { dv2MotDv, type Line, type MaterialRefresh } from './po-line'

/**
 * QUY ĐỔI & CÁCH TÍNH của một dòng đơn mua (27/12/2026) — phần thuần của khung sửa nhanh
 * `quy-doi-dong.tsx`. Mỗi mẫu đơn một cách ra số quy đổi; tiền vẫn do `lineAmount` tính.
 */

/** Ô của mẫu dựng nên số quy đổi, theo thứ tự gõ (khoá trong PO_FIELDS). */
const O_QUY_DOI: Partial<Record<PoTemplate, string[]>> = {
  aluminium: ['kgm', 'barlen'],
  metal_kg: ['kgunit'],
  wood: ['m3sp'],
  foam: ['dims'],
  glass: ['m2tam'],
  carton: ['open', 'inner', 'area', 'giam2', 'banin'],
}
/** Mẫu không có công thức riêng: người dùng tự khai "1 Thùng = 17,5 Lít". */
export const laTuKhai = (t: PoTemplate) => O_QUY_DOI[t] == null
export const oQuyDoi = (t: PoTemplate) => O_QUY_DOI[t] ?? ['unit2']

const cung = (a: string, b: string) =>
  normalizeUnit(a).toLowerCase() === normalizeUnit(b).toLowerCase()
const so = (v: unknown) => (v === '' || v == null || !(Number(v) > 0) ? null : Number(v))
const chu = (v: string | null | undefined) => v?.trim() || null

/** ĐVT của dòng đã chính là kg nên không có gì để quy đổi (nhôm, sắt bán cân). */
export const daLaDvGia = (t: PoTemplate, l: Line) =>
  (t === 'aluminium' || t === 'metal_kg') && laDvtKg(l.unit)

/** Đơn vị quy đổi của dòng: kg / m³ / m² theo mẫu, hoặc đơn vị tự khai. */
export const dvQuyDoi = (t: PoTemplate, l: Line): string =>
  t === 'carton' ? 'm²' : (HAI_GIA[t]?.dv ?? l.unit2_label.trim())

/** 1 ĐVT của dòng bằng bao nhiêu đơn vị quy đổi. null = chưa đủ số. */
export function motDvt(t: PoTemplate, l: Line): number | null {
  if (daLaDvGia(t, l)) return null
  if (t === 'carton') return so(l.area_m2)
  if (laTuKhai(t)) return l.unit2_label.trim() ? so(l.unit2_per_unit) : null
  return dv2MotDv(t, l)
}

/** Đổi cách hiểu đơn giá đang gõ: giá của 1 ĐVT, hay giá của 1 đơn vị quy đổi. */
export function doiCoSo(t: PoTemplate, theo: 'unit' | 'unit2'): Partial<Line> {
  if (t === 'foam') return { carton_basis: theo === 'unit2' ? 'm3' : 'ctn', price_per: '' } // prettier-ignore
  if (t === 'glass' || t === 'carton') return { carton_basis: theo === 'unit2' ? 'm2' : 'ctn', price_per: '' } // prettier-ignore
  return { price_per: theo }
}

export type VatTuDm = MaterialRefresh & { m3_per_unit?: number | null }

/** "25kg/can", "17,5 Lít / thùng" → số mỗi ĐVT. Mẫu số phải đúng ĐVT của dòng. */
export function docQuyCach(
  spec: string,
  dvt: string,
): { per: number; label: string } | null {
  const m = /(\d+(?:[.,]\d+)?)\s*(kg|gram|g|lít|lit|ml|l|mét|m)\s*\/\s*([\p{L}]+)/iu.exec(spec) // prettier-ignore
  if (!m || !cung(m[3], dvt)) return null
  const per = Number(m[1].replace(',', '.'))
  return per > 0 ? { per, label: normalizeUnit(m[2]) } : null
}

export type GoiYQuyDoi = { nguon: string; cau: string; patch: Partial<Line> }

/**
 * Số có sẵn ở nơi khác để bấm dùng ngay: danh mục, đơn vị Kho đã khai, chữ trong quy cách.
 * Chỉ mời khi khác số đang gõ; ĐVT của dòng khác ĐVT danh mục thì số theo ĐVT hết nghĩa.
 */
export function goiYQuyDoi(
  t: PoTemplate,
  l: Line,
  m: VatTuDm | null,
  dvKhac: readonly DonViKhac[],
): GoiYQuyDoi[] {
  const out: GoiYQuyDoi[] = []
  const cungDvt = !!m && cung(m.unit, l.unit)
  const them = (nguon: string, cau: string, patch: Partial<Line>) => {
    const khac = Object.entries(patch).some(([k, v]) => {
      const c = l[k as keyof Line]
      return typeof v === 'number'
        ? Math.abs((Number(c) || 0) - v) > 1e-6
        : !cung(String(c ?? ''), String(v))
    })
    if (khac && !out.some((x) => x.cau === cau)) out.push({ nguon, cau, patch })
  }
  const kho = (dv: (u: string) => boolean) =>
    cungDvt ? dvKhac.filter((d) => dv(d.unit) && d.factor > 0) : []
  if (daLaDvGia(t, l)) return out
  if (t === 'aluminium' && m) {
    const kgm = so(m.kg_per_m)
    const dai = so(m.default_bar_length_m)
    if (kgm) them('Danh mục', `${fmtSoVn(kgm)} kg/m`, { weight_per_m: kgm })
    if (dai) them('Danh mục', `cây ${fmtSoVn(dai)} m`, { bar_length_m: dai })
  }
  if (t === 'metal_kg') {
    const kg = cungDvt ? so(m!.kg_per_unit) : null
    if (kg) them('Danh mục', `${fmtSoVn(kg)} kg`, { weight_per_unit: kg })
    for (const d of kho(laDvtKg)) {
      const per = Math.round((1 / d.factor) * 1e4) / 1e4
      them('Kho khai', `${fmtSoVn(per)} kg`, { weight_per_unit: per })
    }
  }
  if (t === 'wood' && cungDvt) {
    const v = so(m!.m3_per_unit)
    if (v) them('Danh mục', `${fmtSoVn(v)} m³`, { m3_per_unit: v })
  }
  if (laTuKhai(t)) {
    const dm = cungDvt ? so(m!.unit2_factor) : null
    const nhan = chu(m?.price_unit)
    if (dm && nhan && !cung(nhan, l.unit))
      them('Danh mục', `${fmtSoVn(dm)} ${nhan}`, { unit2_per_unit: dm, unit2_label: nhan }) // prettier-ignore
    for (const d of kho((u) => !cung(u, l.unit))) {
      const per = Math.round((1 / d.factor) * 1e6) / 1e6
      them('Kho khai', `${fmtSoVn(per)} ${d.unit}`, { unit2_per_unit: per, unit2_label: d.unit }) // prettier-ignore
    }
    const qc = docQuyCach(l.spec, l.unit)
    if (qc) them('Quy cách', `${fmtSoVn(qc.per)} ${qc.label}`, { unit2_per_unit: qc.per, unit2_label: qc.label }) // prettier-ignore
  }
  return out
}

export type MucDanhMuc = {
  khoa: string
  nhan: string
  cu: string | null
  moi: string
  /** Phần gửi PATCH danh mục. */
  body: Record<string, string | number>
  /** Tích sẵn. Quy cách thì không: một mã thường mua nhiều quy cách. */
  chon: boolean
}

/**
 * Số trên dòng KHÁC danh mục — thứ có thể ghi lại cho lần đặt sau. Ô trống trên dòng không
 * bao giờ thành lệnh xoá số của danh mục.
 */
export function lechDanhMuc(t: PoTemplate, l: Line, m: VatTuDm): MucDanhMuc[] {
  const out: MucDanhMuc[] = []
  const cungDvt = cung(m.unit, l.unit)
  const soLech = (khoa: string, nhan: string, dv: string, cu: unknown, moi: unknown) => {
    const a = so(cu)
    const b = so(moi)
    if (b == null || (a != null && Math.abs(a - b) / b < 1e-4)) return
    out.push({ khoa, nhan, cu: a == null ? null : `${fmtSoVn(a)} ${dv}`, moi: `${fmtSoVn(b)} ${dv}`, body: { [khoa]: b }, chon: true }) // prettier-ignore
  }
  if (!daLaDvGia(t, l)) {
    if (t === 'aluminium') {
      soLech('kg_per_m', 'Cân nặng', 'kg/m', m.kg_per_m, l.weight_per_m)
      soLech('default_bar_length_m', 'Dài cây', 'm', m.default_bar_length_m, l.bar_length_m) // prettier-ignore
    }
    if (cungDvt && t === 'metal_kg')
      soLech('kg_per_unit', `1 ${l.unit}`, 'kg', m.kg_per_unit, l.weight_per_unit)
    if (cungDvt && t === 'wood')
      soLech('m3_per_unit', `1 ${l.unit}`, 'm³', m.m3_per_unit, l.m3_per_unit)
  }
  if (cungDvt && laTuKhai(t)) {
    const per = so(l.unit2_per_unit)
    const nhan = chu(l.unit2_label)
    const cu = so(m.unit2_factor)
    const cuNhan = chu(m.price_unit)
    const nhuCu = cu != null && cuNhan != null && per != null && nhan != null && cung(cuNhan, nhan) && Math.abs(cu - per) / per < 1e-4 // prettier-ignore
    if (per != null && nhan != null && !cung(nhan, l.unit) && !nhuCu)
      out.push({ khoa: 'unit2', nhan: `1 ${l.unit}`, cu: cu && cuNhan ? `${fmtSoVn(cu)} ${cuNhan}` : null, moi: `${fmtSoVn(per)} ${nhan}`, body: { unit2_factor: per, price_unit: nhan }, chon: true }) // prettier-ignore
  }
  if (cungDvt && so(l.pack_size) && chu(l.pack_unit)) {
    const nhuCu = so(m.pack_size) === so(l.pack_size) && cung(m.pack_unit ?? '', l.pack_unit) // prettier-ignore
    if (!nhuCu)
      out.push({ khoa: 'pack', nhan: 'Mua theo kiện', cu: so(m.pack_size) ? `1 ${m.pack_unit ?? ''} = ${fmtSoVn(Number(m.pack_size))} ${m.unit}` : null, moi: `1 ${l.pack_unit.trim()} = ${fmtSoVn(Number(l.pack_size))} ${l.unit}`, body: { pack_size: Number(l.pack_size), pack_unit: l.pack_unit.trim() }, chon: true }) // prettier-ignore
  }
  const qc = l.spec.trim()
  if (qc && qc !== (m.spec ?? '').trim())
    out.push({ khoa: 'spec', nhan: 'Quy cách', cu: chu(m.spec), moi: qc, body: { spec: qc }, chon: false }) // prettier-ignore
  return out
}
