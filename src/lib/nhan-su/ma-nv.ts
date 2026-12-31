/**
 * MÃ NHÂN VIÊN DẠNG HG (31/12/2026) — "HG-" + 2 số cuối năm vào làm + số thứ tự 3 chữ số
 * trong năm (HG-26051), do Nhân sự cấp trên tờ "Cấp MSNV". KHÁC ID trên máy chấm công (32):
 * ID chỉ nối lượt quẹt với hồ sơ (`hr_device_users`).
 *
 * Không gợi ý "mã kế tiếp": Nhân sự đã cấp tới HG-26095 trong file, ERP chưa có đủ nên số
 * đoán ra sẽ đè lên mã của người khác.
 */
const DANG_MA_HG = /^HG-\d{5}$/

/** Gọn cách gõ: "hg 26051", "HG26051" → "HG-26051". Không nhận ra thì trả nguyên chữ hoa. */
export function chuanMaHg(s: string): string {
  const v = s.trim().toUpperCase()
  const m = /^HG[\s-]*(\d{5})$/.exec(v)
  return m ? `HG-${m[1]}` : v
}

export const laMaHg = (s: string) => DANG_MA_HG.test(s)

export const LOI_MA_HG = 'Mã nhân viên cần dạng HG-26051 (HG, 2 số năm, 3 số thứ tự)'
