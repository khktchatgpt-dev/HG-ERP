'use client'

import { useState } from 'react'

/**
 * TÌM KHẮP MỌI TAB (B2, 22/12/2026 — Kho phản ánh: "khó tìm vì phải chọn mục Tất
 * cả mới tìm được"). Đo 22/12 ở Nhận hàng: màn mở ra đứng ô lịch "Quá hẹn" (42
 * đơn) nên gõ mã một đơn hẹn tuần sau ra 0 dòng — 17 đơn đang về + 28 đơn sắp đặt
 * nằm ngoài ô đó. Sổ Đơn mua cũng vậy: tab NHỚ trên máy, lần trước đứng "Chưa về"
 * thì lần này tìm chỉ trong "Chưa về".
 *
 * Luật cho mọi BỘ CHỌN mà màn tự chọn / tự nhớ (tab, ô lịch, người giữ đơn):
 *   · ô tìm có chữ → bộ chọn tạm về "Tất cả" — tìm là tìm cả kho;
 *   · bấm chọn trong lúc tìm → chỉ thu hẹp lượt tìm đó, KHÔNG ghi đè chỗ đang đứng;
 *   · xoá ô tìm → về đúng chỗ đang đứng trước khi tìm.
 * Các ô lọc người dùng tự chọn (Lệnh, NCC, Nhóm…) giữ nguyên — họ thấy chúng sáng.
 */
export function chonKhiTim<T>(q: string, khiTim: T | null, tatCa: T, dangDung: T): T {
  return q.trim() ? (khiTim ?? tatCa) : dangDung
}

/**
 * Hook của luật trên. Trả `[giá trị hiệu lực, hàm chọn]`: màn dùng giá trị hiệu lực
 * ở MỌI chỗ lọc / đếm / tô sáng, và gắn hàm chọn vào nút. Muốn đặt thẳng chỗ đang
 * đứng (vd. vừa xoá ô tìm trong cùng cú bấm) thì gọi setter gốc của màn.
 */
export function useTimKhap<T>(
  q: string,
  dangDung: T,
  datDangDung: (v: T) => void,
  tatCa: T,
): readonly [T, (v: T) => void] {
  const dangTim = q.trim() !== ''
  const [khiTim, setKhiTim] = useState<T | null>(null)
  // Xoá ô tìm thì bỏ lựa chọn của lượt tìm vừa rồi — điều chỉnh state theo prop
  // ngay lúc vẽ (mẫu React "adjusting state when a prop changes"), không effect.
  const [timTruoc, setTimTruoc] = useState(dangTim)
  if (timTruoc !== dangTim) {
    setTimTruoc(dangTim)
    if (!dangTim) setKhiTim(null)
  }
  return [
    chonKhiTim(q, dangTim ? khiTim : null, tatCa, dangDung),
    dangTim ? setKhiTim : datDangDung,
  ] as const
}
