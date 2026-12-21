/**
 * SẢN PHẨM ĐI QUA một công đoạn — theo lộ trình KHAI RÕ ở hồ sơ SP
 * (`technical_product_clusters.stages`, 0288). Bản vẽ EQefhMcfPqMFK5B7L6AdUe Q3,
 * duyệt 22/12/2026: từ công đoạn trả lời được "Dán giấy đang áp cho mã nào" mà
 * không phải mở từng lệnh.
 *
 * CHỈ đếm cụm đã khai — cụm chưa khai (stages null) suy theo nhóm vật tư
 * (`lib/stage-route`), khung → Phôi · Hàn · Nguội · Sơn; đếm cả chúng thì Hàn
 * mang mọi SP khung còn Dán giấy vẫn 4, hai nghĩa trong một cột. Màn ghi rõ
 * "khai ở hồ sơ SP". Danh sách và hồ sơ công đoạn dùng CÙNG hàm này.
 */
export type CumKhai = { product_id: string; stages: readonly string[] | null }

export type SpInfo = { code: string; name: string; customer_name: string | null }

export type SpDiQua = SpInfo & {
  product_id: string
  /** Số cụm của SP khai đi qua công đoạn. */
  cum_qua: number
  /** Tổng số cụm của SP (cả cụm chưa khai). */
  cum_tong: number
}

export function spDiQuaTheoCongDoan(
  cums: readonly CumKhai[],
  sp: ReadonlyMap<string, SpInfo>,
): Record<string, SpDiQua[]> {
  const tong = new Map<string, number>()
  for (const c of cums) tong.set(c.product_id, (tong.get(c.product_id) ?? 0) + 1)

  // công đoạn → SP → số cụm qua
  const qua = new Map<string, Map<string, number>>()
  for (const c of cums) {
    for (const st of new Set(c.stages ?? [])) {
      const m = qua.get(st) ?? new Map<string, number>()
      m.set(c.product_id, (m.get(c.product_id) ?? 0) + 1)
      qua.set(st, m)
    }
  }

  const out: Record<string, SpDiQua[]> = {}
  for (const [st, m] of qua) {
    out[st] = [...m]
      .flatMap(([product_id, n]) => {
        const info = sp.get(product_id)
        return info
          ? [{ ...info, product_id, cum_qua: n, cum_tong: tong.get(product_id) ?? n }]
          : []
      })
      .sort((a, b) => a.code.localeCompare(b.code))
  }
  return out
}
