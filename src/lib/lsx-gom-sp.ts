/**
 * GOM DÒNG LỆNH THEO SP GỐC (15/12/2026, bản vẽ `UCvXuLuGfnmEVKXQRvLrUP`, duyệt Q1–Q6).
 *
 * Lệnh hàng bù (LAURA 03/26-27) có 150 dòng là CHI TIẾT của 21 SP gốc; lệnh thường
 * (ROSCO 02) tách một SP thành nhiều dòng theo đợt xuất. Lưới phẳng bày chúng liền
 * nhau dưới cùng mã mà không hàng nào nói chúng thuộc SP nào. Hàm này chia các dòng
 * của MỘT nhóm (PO) thành khối:
 *
 *  · Q1 — SP có ≥ 2 dòng trong nhóm → một khối có hàng đầu SP; SP một dòng giữ nguyên
 *    (22/24 lệnh đang chạy không đổi gì).
 *  · Q3 — hàng đầu chỉ cộng SL khi mọi dòng cùng ĐVT; khác ĐVT thì `qty = null`.
 *  · Q2 — `tenNgan` bỏ phần " - <tên SP>" lặp ở cuối tên chi tiết.
 *
 * Thuần, dùng chung màn Lệnh SX (client) và phiếu in (server).
 */

export type GomLine = {
  product_code: string
  customer_item_code: string | null
  unit: string
  qty: number
}

/** Thông tin hồ sơ SP gốc (tra theo mã HG) — thiếu thì hàng đầu dựng từ dòng. */
export type SpInfo = {
  name: string | null
  image_file_id: string | null
  customer_item_code: string | null
}

export type SpHead = {
  /** Mã HG của SP gốc (= product_code chung của các dòng). */
  code: string
  /** Mã khách gốc: phần trước dấu "." chung của mã chi tiết (1705778.P1 → 1705778). */
  root: string | null
  /** Số dòng trong khối. */
  count: number
  /** ĐVT chung, null khi các dòng khác ĐVT. */
  unit: string | null
  /** Tổng SL — chỉ khi cùng ĐVT (Q3). */
  qty: number | null
}

export type GomBlock<L> = { sp: SpHead | null; lines: L[] }

/** Mã khách gốc chung của các dòng, hoặc null nếu không chung. */
export function maGoc(codes: (string | null)[]): string | null {
  const roots = codes.map((c) => (c ?? '').trim().split('.')[0]).filter(Boolean)
  if (roots.length !== codes.length) return null
  return roots.every((r) => r === roots[0]) ? roots[0] : null
}

/**
 * Chia dòng của một nhóm thành khối theo SP gốc. Giữ thứ tự xuất hiện ĐẦU TIÊN của
 * mỗi SP; dòng của cùng SP nằm rời nhau được kéo về chung khối. Dòng không mã SP
 * đứng riêng.
 */
export function gomTheoSp<L extends GomLine>(lines: L[]): GomBlock<L>[] {
  const order: string[] = []
  const byKey = new Map<string, L[]>()
  lines.forEach((l, i) => {
    const code = l.product_code.trim()
    const key = code ? `sp:${code}` : `dong:${i}`
    if (!byKey.has(key)) {
      byKey.set(key, [])
      order.push(key)
    }
    byKey.get(key)!.push(l)
  })
  return order.map((key) => {
    const ls = byKey.get(key)!
    if (ls.length < 2) return { sp: null, lines: ls }
    const unit = ls.every((x) => x.unit === ls[0].unit) ? ls[0].unit : null
    return {
      sp: {
        code: ls[0].product_code.trim(),
        root: maGoc(ls.map((x) => x.customer_item_code)),
        count: ls.length,
        unit,
        qty: unit === null ? null : ls.reduce((s, x) => s + x.qty, 0),
      },
      lines: ls,
    }
  })
}

