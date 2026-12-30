/**
 * PANEL SỬA VẬT TƯ (khu Mua hàng, 29/09/2026) — phần thuần, có test.
 *
 * Luật tính tiền (barem, ĐVT, xoá ô khi đổi nhóm) nằm ở `useMaterialCore` +
 * `material-form-guards`; file này chỉ thêm hai thứ panel mới cần.
 */

/**
 * DÀI CÂY ĐỌC TỪ TÊN — "Thép ống kẽm phi 15.9x0.6x6m" → 6.
 *
 * Đo 29/09: SAT1231 có kg/m nhưng ô dài cây TRỐNG dù tên ghi "6m" — mỗi đơn
 * sắt theo kg lại phải gõ tay. Chỉ GỢI Ý (người dùng bấm mới điền), không tự
 * ghi: "6m" trong tên đôi khi là chiều dài bó, không phải cây.
 * Chỉ nhận số đứng sau dấu nhân / khoảng trắng và ngay trước "m" rời (không
 * phải "mm", "m2"), trong khoảng cây thật 1–13 m.
 */
export function barLengthFromName(name: string): number | null {
  const re = /(?:^|[\s×xX*])(\d+(?:[.,]\d+)?)\s*m(?![a-zA-Z0-9²])/g
  let last: number | null = null
  for (const m of name.matchAll(re)) {
    const v = Number(m[1].replace(',', '.'))
    if (v >= 1 && v <= 13) last = v
  }
  return last
}

/**
 * MỘT CÂU nói vì sao chưa lưu được — thứ tự = thứ tự người dùng nên gỡ.
 * null = lưu được.
 */
export function saveBlockReason(s: {
  name: string
  unit: string
  unitUnconfirmed: boolean
  /** Đổi đơn vị của mã đã có sổ kho mà chưa bấm xác nhận. */
  unitChangeUnconfirmed?: boolean
  baremUnconfirmed: boolean
  kgOffPct: number | null
  clearedUnconfirmed: string[]
}): string | null {
  if (!s.name.trim()) return 'thiếu tên vật tư'
  if (!s.unit.trim()) return 'thiếu đơn vị ghi sổ kho'
  if (s.unitUnconfirmed)
    return `ĐVT “${s.unit.trim()}” chưa có trong danh mục — xác nhận hoặc chọn lại`
  if (s.unitChangeUnconfirmed)
    return `đổi đơn vị sang “${s.unit.trim()}” khi mã đã có sổ kho — xác nhận hoặc chọn lại`
  if (s.baremUnconfirmed)
    return s.kgOffPct != null
      ? `kg/m lệch ${Math.round(s.kgOffPct * 100)}% so với số đọc từ tên — xác nhận hoặc sửa`
      : 'barem lệch quá ngưỡng — xác nhận hoặc sửa'
  if (s.clearedUnconfirmed.length)
    return `đổi nhóm sẽ xoá ${s.clearedUnconfirmed.join(', ')} — xác nhận xoá`
  return null
}

/**
 * ĐỔI ĐƠN VỊ GHI SỔ KHO của mã đang có (30/12/2026). Phiếu kho và đơn mua chỉ lưu con số,
 * đơn vị đọc từ mã: đổi Con → Kg thì "5 Con" cũ thành "5 Kg", không số nào tự quy đổi.
 * Có sổ kho (hoặc chưa đếm được) thì phải xác nhận; chỉ có đơn mua thì nhắc.
 */
export function doiDonViKho(
  cu: string,
  moi: string,
  dung: { stock: number; po: number } | null,
  co: { quyDoi: boolean },
): { canXacNhan: boolean; cau: string } | null {
  const duoi = co.quyDoi ? ` Các số quy đổi khai theo ${cu} cũng phải khai lại.` : ''
  if (!dung)
    return {
      canXacNhan: true,
      cau: `Chưa đếm được phiếu kho của mã này. Nếu đã có, số cũ giữ nguyên mà đơn vị đổi từ ${cu} sang ${moi}.${duoi}`,
    }
  const cho = [
    dung.stock > 0 ? `${dung.stock.toLocaleString('vi-VN')} dòng sổ kho` : '',
    dung.po > 0 ? `${dung.po.toLocaleString('vi-VN')} dòng đơn mua` : '',
  ].filter(Boolean)
  if (!cho.length) return duoi ? { canXacNhan: false, cau: duoi.trim() } : null
  return {
    canXacNhan: dung.stock > 0,
    cau: `Mã đã có ${cho.join(' và ')}. Số cũ giữ nguyên mà đơn vị đổi từ ${cu} sang ${moi}, ví dụ 5 ${cu} thành 5 ${moi}.${duoi}`,
  }
}
