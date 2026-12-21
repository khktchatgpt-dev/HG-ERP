/**
 * CHỐT NGỪNG DÙNG MÃ VẬT TƯ (18/12/2026).
 *
 * Sự cố: anh Hào (Kho) dọn mã trùng, ngừng dùng mã Stain đang nằm trên PO-0279
 * nhận dở — mà máy chủ TỪ CHỐI nhập kho mã đã ngừng dùng, nên đơn kẹt. Đo 18/12:
 * 20 mã đang ngừng thì 7 mã còn trên đơn mua chưa nhận xong, 5 mã còn tồn, 12 lý
 * do chỉ là một chữ ("không"). Chủ dự án chốt: chặn hẳn khi còn đơn chạy hoặc còn
 * tồn, KHÔNG ai vượt; lý do phải nói được điều gì.
 *
 * Thuần, dùng chung cho service (chặn thật) và hộp thoại (bày trước khi bấm) —
 * hai nơi ra một câu.
 */

/** Trạng thái đơn mua còn chạy: mã còn trên đơn này thì Kho còn phải nhận. */
export const PO_DANG_CHAY = ['draft', 'approved', 'confirmed', 'partial'] as const

export const LY_DO_TOI_THIEU = 10

/** Câu lỗi khi lý do ngừng dùng chưa nói được gì; `null` = được. */
export function lyDoNgungLoi(reason: string | null | undefined): string | null {
  const t = (reason ?? '').replace(/\s+/g, ' ').trim()
  if (t.length < LY_DO_TOI_THIEU)
    return `Ghi rõ lý do ngừng dùng (ít nhất ${LY_DO_TOI_THIEU} ký tự) — vd: "trùng VIT0019, gộp về mã đó"`
  return null
}

/** Thứ đang giữ mã lại: đơn mua còn chạy + tồn hiện tại. */
export type ChanNgung = { don: string[]; ton: number }

const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 6 })

/**
 * Các câu chặn ngừng dùng, mỗi câu nói vướng gì VÀ cách gỡ. Rỗng = được ngừng dùng.
 */
export function chanNgungDung(c: ChanNgung, unit?: string | null): string[] {
  const out: string[] = []
  if (c.don.length > 0) {
    const ds = c.don.length > 4 ? `${c.don.slice(0, 4).join(', ')} và ${c.don.length - 4} đơn khác` : c.don.join(', ') // prettier-ignore
    out.push(
      `Còn trên đơn mua chưa nhận xong: ${ds}. Ngừng dùng là Kho không nhận được hàng — nhận xong, huỷ dòng, hoặc đổi dòng đó sang mã giữ lại trước.`,
    )
  }
  if (c.ton > 0) {
    out.push(
      `Còn tồn ${so(c.ton)}${unit ? ` ${unit}` : ''} trong kho. Xuất hết hoặc chuyển tồn sang mã giữ lại trước.`,
    )
  }
  return out
}
