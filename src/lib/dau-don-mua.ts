/**
 * SỐ LIỆU KÈM ĐẦU ĐƠN MUA LÚC SOẠN (27/12/2026) — phần thuần, client dùng chung.
 *
 * Một lượt đọc các đơn mua chưa huỷ trả lời bốn câu của người soạn: NCC này còn mấy
 * đơn chưa về đủ, đơn gần nhất ghi điều khoản gì, câu điều khoản nào hay dùng, và
 * đơn trống thì NCC nào hay đặt.
 */
import { isPoOpen } from './po-status'

export const KHOA_DK = [
  'quality',
  'delivery_place',
  'payment',
  'invoice',
  'lead_time',
] as const
export type KhoaDk = (typeof KHOA_DK)[number]
export type DieuKhoan = Record<KhoaDk, string>

/** Đơn đã lập, xếp MỚI NHẤT trước; không gồm đơn huỷ. */
export type DonCu = {
  id: string
  code: string
  supplier_id: string
  supplier_name: string
  status: string
  template: string
  currency: string
  vat_rate: number | null
  price_includes_vat: boolean
  signer_role: string | null
  terms: DieuKhoan
}

/** Câu đã dùng + số đơn dùng câu đó; `ncc` = từng dùng với chính NCC đang chọn. */
export type CauCu = { t: string; n: number; ncc: boolean }

export type DauDonInfo = {
  ncc: {
    mo: { n: number; tien: { currency: string; v: number }[] }
    cuoi: {
      code: string
      vat: number | null
      incl: boolean
      terms: DieuKhoan
      signer: string | null
    } | null
  } | null
  cau: Record<KhoaDk, CauCu[]>
  hayDat: { id: string; name: string; n: number }[]
  /** Việc của các lệnh đang gắn: khách, số sản phẩm, ngày xuất sớm nhất. */
  lenh: { khach: string; sp: string; xuat: string | null } | null
  sapXuat: { id: string; code: string; xuat: string }[]
}

/** So hai câu bỏ qua khoảng trắng đầu cuối và kiểu xuống dòng. */
export const chuanCau = (s: string | null | undefined) =>
  (s ?? '').replace(/\r\n/g, '\n').trim()

/** Đơn của NCC đã duyệt mà chưa về đủ. */
export const donMoCua = (rows: readonly DonCu[], ncc: string) =>
  rows.filter((r) => r.supplier_id === ncc && isPoOpen(r.status))

export function tomTatNcc(
  rows: readonly DonCu[],
  ncc: string,
  tien: Readonly<Record<string, number>>,
): NonNullable<DauDonInfo['ncc']> {
  const mo = donMoCua(rows, ncc)
  // Không cộng chéo tiền tệ: mỗi loại tiền một số.
  const by = new Map<string, number>()
  for (const r of mo) by.set(r.currency, (by.get(r.currency) ?? 0) + (tien[r.id] ?? 0))
  const c = rows.find((r) => r.supplier_id === ncc)
  return {
    mo: {
      n: mo.length,
      tien: [...by].filter(([, v]) => v > 0).map(([currency, v]) => ({ currency, v })),
    },
    cuoi: c
      ? {
          code: c.code,
          vat: c.vat_rate,
          incl: c.price_includes_vat,
          terms: c.terms,
          signer: c.signer_role,
        }
      : null,
  }
}

/** Câu điều khoản đã dùng: của chính NCC trước, rồi của cùng mẫu đơn; nhiều đơn hơn đứng trước. */
export function cauDaDung(
  rows: readonly DonCu[],
  ncc: string | null,
  mau: string | null,
  toiDa = 6,
): Record<KhoaDk, CauCu[]> {
  const out = {} as Record<KhoaDk, CauCu[]>
  for (const k of KHOA_DK) {
    const by = new Map<string, CauCu>()
    for (const r of rows) {
      const cua = !!ncc && r.supplier_id === ncc
      if (!cua && mau && r.template !== mau) continue
      const t = chuanCau(r.terms[k])
      if (!t) continue
      // Khác nhau mỗi dấu chấm cuối hay chữ hoa thì vẫn là một câu.
      const khoa = t.replace(/[.\s]+$/, '').toLowerCase()
      const x = by.get(khoa) ?? { t, n: 0, ncc: false }
      x.n++
      x.ncc ||= cua
      by.set(khoa, x)
    }
    out[k] = [...by.values()]
      .sort((a, b) => Number(b.ncc) - Number(a.ncc) || b.n - a.n)
      .slice(0, toiDa)
  }
  return out
}

/** "Sofa mẫu B, 260 bộ" · "3 sản phẩm, 1.200 cái"; khác đơn vị thì không cộng. */
export function tomTatSp(
  sp: readonly { ten: string; sl: number; dvt: string }[],
): string {
  const ten = [...new Set(sp.map((x) => x.ten).filter(Boolean))]
  if (ten.length === 0) return ''
  const dv = new Set(sp.map((x) => x.dvt.toLowerCase()))
  const tong = sp.reduce((s, x) => s + x.sl, 0)
  const sl = dv.size === 1 && tong > 0 ? `, ${tong.toLocaleString('vi-VN')} ${[...dv][0]}`.trimEnd() : '' // prettier-ignore
  return `${ten.length === 1 ? ten[0] : `${ten.length} sản phẩm`}${sl}`
}

export function nccHayDat(rows: readonly DonCu[], toiDa = 3): DauDonInfo['hayDat'] {
  const by = new Map<string, { id: string; name: string; n: number }>()
  for (const r of rows) {
    const x = by.get(r.supplier_id) ?? { id: r.supplier_id, name: r.supplier_name, n: 0 }
    x.n++
    by.set(r.supplier_id, x)
  }
  return [...by.values()].sort((a, b) => b.n - a.n).slice(0, toiDa)
}

/** Đơn đang soạn đã ghi thuế + năm điều khoản y như đơn trước chưa. */
export function giongDonTruoc(
  h: { vat: number | ''; inclVat: boolean; terms: DieuKhoan },
  c: { vat: number | null; incl: boolean; terms: DieuKhoan },
): boolean {
  return (
    Number(h.vat || 0) === Number(c.vat ?? 0) &&
    h.inclVat === c.incl &&
    KHOA_DK.every((k) => chuanCau(h.terms[k]) === chuanCau(c.terms[k]))
  )
}

/** Hạn giao so với ngày xuất của lệnh: dư, trễ, hay hạn đã qua. */
export function duNgay(
  han: string,
  xuat: string | null | undefined,
  today: string,
): { chu: string; tone: 'ok' | 'tre' | 'thuong'; tip: string } | null {
  if (!han) return null
  const ngay = (s: string) => Date.parse(`${s.slice(0, 10)}T00:00:00Z`) / 86_400_000
  if (ngay(han) < ngay(today))
    return { chu: 'đã qua', tone: 'tre', tip: 'Hạn giao nằm trước hôm nay' }
  if (!xuat) return null
  const n = Math.round(ngay(xuat) - ngay(han))
  const x = xuat.slice(0, 10).split('-').reverse().join('/')
  return n >= 0
    ? { chu: `dư ${n} ngày`, tone: 'ok', tip: `Lệnh xuất ${x}, hàng về trước ${n} ngày` }
    : {
        chu: `trễ ${-n} ngày`,
        tone: 'tre',
        tip: `Lệnh xuất ${x}, hàng về sau ${-n} ngày`,
      }
}
