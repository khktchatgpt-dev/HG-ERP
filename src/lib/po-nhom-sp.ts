/**
 * GOM DÒNG ĐƠN MUA THEO SẢN PHẨM (14/12/2026, bản vẽ `KSMTZ7fhSnzuTyVyt818Uh`,
 * duyệt Q1–Q8).
 *
 * Đơn bao bì của một lệnh kê 40+ dòng (thùng, thanh V, tấm lót) cho chục SP; in
 * phẳng thì NCC không biết dòng nào thuộc ghế nào. Mỗi dòng mang `for_product`
 * (ô "Thuộc SP"); phiếu in và Excel dựng nhóm từ CÙNG hàm này.
 *
 * - Chỉ gom khi đơn có ≥ 2 tên SP khác nhau (Q2) — đơn một SP hoặc chưa ghi gì
 *   in như cũ.
 * - Nhóm xếp theo lần xuất hiện đầu tiên; trong nhóm giữ thứ tự dòng. Dòng không
 *   ghi tên SP gom vào nhóm "Khác" ở cuối.
 * - STT đánh liền theo thứ tự SAU KHI gom (Q3) — NCC gọi "dòng 17".
 */

export type NhomSp<L> = {
  /** Tên SP như người lập ghi; `null` = nhóm dòng không ghi tên. */
  ten: string | null
  /** SL đơn hàng của SP — chỉ có khi mọi dòng ghi SL đơn hàng đều cùng một số. */
  slDonHang: number | null
  dong: L[]
}

type DongCoSp = { for_product?: string | null; qty_demand?: number | null }

const khoa = (s: string | null | undefined) =>
  (s ?? '').trim().replace(/\s+/g, ' ').toLowerCase()

/** `null` = không gom (đơn dưới 2 tên SP). */
export function nhomTheoSp<L extends DongCoSp>(lines: readonly L[]): NhomSp<L>[] | null {
  const theoKhoa = new Map<string, NhomSp<L>>()
  for (const l of lines) {
    const k = khoa(l.for_product)
    let g = theoKhoa.get(k)
    if (!g) {
      g = { ten: k ? l.for_product!.trim() : null, slDonHang: null, dong: [] }
      theoKhoa.set(k, g)
    }
    g.dong.push(l)
  }
  const coTen = [...theoKhoa.values()].filter((g) => g.ten != null)
  if (coTen.length < 2) return null
  const khac = theoKhoa.get('')
  const nhom = khac ? [...coTen, khac] : coTen
  for (const g of nhom) {
    const sl = new Set(
      g.dong.map((l) => l.qty_demand).filter((v): v is number => v != null && v > 0),
    )
    g.slDonHang = sl.size === 1 ? [...sl][0] : null
  }
  return nhom
}

/** Dòng theo thứ tự in: gom thì nối các nhóm, không gom thì giữ nguyên. */
export function dongTheoThuTuIn<L extends DongCoSp>(lines: readonly L[]): L[] {
  const nhom = nhomTheoSp(lines)
  return nhom ? nhom.flatMap((g) => g.dong) : [...lines]
}
