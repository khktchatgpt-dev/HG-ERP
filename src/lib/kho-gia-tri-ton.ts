import { dungNxt, giaVnd, kyThang, type DongSo } from './kho-nxt'

/**
 * GIÁ TRỊ TỒN trên màn Tồn kho (bản vẽ SWXCvdRe… · B1, Q1 duyệt 02/12/2026).
 *
 * Đơn giá = bình quân gia quyền của Báo cáo tháng (`dungNxt`) cho THÁNG ĐANG CHẠY
 * tính tới hôm nay — Tồn kho, Báo cáo tháng và file Excel ra CÙNG một số. Không
 * dùng đường `giaTriTon` cũ (0193, bình quân mọi lần nhập có giá): nó lệch Báo cáo
 * tháng ở mã có đảo phiếu / kiểm kê.
 *
 * Giá trị = DÙNG ĐƯỢC × đơn giá (không gồm chờ kiểm / khoá). Mã có tồn mà chưa có
 * giá KHÔNG tính là 0: nó đứng riêng ở rổ "Chưa có giá" và câu chân tổng.
 */

const EPS = 1e-9

/** Lần nhập CÓ GIÁ gần nhất của một mã — cho khung mã và cột "Nguồn giá" của Excel. */
export type NguonGia = {
  /** 'don' = theo dòng đơn mua · 'kiem_ke' = tồn đầu kỳ / kiểm kê · 'khac' = phiếu nhập khác. */
  loai: 'don' | 'kiem_ke' | 'khac'
  doc_id: string | null
  doc_code: string | null
  ngay: string
  gia: number
  /** Mã đơn mua khi `loai = 'don'` (đọc từ diễn giải của sổ). */
  po_code: string | null
}

export type GiaMa = { don_gia: number | null; nguon: NguonGia | null }

const PO_RE = /\bPO-\d{4}-\d+\b/

function loaiNguon(d: DongSo): NguonGia['loai'] {
  if (d.po_line_id) return 'don'
  if (d.doc_kind === 'stocktake') return 'kiem_ke'
  return 'khac'
}

/**
 * Đơn giá bình quân + nguồn giá cho MỌI mã từng có dòng sổ, tính tới `homNay`.
 * `dong` = mọi dòng sổ tới hết `homNay` (`nxtRepo.dongSoDen`).
 */
export function giaTheoMa(dong: readonly DongSo[], homNay: string): Map<string, GiaMa> {
  const { tu } = kyThang(homNay)
  const out = new Map<string, GiaMa>()
  for (const r of dungNxt(dong, tu, homNay)) {
    out.set(r.material_id, { don_gia: r.don_gia, nguon: null })
  }
  // Lần nhập có giá gần nhất (bỏ phiếu đảo — nó mang giá của phiếu gốc).
  for (const d of dong) {
    if (d.direction !== 'in' || d.la_dao || d.ngay > homNay) continue
    const gia = giaVnd(d)
    if (gia == null || gia <= 0) continue
    const g = out.get(d.material_id)
    if (!g) continue
    if (g.nguon && g.nguon.ngay > d.ngay) continue
    if (g.nguon && g.nguon.ngay === d.ngay && (g.nguon.doc_code ?? '') > (d.doc_code ?? '')) continue // prettier-ignore
    g.nguon = {
      loai: loaiNguon(d),
      doc_id: d.doc_id,
      doc_code: d.doc_code,
      ngay: d.ngay,
      gia,
      po_code: d.po_line_id ? (d.dien_giai?.match(PO_RE)?.[0] ?? null) : null,
    }
  }
  return out
}

/** Giá trị một dòng: null khi chưa có giá; tồn ≤ 0 thì 0 (không định giá hàng âm). */
export function giaTriDong(qtyOk: number, donGia: number | null): number | null {
  if (qtyOk <= EPS) return 0
  if (donGia == null) return null
  return Math.round(qtyOk * donGia)
}

/** Mã CÓ tồn dùng được mà chưa có đơn giá — rổ "Chưa có giá". */
export const chuaCoGia = (r: { qty_ok: number; don_gia: number | null }) =>
  r.qty_ok > EPS && r.don_gia == null

export type TongGiaTri = {
  /** Σ giá trị các mã có giá (đồng, đã làm tròn từng dòng). */
  gia_tri: number
  /** Số mã có tồn và có giá. */
  co_gia: number
  /** Số mã có tồn mà chưa có giá — KHÔNG nằm trong `gia_tri`. */
  chua_gia: number
}

export function tongGiaTri(
  rows: readonly { qty_ok: number; don_gia: number | null }[],
): TongGiaTri {
  let gia_tri = 0
  let co_gia = 0
  let chua_gia = 0
  for (const r of rows) {
    if (r.qty_ok <= EPS) continue
    if (r.don_gia == null) chua_gia++
    else {
      // Cộng số CHƯA làm tròn rồi mới làm tròn tổng — như Báo cáo tháng (đo 02/12:
      // làm tròn từng dòng lệch Báo cáo tháng 3 đồng trên 13,87 tỷ).
      gia_tri += r.qty_ok * r.don_gia
      co_gia++
    }
  }
  return { gia_tri: Math.round(gia_tri), co_gia, chua_gia }
}

/** Nhãn nguồn giá cho người đọc: "Đơn mua PO-2026-0054", "Tồn đầu kỳ / kiểm kê KK-2026-0008"… */
export function nhanNguon(n: NguonGia | null): string {
  if (!n) return ''
  if (n.loai === 'don') return `Đơn mua ${n.po_code ?? n.doc_code ?? ''}`.trim()
  if (n.loai === 'kiem_ke') return `Tồn đầu kỳ / kiểm kê ${n.doc_code ?? ''}`.trim()
  return `Phiếu nhập ${n.doc_code ?? ''}`.trim()
}