/**
 * Tên chi tiết dưới hàng SP (Q2): bỏ đuôi " - <tên SP>" — "Khung ngồi - Ghế Hali dây dù
 * màu đen" → "Khung ngồi". Chỉ cắt ở " - " có khoảng trắng hai bên ("Bộ phụ kiện (A-C)"
 * giữ nguyên); không có thì trả nguyên văn.
 */
export function tenNgan(name: string | null): string {
  const s = (name ?? '').trim()
  const i = s.lastIndexOf(' - ')
  return i > 0 ? s.slice(0, i).trim() : s
}

/**
 * Chọn hồ sơ cho từng mã HG từ kết quả tra (tra theo mã HG HOẶC mã khách nên có thể
 * ra nhiều hồ sơ): khớp đúng `code` (không phân biệt hoa thường) trước.
 */
export function spInfoTheoMa(
  codes: string[],
  rows: (SpInfo & { code: string })[],
): Record<string, SpInfo> {
  const out: Record<string, SpInfo> = {}
  for (const c of codes) {
    const k = c.trim().toLowerCase()
    const hit =
      rows.find((r) => r.code.toLowerCase() === k) ??
      rows.find((r) => (r.customer_item_code ?? '').toLowerCase() === k)
    if (hit)
      out[c] = {
        name: hit.name,
        image_file_id: hit.image_file_id,
        customer_item_code: hit.customer_item_code,
      }
  }
  return out
}

/** Mã HG của các SP có ≥ 2 dòng trong cùng nhóm — chỉ cần tra hồ sơ cho chúng. */
export function maCanTra(groups: { lines: GomLine[] }[]): string[] {
  const out = new Set<string>()
  for (const g of groups) for (const b of gomTheoSp(g.lines)) if (b.sp) out.add(b.sp.code)
  return [...out]
}

/**
 * Tiền tố chung của tên nước ngoài các chi tiết trong một khối SP (Q4 phiếu in, 16/12/2026):
 * "Hali Rope Chair, Black - HG - Seat frame" + "… - Base frame" → "Hali Rope Chair, Black
 * - HG". Chỉ cắt ở " - " có khoảng trắng hai bên, cần ≥ 2 tên khác rỗng và mọi tên còn
 * lại phần riêng sau khi cắt; không thì null (in nguyên văn).
 */
export function tienToChung(names: (string | null)[]): string | null {
  const xs = names.map((n) => (n ?? '').trim())
  if (xs.length < 2 || xs.some((x) => !x)) return null
  let p = xs[0]
  for (const x of xs) {
    let i = 0
    while (i < p.length && i < x.length && p[i] === x[i]) i++
    p = p.slice(0, i)
  }
  const cut = p.lastIndexOf(' - ')
  if (cut <= 0) return null
  const head = p.slice(0, cut).trim()
  return xs.every((x) => x.slice(cut + 3).trim()) ? head : null
}

/** Bỏ tiền tố chung (kèm " - ") khỏi một tên; không bắt đầu bằng nó thì trả nguyên văn. */
export function catTienTo(name: string | null, head: string | null): string {
  const s = (name ?? '').trim()
  if (!head) return s
  const pre = `${head} - `
  return s.startsWith(pre) ? s.slice(pre.length).trim() : s
}

/**
 * Kế hoạch gộp ô theo chiều dọc (Q1–Q3 phiếu in, 16/12/2026): các ô LIỀN NHAU cùng chữ
 * (khác rỗng) gộp làm một — trả `span[i]` = số hàng ô đầu khối chiếm, 0 = ô bị gộp
 * (không vẽ), 1 = đứng riêng. `moi[i]` = true thì hàng i không được gộp vào hàng trên.
 */
export function gopO(texts: string[], moi: boolean[] = []): number[] {
  const span = texts.map(() => 1)
  let start = 0
  for (let i = 1; i <= texts.length; i++) {
    const same =
      i < texts.length && !moi[i] && texts[i] !== '' && texts[i] === texts[start]
    if (same) continue
    if (i - start > 1) {
      span[start] = i - start
      for (let j = start + 1; j < i; j++) span[j] = 0
    }
    start = i
  }
  return span
}
