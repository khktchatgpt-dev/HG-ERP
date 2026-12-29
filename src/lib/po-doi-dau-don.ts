/**
 * ĐỔI ĐẦU ĐƠN CỦA ĐƠN MUA ĐÃ DUYỆT (29/12/2026, chủ dự án: "mọi thông tin liên quan đến đơn
 * đặt hàng đều có thể sửa đổi", chốt theo bảng bảy mục) — luật thuần, màn và máy chủ dùng chung.
 *
 *   · Cho việc, tỷ giá: đổi mọi lúc.
 *   · Nhà cung cấp: khi đơn chưa có hoá đơn, chưa có thanh toán — công nợ hàng đã nhận đọc
 *     nhà cung cấp THẲNG từ đơn nên tự theo; hoá đơn và phiếu chi thì giữ nhà cung cấp riêng.
 *   · Mẫu đơn, loại tiền: khi chưa có phiếu kho nào — phiếu nhập giữ đơn giá theo tiền cũ.
 *   · Vật tư của dòng: khi dòng đó chưa có phiếu kho, chưa lên hoá đơn (`planAdjustment`).
 *
 * Hàm DB `supply_po_sua_don` (0335) kiểm lại đúng các luật này dưới khoá.
 */
export type RangBuocDon = {
  coHoaDon: boolean
  coThanhToan: boolean
  /** Dòng đã có phiếu kho (kể cả phiếu đã đảo). */
  dongCoHang: string[]
}
export const KHONG_VUONG: RangBuocDon = {
  coHoaDon: false,
  coThanhToan: false,
  dongCoHang: [],
}

/** Vì sao ô này chưa đổi được — null = đổi được. */
export function chanDoi(o: 'ncc' | 'mau' | 'tien', r: RangBuocDon): string | null {
  if (o === 'ncc') {
    if (r.coThanhToan)
      return 'Đơn đã có thanh toán cho nhà cung cấp này, nhờ Kế toán gỡ phiếu chi trước'
    if (r.coHoaDon)
      return 'Đơn đã có hoá đơn của nhà cung cấp này, nhờ Kế toán gỡ hoá đơn trước'
    return null
  }
  if (r.dongCoHang.length === 0) return null
  return o === 'mau'
    ? 'Đơn đã có hàng về kho, đổi mẫu là đổi cách tính tiền của hàng đã nhập'
    : 'Đơn đã có hàng về kho theo loại tiền này'
}

type Tien = { currency: string | null; fx_rate: number | null }
const giaVnd = (t: Tien) =>
  !t.currency || t.currency === 'VND' ? 1 : Number(t.fx_rate) > 0 ? Number(t.fx_rate) : 0

/**
 * Hệ số đưa số tiền CŨ về loại tiền MỚI, để phần chênh vào sổ cùng một đơn vị. null = thiếu
 * tỷ giá nên không so được.
 */
export function heSoTien(cu: Tien, moi: Tien): number | null {
  if ((cu.currency || 'VND') === (moi.currency || 'VND')) return 1
  const [a, b] = [giaVnd(cu), giaVnd(moi)]
  return a && b ? a / b : null
}

type Chia = { production_order_id: string; qty: number }
/**
 * Phần chia theo lệnh của một dòng khi đơn đổi lệnh. Thay đúng một lệnh bằng một lệnh thì
 * phần của lệnh cũ sang lệnh mới; còn lại mà có lệnh rời đơn thì trả về "chưa chia" —
 * giữ một nửa phần chia là số lượng không cộng đủ.
 */
export function chiaTheoLenhMoi(
  chia: readonly Chia[],
  cu: readonly string[],
  moi: readonly string[],
): Chia[] {
  if (moi.length < 2) return []
  const roi = cu.filter((x) => !moi.includes(x))
  const them = moi.filter((x) => !cu.includes(x))
  const doi =
    roi.length === 1 && them.length === 1
      ? chia.map((c) =>
          c.production_order_id === roi[0] ? { ...c, production_order_id: them[0] } : c,
        )
      : chia
  return doi.every((c) => moi.includes(c.production_order_id)) ? [...doi] : []
}

/** Tên hiện trong sổ điều chỉnh cho từng khoá của `header_changes`. */
export const TEN_DOI: Record<string, string> = {
  cho_viec: 'Cho việc',
  nha_cung_cap: 'Nhà cung cấp',
  ten_shop: 'Tên shop',
  mau_don: 'Mẫu đơn',
  tien_te: 'Tiền tệ',
  ty_gia: 'Tỷ giá',
  vat_rate: 'Thuế VAT %',
  discount_percent: 'Chiết khấu %',
  discount_amount: 'Chiết khấu',
  discount_after_vat: 'Chiết khấu sau VAT',
}

/** Câu "Nhà cung cấp: A → B" cho sổ điều chỉnh. */
export function cauDoiDauDon(
  h: Record<string, [unknown, unknown]> | null | undefined,
): string[] {
  const chu = (v: unknown) =>
    v == null || v === '' ? 'trống' : typeof v === 'boolean' ? (v ? 'có' : 'không') : typeof v === 'number' ? v.toLocaleString('vi-VN') : String(v) // prettier-ignore
  return Object.entries(h ?? {})
    .filter(([k]) => TEN_DOI[k])
    .map(([k, [a, b]]) => `${TEN_DOI[k]}: ${chu(a)} → ${chu(b)}`)
}
