/**
 * ĐỌC HẾT các dòng thuộc một nhóm id — PostgREST trả tối đa 1.000 dòng mỗi lượt,
 * `.limit(10000)` cũng không vượt được, và phần bị cắt KHÔNG báo lỗi.
 *
 * 25/12/2026: đơn mua lên 1.260 dòng hàng → 72/329 đơn trong sổ Đơn mua hiện
 * trống giá trị vì các dòng của chúng nằm sau dòng thứ 1.000.
 *
 * `q` dựng MỘT lượt đọc cho một lô id và khoảng [from, to]; bắt buộc `.order()`
 * theo cột duy nhất (id) — thiếu thứ tự thì hai trang có thể trùng / sót dòng.
 * Chia lô id vì danh sách uuid đi trên URL.
 */
export const TRANG = 1000
export const LO_ID = 150

type KetQua<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>

/** Đọc hết MỘT truy vấn theo trang — cho chỗ đọc cả bảng, không lọc theo id. */
export async function docHet<T>(
  q: (from: number, to: number) => KetQua<T>,
): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += TRANG) {
    const { data, error } = await q(from, from + TRANG - 1)
    if (error) throw new Error(error.message)
    out.push(...(data ?? []))
    if ((data ?? []).length < TRANG) return out
  }
}

export async function docHetTheoId<T>(
  ids: readonly string[],
  q: (lo: string[], from: number, to: number) => KetQua<T>,
): Promise<T[]> {
  const duyNhat = [...new Set(ids)]
  const los: string[][] = []
  for (let i = 0; i < duyNhat.length; i += LO_ID) los.push(duyNhat.slice(i, i + LO_ID))
  const phan = await Promise.all(los.map((lo) => docHet((from, to) => q(lo, from, to))))
  return phan.flat()
}
