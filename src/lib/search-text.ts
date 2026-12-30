/**
 * Chuẩn hoá từ khoá tìm kiếm — PHẢI khớp đúng cách cột `technical_products.
 * search_text` được sinh ra ở migration 0098 (`immutable_unaccent(lower(...))`),
 * nếu không thì phía app gửi xuống một chuỗi mà phía DB không bao giờ khớp.
 *
 * Ba thứ được xử lý, theo đúng ba kiểu gõ hay gặp:
 *  1. DẤU TIẾNG VIỆT — "Ghế" và "ghe" phải cùng ra một kết quả.
 *  2. NHIỀU TỪ — "ghe florenz" tách thành 2 từ rồi AND lại, nên thứ tự gõ không
 *     quan trọng và không đòi hai từ phải liền nhau.
 *  3. KÝ TỰ ĐẶC BIỆT của cú pháp lọc PostgREST (dấu phẩy, ngoặc, sao) — bỏ đi
 *     để người dùng gõ "S0049HG-AL, ghế" không làm vỡ câu truy vấn.
 */

/** Bỏ dấu tiếng Việt + hạ chữ thường. Giống `immutable_unaccent(lower(x))` ở DB. */
export function normalizeSearch(input: string): string {
  return (
    input
      .normalize('NFD')
      // Bỏ toàn bộ dấu thanh + dấu mũ (U+0300–U+036F).
      .replace(/[̀-ͯ]/g, '')
      // đ/Đ không phải là "d + dấu" trong Unicode nên NFD không tách được.
      .replace(/[đĐ]/g, 'd')
      .toLowerCase()
      .trim()
  )
}

/**
 * Cắt từ khoá thành các từ để AND lại với nhau.
 *
 * Bỏ ký tự có nghĩa trong cú pháp `or()` của PostgREST (`,` `(` `)` `*`) — gõ
 * dấu phẩy mà không lọc thì câu lọc bị tách sai chỗ. Giữ lại `-` và `.` vì mã
 * sản phẩm có chúng (`S0049HG-AL`, `21605-217`).
 */
export function searchTokens(input: string, max = 5): string[] {
  return normalizeSearch(input)
    .replace(/[,()*%\\]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, max)
}

/**
 * Kích thước viết đủ kiểu ("1000*800", "1000 × 800", "1000x800") quy về một dạng
 * "1000x800". Không làm thì ô tìm coi "*" là dấu cách, còn "×" và "x" là hai chữ.
 */
export const chuanCo = (s: string) => s.replace(/(\d)\s*[x×*]\s*(?=\d)/gi, '$1x')

/** Từ khoá quá ngắn thì tìm gần đúng chỉ tổ ra nhiễu — "gh" khớp mọi thứ. */
export const worthFuzzy = (input: string): boolean => normalizeSearch(input).length >= 3

/**
 * LỌC TẠI CHỖ (client) theo cùng luật với ô tìm ở server — 06/10/2026.
 *
 * Trước đó các màn danh sách lọc ở trình duyệt bằng `toLowerCase().includes()`:
 * gõ "tan phat" không ra "TÂN PHÁT", gõ "tân phát" bằng bộ gõ ra chữ tổ hợp
 * (NFD) cũng trượt dù trông giống hệt, và hai từ phải liền nhau đúng thứ tự.
 * Người dùng đọc thành "ô tìm bị lỗi gõ". Nay: bỏ dấu, tách từ, MỌI từ phải có
 * mặt ở đâu đó trong các trường của dòng — đúng như `ilike` từng từ trên
 * `search_text` ở server.
 *
 * Trả về một hàm để dựng từ khoá MỘT lần cho cả danh sách, không mỗi dòng một lần.
 */
export function searchMatcher(input: string): (fields: readonly unknown[]) => boolean {
  const toks = searchTokens(input, 8)
  if (toks.length === 0) return () => true
  return (fields) => {
    const hay = normalizeSearch(
      fields
        .filter((v) => v != null && v !== '')
        .map(String)
        .join(' '),
    )
    return toks.every((t) => hay.includes(t))
  }
}

/**
 * XẾP KẾT QUẢ TÌM THEO ĐỘ KHỚP (09/12/2026, Kho: gõ "phi 6 đặc" không ra mã
 * NH-1070 "phi 6 đặc", phải gõ mã). Lọc AND từng từ trúng hàng trăm mã, mà danh
 * sách xếp theo MÃ A→Z rồi cắt 20 dòng — mã có tên trùng khớp nằm ở trang sau.
 * Bậc: trùng mã · trùng tên · mã bắt đầu bằng · tên bắt đầu bằng · tên chứa
 * nguyên cụm · đủ chữ trong tên/mã · còn lại. Cùng bậc thì tên ngắn trước (sát nghĩa hơn), rồi theo mã.
 */
export function bacKhop(code: string, name: string, q: string): number {
  const k = normalizeSearch(q).replace(/\s+/g, ' ')
  if (!k) return 9
  const c = normalizeSearch(code)
  const n = normalizeSearch(name).replace(/\s+/g, ' ')
  if (c === k) return 0
  if (n === k) return 1
  if (c.startsWith(k)) return 2
  if (n.startsWith(k)) return 3
  if (n.includes(k)) return 4
  // Đủ mọi chữ trong TÊN (rời nhau) trước mã chỉ khớp ở trường khác (ghi chú, quy cách…).
  if (k.split(' ').every((t) => n.includes(t) || c.includes(t))) return 5
  return 6
}

export function xepTheoDoKhop<T extends { code: string; name: string }>(
  rows: T[],
  q: string,
): T[] {
  return rows
    .map((r) => ({ r, b: bacKhop(r.code, r.name ?? '', q) }))
    .sort(
      (a, b) =>
        a.b - b.b ||
        (a.r.name ?? '').length - (b.r.name ?? '').length ||
        a.r.code.localeCompare(b.r.code),
    )
    .map((x) => x.r)
}
