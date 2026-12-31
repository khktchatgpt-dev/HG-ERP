import { khongDau } from './ghep-ten'

/**
 * MÃ QUẸT MÁY CHƯA CÓ HỒ SƠ — đưa vào file xuất như một "người" tạm (27/10/2026).
 *
 * ERP không tự tạo nhân viên từ máy (15/10/2026: tên máy đẻ ra 139 hồ sơ rác), nên người mới
 * quẹt máy mà Nhân sự chưa lập hồ sơ thì Bảng công không có dòng — và file Chi tiết / Tổng hợp
 * cũng thiếu họ (27/10: 3 người mới, 6 mã, chị Nhân sự "xuất file phải đầy đủ"). Nay các mã đó
 * đi vào file ở nhóm cuối `NHOM_CHUA_GHEP`, tên ghi đúng như máy ghi, để Nhân sự thấy mà ghép.
 *
 * ID trên máy KHÔNG phải mã nhân viên (31/12/2026): máy mới đánh 1–143, trùng số với mã cũ của
 * người khác. Nên mã tạm ghi "ID 5", không bao giờ đụng khoá `ma|ngày` của nhân viên mã 5. Trước
 * đó các ID trùng số bị bỏ khỏi file, người đi làm thật mà Nhân sự không thấy.
 */
export const NHOM_CHUA_GHEP = '(mã máy chưa có hồ sơ)'

type DongVao = {
  ngay: string
  ma: string
  ten: string
  daGhep: boolean
  luot: { gio: string }[]
  soLuotTho: number
}

/**
 * Chỉ các dòng CHƯA ghép, đổi `ma` thành "ID n" và đánh dấu đã ghép để `tinhKyGioCong` nhận.
 * Cùng ID, cùng tên, cùng ngày ở hai máy (.204 vào, .205 ra) là một người → gộp lượt. Một số
 * mang nhiều tên (máy cũ ↔ máy mới) là nhiều người → mã tạm kèm tên để không trộn giờ.
 */
export function dongChuaGhep<T extends DongVao>(dong: T[]): T[] {
  const chua = dong.filter((r) => !r.daGhep)
  const tenCua = new Map<string, Set<string>>()
  for (const r of chua) {
    const s = tenCua.get(r.ma) ?? new Set<string>()
    tenCua.set(r.ma, s.add(khongDau(r.ten)))
  }
  const out = new Map<string, T>()
  for (const r of chua) {
    const ten = khongDau(r.ten)
    const ma = `ID ${r.ma}${tenCua.get(r.ma)!.size > 1 && ten ? ` ${ten}` : ''}`
    const k = `${ma}|${r.ngay}`
    const co = out.get(k)
    out.set(k, {
      ...r,
      ma,
      daGhep: true,
      luot: [...(co?.luot ?? []), ...r.luot].sort((a, b) => a.gio.localeCompare(b.gio)),
      soLuotTho: (co?.soLuotTho ?? 0) + r.soLuotTho,
    })
  }
  return [...out.values()]
}

/** Danh sách "người" tạm từ các dòng của `dongChuaGhep`: mỗi mã tạm một người, tên như máy ghi. */
export function nhanSuChuaGhep(
  dong: { ma: string; ten: string }[],
): { ma: string; ten: string; boPhan: string }[] {
  const m = new Map<string, string>()
  for (const r of dong) if (!m.get(r.ma)) m.set(r.ma, r.ten.trim())
  return [...m]
    .sort(([a], [b]) => a.localeCompare(b, 'vi', { numeric: true }))
    .map(([ma, ten]) => ({
      ma,
      ten: ten || '(máy không ghi tên)',
      boPhan: NHOM_CHUA_GHEP,
    }))
}
