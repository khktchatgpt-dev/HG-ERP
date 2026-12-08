/** Định dạng dùng chung của các màn khu Thống kê (Sổ công đoạn, Dán sổ, trang phiếu). */
export const fmt = (n: number) => n.toLocaleString('vi-VN')
export const cx = (...xs: (string | false | null | undefined | 0)[]) =>
  xs.filter(Boolean).join(' ')
export const dmy = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
export const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
/** Giờ VN "09:12" từ timestamptz. */
export const gio = (ts: string | null) =>
  ts
    ? new Date(ts).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Ho_Chi_Minh',
      })
    : ''

/** Số trong ô gõ: "1.080", "2,5" — parseSo đọc lại đúng kiểu này. */
export const fmtIn = (n: number) =>
  n.toLocaleString('vi-VN', { maximumFractionDigits: 4 })

/** Kg một số lẻ. */
export const kgTxt = (n: number) =>
  n.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

const THU_DAI = [
  'Chủ nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
]
export const thuDai = (iso: string) => THU_DAI[new Date(`${iso}T00:00:00Z`).getUTCDay()]
