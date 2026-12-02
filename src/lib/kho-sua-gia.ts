/**
 * ĐIỀN / SỬA ĐƠN GIÁ DÒNG NHẬP KHO — luật thuần (giá trị tồn B2, bản vẽ
 * SWXCvdRe… mục 3, Q3 duyệt 02/12/2026). Dùng chung server (chặn) và khung mã
 * (bày lý do tại chỗ trước khi bấm).
 *
 * Chỉ giá do KHO ghi mới sửa ở Kho: tồn đầu kỳ / kiểm kê, nhận ngoài đơn, phần
 * thừa khi cập nhật số thực tế. Giá theo đơn mua do Cung ứng sửa trên đơn — một
 * số tiền không có hai nơi sửa. Phiếu đảo mang giá phiếu gốc nên không sửa riêng.
 * Ngày chứng từ nằm trong tháng đã chốt thì khoá.
 */

export const LY_DO_GIA = [
  { ma: 'bo_sung', nhan: 'Bổ sung giá còn thiếu' },
  { ma: 'nham', nhan: 'Nhập nhầm giá' },
  { ma: 'hoa_don', nhan: 'Theo hoá đơn nhà cung cấp' },
  { ma: 'khac', nhan: 'Lý do khác' },
] as const
export type MaLyDoGia = (typeof LY_DO_GIA)[number]['ma']
export const nhanLyDoGia = (m: string) => LY_DO_GIA.find((x) => x.ma === m)?.nhan ?? m

/** Một dòng sổ nhập của mã, đủ để quyết sửa được không. */
export type DongNhapGia = {
  id: string
  qty: number
  unit_cost: number | null
  po_line_id: string | null
  /** Ngày chứng từ `YYYY-MM-DD`. */
  ngay: string
  doc_id: string | null
  doc_code: string | null
  doc_kind: string | null
  la_dao: boolean
}

/**
 * Vì sao dòng này KHÔNG sửa giá được ở Kho; null = sửa được.
 * `chotDen` = ngày khoá sổ (cuối tháng chốt mới nhất), null = chưa chốt tháng nào.
 */
export function viSaoKhongSua(
  d: Pick<DongNhapGia, 'po_line_id' | 'la_dao' | 'ngay'>,
  chotDen: string | null,
): string | null {
  if (d.po_line_id) return 'Giá lấy từ đơn mua — nhờ Cung ứng sửa giá trên đơn.'
  if (d.la_dao) return 'Phiếu đảo mang giá của phiếu gốc — sửa ở dòng gốc.'
  if (chotDen && d.ngay <= chotDen) {
    return `Tháng ${d.ngay.slice(5, 7)}/${d.ngay.slice(0, 4)} đã chốt sổ — nhờ Kế toán trưởng mở lại tháng ở Báo cáo tháng.`
  }
  return null
}

/** Giá mới lệch ≥ 3 lần giá tham chiếu → câu cảnh báo (không chặn). */
export function lechGia(moi: number, thamChieu: number | null | undefined): string | null {
  if (!thamChieu || thamChieu <= 0 || moi <= 0) return null
  const k = moi / thamChieu
  if (k >= 3) return `gấp ${k >= 10 ? Math.round(k) : k.toFixed(1).replace('.', ',')} lần giá tham chiếu`
  if (k <= 1 / 3) return `chỉ bằng 1/${Math.round(1 / k)} giá tham chiếu`
  return null
}

/**
 * Dòng mặc định để sửa khi người dùng không chọn: dòng sửa được MỚI NHẤT —
 * ưu tiên dòng còn thiếu giá (điền giá là việc hay gặp nhất).
 */
export function dongMacDinh(ds: readonly DongNhapGia[], chotDen: string | null): DongNhapGia | null {
  const duoc = ds.filter((d) => viSaoKhongSua(d, chotDen) == null && d.qty > 0)
  const xep = (a: DongNhapGia, b: DongNhapGia) =>
    b.ngay.localeCompare(a.ngay) || (b.doc_code ?? '').localeCompare(a.doc_code ?? '')
  return (
    [...duoc].filter((d) => d.unit_cost == null).sort(xep)[0] ??
    [...duoc].sort(xep)[0] ??
    null
  )
}

/**
 * Đọc khối DÁN TỪ EXCEL cho "Điền giá nhiều mã": mỗi dòng có một MÃ (khớp mã trong
 * danh sách, không phân biệt hoa thường) và một ĐƠN GIÁ — cột nào cũng được, cách
 * nhau bằng Tab / ; / nhiều dấu cách. Số theo kiểu VN: "85.000" = 85000, "12,5" = 12,5.
 * Dòng có mã mà không có số > 0, hoặc mã không có trong danh sách → `khongKhop`.
 */
export function docDanGia(
  text: string,
  maCo: readonly string[],
): { gia: Map<string, number>; khongKhop: string[] } {
  const theoKhoa = new Map(maCo.map((m) => [m.trim().toUpperCase(), m]))
  const gia = new Map<string, number>()
  const khongKhop: string[] = []
  for (const dong of text.split(/\r?\n/)) {
    if (!dong.trim()) continue
    const o = dong.split(/\t|;|\s{2,}/).map((x) => x.trim()).filter(Boolean)
    const ma = o.map((x) => theoKhoa.get(x.toUpperCase())).find(Boolean)
    const so = o
      .filter((x) => /^[\d.,\s]+$/.test(x) && /\d/.test(x))
      .map((x) => Number(x.replace(/\s/g, '').replace(/\./g, '').replace(',', '.')))
      .filter((n) => Number.isFinite(n) && n > 0)
    if (ma && so.length > 0) gia.set(ma, so[so.length - 1])
    else khongKhop.push(dong.trim())
  }
  return { gia, khongKhop }
}
