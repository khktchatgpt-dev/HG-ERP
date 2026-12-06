/**
 * ẢNH PHIẾU GIAO NCC ↔ PHIẾU NHẬP (B4, 06/12/2026). Ảnh đính vào ĐƠN MUA (loại
 * `delivery_note`); tên tệp mở đầu bằng mã phiếu nhập để trang đơn nối ảnh với
 * đúng lần nhận — sổ tệp không có cột phiếu kho, và thêm cột cần migration.
 */
const SEP = ' · '

export function tenAnhPhieuGiao(docCode: string, tenGoc: string): string {
  const goc = tenGoc.trim() || 'anh.jpg'
  return `${docCode}${SEP}${goc}`.slice(0, 200)
}

/** Mã phiếu ở đầu tên tệp ảnh phiếu giao, không có thì null. */
export function phieuCuaAnh(filename: string): string | null {
  const m = /^([A-Z]{2,4}-\d{4}-\d{3,6}) · /.exec(filename)
  return m ? m[1] : null
}
