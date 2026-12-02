/**
 * ĐƠN MUA "SẼ TRỄ" so với mốc vật tư của lệnh.
 *
 * "Quá hẹn" (`assessPoLate`) chỉ nói chuyện đã xảy ra: ngày hẹn về đã qua mà
 * hàng chưa về. Người mua cần biết trước đó — đơn hẹn về SAU mốc vật tư của lệnh
 * thì dù NCC giao đúng hẹn, lệnh vẫn thiếu hàng đúng lúc cần. Hàm này đếm đúng
 * loại đó, và KHÔNG đếm lẫn với quá hẹn (đơn đã quá hẹn thì thuộc cột Quá hẹn).
 *
 * Chỉ tính đơn đã chốt với NCC (từ "Đã duyệt" trở đi, chưa về đủ): ngày hẹn trên
 * đơn nháp hay đơn chờ duyệt chỉ là dự tính, báo trễ theo nó là báo oan.
 */

/** Đơn đang trên đường về: đã duyệt trở đi, chưa về đủ, chưa huỷ. */
const DANG_VE = ['approved', 'ordered', 'confirmed', 'in_transit', 'partial']

export type DonTre = { status: string; expected_at: string | null; late: boolean }

/** Ngày dạng `YYYY-MM-DD` (cắt bỏ phần giờ nếu có). */
const ngay = (iso: string) => iso.slice(0, 10)

/**
 * Đơn có hẹn về SAU mốc vật tư của lệnh, mà chưa quá hẹn.
 * `moc` rỗng (lệnh chưa có mốc) thì không có gì để so — trả false.
 */
export function donSeTre(p: DonTre, moc: string | null): boolean {
  if (!moc || !p.expected_at || p.late) return false
  if (!DANG_VE.includes(p.status)) return false
  return ngay(p.expected_at) > ngay(moc)
}

/** Số ngày hẹn về chậm hơn mốc vật tư (≥ 1 khi `donSeTre`), null nếu không so được. */
export function soNgayTreMoc(
  expectedAt: string | null,
  moc: string | null,
): number | null {
  if (!expectedAt || !moc) return null
  const t = (s: string) => Date.parse(ngay(s) + 'T00:00:00Z')
  return Math.round((t(expectedAt) - t(moc)) / 86_400_000)
}
