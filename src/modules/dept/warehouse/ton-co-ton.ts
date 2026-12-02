import { stockRepo, type NhomLoc, type StockRow } from './stock.repo'

/**
 * MỌI mã đang có tồn (`on_hand > 0`) khớp tìm / nhóm — QUÉT THEO TRANG 1000.
 *
 * BẪY (02/12/2026): rổ "Tồn chung" đọc `page_size: 1000` một lượt, mà sau đợt nạp
 * tồn 29/11 kho có 1.758 mã có hàng — mã từ sau chữ cái thứ 1000 rơi khỏi rổ, im
 * lặng (PostgREST trần 1000 dòng). Tổng giá trị tồn cũng cần đủ tập này.
 */
export async function tatCaCoTon(f: {
  q?: string
  group_name?: string | NhomLoc
}): Promise<StockRow[]> {
  const out: StockRow[] = []
  for (let trang = 1; ; trang++) {
    const { rows } = await stockRepo.page({
      q: f.q,
      group_name: f.group_name,
      bucket: 'has',
      page: trang,
      page_size: 1000,
    })
    out.push(...rows)
    if (rows.length < 1000) break
  }
  return out
}
