import { ctKeyOf, dvOf, type NhomRow } from './pgt-nhom'

/**
 * TAB "CHỜ GIAO" của Giao nhận (bản vẽ KjjNMh9pwVjAxHbD72gsPP màn 1, duyệt
 * Q1–Q6 03/12/2026): mỗi hàng = một lệnh × một công đoạn còn hàng làm xong
 * chưa giao. Số tồn là CÙNG dòng nguồn lưới Lập phiếu bày (`on_hand`), gộp theo
 * mục như lưới — bấm "Lập phiếu ›" phải ra đúng số mục ấy. Thuần, có test.
 */
export type ChoGiaoNguon = NhomRow & { next_stage: string | null }

export type ChoGiaoTom = {
  /** Số MỤC (chi tiết / cụm, gộp đợt) còn tồn > 0. */
  muc: number
  /** Tồn theo đơn vị — không cộng dọc khác đơn vị. */
  ton: [unit: string, qty: number][]
  /** Công đoạn nhận gợi ý: kế tiếp hay gặp nhất trong các dòng còn tồn. */
  next_stage: string | null
}

const r3 = (x: number) => Math.round(x * 1000) / 1000

/** null khi không còn gì để giao (mọi dòng tồn ≤ 0). */
export function tomChoGiao(rows: ChoGiaoNguon[]): ChoGiaoTom | null {
  const con = rows.filter((r) => r.on_hand > 0.0005)
  if (!con.length) return null
  const ton = new Map<string, number>()
  const next = new Map<string, number>()
  for (const r of con) {
    const u = dvOf(r)
    ton.set(u, r3((ton.get(u) ?? 0) + r.on_hand))
    if (r.next_stage) next.set(r.next_stage, (next.get(r.next_stage) ?? 0) + 1)
  }
  const nx = [...next].sort((a, b) => b[1] - a[1])[0]
  return {
    muc: new Set(con.map(ctKeyOf)).size,
    ton: [...ton],
    next_stage: nx ? nx[0] : null,
  }
}

/** Hạn xuất sớm trước (không hạn xếp cuối), rồi hàng ghi sổ cũ hơn trước. */
export function xepChoGiao<
  T extends { ship_date: string | null; ghi_cuoi: string | null; lsx_code: string },
>(rows: T[]): T[] {
  const k = (s: string | null) => s ?? '9999-99-99'
  return [...rows].sort(
    (a, b) =>
      k(a.ship_date).localeCompare(k(b.ship_date)) ||
      k(a.ghi_cuoi).localeCompare(k(b.ghi_cuoi)) ||
      a.lsx_code.localeCompare(b.lsx_code),
  )
}
