/**
 * HOÀN KHO TỪ TỔ — logic thuần của form `/warehouse/nhap/hoan-kho`.
 *
 * 05/12/2026 (chủ dự án duyệt bản vẽ): Kho KHÔNG đi theo lệnh sản xuất nữa. Tổ trả
 * vật tư thừa → thủ kho chọn Tổ trả, tìm vật tư trong cả danh mục, gõ số hoàn. Giá
 * hoàn = giá bình quân hiện tại (phiếu nhập không gõ đơn giá). Không còn "trần
 * theo phần lệnh đã lĩnh" — không có lệnh thì không có trần.
 *
 * Server vẫn là người quyết: `createReceiptDoc` với `hoan_kho` chặn đơn mua / lệnh,
 * `qty_rejected`, và bắt phải có tổ trả.
 */

export type DongHoan = {
  id: string
  code: string
  name: string
  unit: string
  /** Tồn dùng được lúc thêm dòng; null = chưa biết (ngăn phải tự tra). */
  ton: number | null
  qty: number
  note: string
}

export function themDongHoan(
  rows: readonly DongHoan[],
  vt: Pick<DongHoan, 'id' | 'code' | 'name' | 'unit' | 'ton'>,
): { rows: DongHoan[]; index: number; trung: boolean } {
  const i = rows.findIndex((r) => r.id === vt.id)
  if (i >= 0) return { rows: [...rows], index: i, trung: true }
  return {
    rows: [...rows, { ...vt, qty: 0, note: '' }],
    index: rows.length,
    trung: false,
  }
}

export function tinhTongHoan(rows: readonly DongHoan[]): {
  so_dong: number
  tong: number
} {
  let so_dong = 0
  let tong = 0
  for (const r of rows) {
    if (r.qty > 0) {
      so_dong++
      tong += r.qty
    }
  }
  return { so_dong, tong }
}

export type DauPhieuHoan = {
  /** Tổ trả hàng — vào ô "người giao" của mẫu 01-VT. */
  to: string
  /** Nơi trả trong danh mục (0311). */
  recipient_id: string | null
  nguoi_tra: string
  doc_date: string
  note: string
}

export type KiemHoan =
  | { ok: true }
  | {
      ok: false
      reason: 'thieu_to' | 'khong_dong' | 'so_khong_hop_le'
      message: string
      focus: 'to' | 'tim' | number
    }

/** Vì sao CHƯA ghi sổ được — theo thứ tự đọc: đầu phiếu rồi tới lưới. */
export function kiemTruocGhiSoHoan(
  head: DauPhieuHoan,
  rows: readonly DongHoan[],
): KiemHoan {
  if (!head.to.trim()) {
    return { ok: false, reason: 'thieu_to', message: 'Chưa chọn tổ trả', focus: 'to' }
  }
  const iSai = rows.findIndex((r) => !Number.isFinite(r.qty) || r.qty < 0)
  if (iSai >= 0) {
    return {
      ok: false,
      reason: 'so_khong_hop_le',
      message: `Dòng ${iSai + 1} ${rows[iSai].code}: số Hoàn không hợp lệ`,
      focus: iSai,
    }
  }
  if (!rows.some((r) => r.qty > 0)) {
    return {
      ok: false,
      reason: 'khong_dong',
      message:
        rows.length === 0
          ? 'Chưa có dòng nào — tìm vật tư ở ô “Thêm dòng”'
          : 'Chưa dòng nào có số Hoàn',
      focus: rows.length === 0 ? 'tim' : 0,
    }
  }
  return { ok: true }
}
