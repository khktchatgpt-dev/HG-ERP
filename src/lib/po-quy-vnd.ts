import { roundMoney } from './po-line'

/**
 * ĐƠN GIÁ GỐC NGOẠI TỆ, TÍNH TIỀN BẰNG VND — tờ gửi NCC (25/12/2026, theo tờ
 * "1/2026- HG/TN" của chị Nga): "Đơn giá (USD)" $3.10 đứng trước "Đơn giá (VND)";
 * thành tiền, thuế và tổng đều VND; tỷ giá ghi ngay trên bảng hàng.
 *
 * Đổi MỘT LẦN ở đầu tờ in rồi mọi khối bên dưới tính như đơn VND — không khối nào
 * tự nhân tỷ giá. Tỷ giá đọc số lưu trên đơn, không tra lại bảng (xem lib/fx).
 */
export type TienIn = 'vnd' | 'goc'

/** Đơn lập trước ngày này đã gửi NCC theo mẫu tiền gốc — in lại phải ra tờ cũ. */
const TU_NGAY = '2026-12-25'

/** Tỷ giá dùng được để in; đơn VND hoặc chưa nhập → null (không có gì để đổi). */
export function tyGiaIn(po: {
  currency: string
  fx_rate?: number | null
}): number | null {
  const r = Number(po.fx_rate ?? 0)
  return po.currency !== 'VND' && r > 0 ? r : null
}

/**
 * Tờ in tính tiền gì. Mặc định: NCC trong nước (có MST) trả bằng VND, NCC nước ngoài
 * giữ tiền gốc; người in đổi được ở thanh trên tờ.
 */
export function tienInCua(
  po: { currency: string; fx_rate?: number | null; created_at: string },
  supplier: { tax_no?: string | null } | null,
  chon?: string | null,
): TienIn {
  if (tyGiaIn(po) == null) return 'goc'
  if (chon === 'vnd' || chon === 'goc') return chon
  return supplier?.tax_no?.trim() && po.created_at.slice(0, 10) >= TU_NGAY ? 'vnd' : 'goc'
}

const doi = (n: number | null | undefined, r: number) =>
  n == null ? n : roundMoney(n * r, 'VND')

type Dong = {
  unit_price: number | null
  price_per_m2?: number | null
  print_fee?: number | null
}

/** Đổi cả tờ sang VND. Đơn giá tròn đồng TRƯỚC khi nhân số lượng, như tờ Excel. */
export function doiSangVnd<
  P extends { currency: string; fx_rate?: number | null; discount_amount: number | null },
  L extends Dong,
  S extends { lines: { amount: number | null }[] },
>(po: P, lines: L[], shipments: S[] | undefined) {
  const r = tyGiaIn(po)!
  return {
    /** Tiền tệ + tỷ giá gốc — có thì tờ in thêm cột giá gốc và dòng tỷ giá. */
    goc: { currency: po.currency, tyGia: r },
    po: {
      ...po,
      currency: 'VND',
      discount_amount: doi(po.discount_amount, r) ?? null,
    } as P,
    lines: lines.map((l) => ({
      ...l,
      gia_goc: l.unit_price,
      unit_price: doi(l.unit_price, r) ?? null,
      price_per_m2: doi(l.price_per_m2, r),
      print_fee: doi(l.print_fee, r),
    })),
    shipments: shipments?.map((s) => ({
      ...s,
      lines: s.lines.map((l) => ({ ...l, amount: doi(l.amount, r) ?? null })),
    })) as S[] | undefined,
  }
}

const KY_HIEU: Record<string, string> = { USD: '$', EUR: '€' }

/** Giá gốc trên tờ in: "$3.10". Giá 0 (hàng gửi sửa, không tính tiền) để trống. */
export function giaGocText(gia: number | null | undefined, currency: string): string {
  if (!gia) return ''
  const so = gia.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })
  const k = KY_HIEU[currency]
  return k ? `${k}${so}` : `${so} ${currency}`
}

export const dongTyGia = (g: { currency: string; tyGia: number }) =>
  `Tỷ giá: 1 ${g.currency} = ${g.tyGia.toLocaleString('vi-VN')}đ`
