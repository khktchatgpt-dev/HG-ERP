/**
 * ĐỐI CHIẾU VỚI ĐƠN LÚC GHI SỔ PHIẾU NHẬP (11/12/2026 — bản vẽ
 * https://claude.ai/artifact/Vooh3uMGPUkzUAfX7mGJTV, chủ dự án duyệt Q1–Q6).
 *
 * Trước: dòng nhận dư bị chặn, Kho phải bấm chữ cam nhỏ dưới ô để mở hộp lý do,
 * MỘT lý do + MỘT lựa chọn tính tiền cho cả phiếu. Đo 11/12: 0 mã có dung sai
 * > 0, nên dư 1 con cũng chặn. Nay (chép Odoo "Create backorder?" + SAP MIGO
 * quyết theo dòng):
 *
 *  - Q1 Bấm Ghi sổ mà có dòng DƯ ngoài dung sai → hộp "Đối chiếu với đơn". Chỉ
 *    thiếu thì ghi thẳng.
 *  - Q2 Mỗi dòng dư chọn tính tiền / không — KHÔNG điền sẵn (giữ quyết 07/12).
 *  - Q3 Mỗi dòng dư một lý do, chọn trong `LY_DO_DU`, "Khác" thì gõ.
 *  - Q6 Dòng thiếu chỉ để biết; giao bù / chốt thiếu là việc Cung ứng.
 *
 * Thuần, client + server dùng chung: màn dựng hộp và câu chặn, máy chủ dựng ghi
 * chú phiếu + dấu lý do trên dòng sổ bằng CÙNG hàm.
 */

export const LY_DO_DU = [
  { key: 'ncc_chay_du', label: 'NCC chạy dư' },
  { key: 'can_theo_cuon', label: 'Cân theo cuộn' },
  { key: 'giao_bu', label: 'NCC giao bù đợt trước' },
  { key: 'dat_sai_so', label: 'Đơn đặt sai số' },
  { key: 'khac', label: 'Khác…' },
] as const

export type LyDoDuKey = (typeof LY_DO_DU)[number]['key']

/** Lựa chọn của Kho cho một dòng dư. `free` null = chưa chọn (không điền sẵn). */
export type ChonDu = { free: boolean | null; ly_do: LyDoDuKey | ''; khac: string }

export const CHON_DU_TRONG: ChonDu = { free: null, ly_do: '', khac: '' }

/** Gửi lên máy chủ — một mục cho mỗi dòng đơn nhận dư ngoài dung sai. */
export type DuGui = { po_line_id: string; free: boolean; reason: string }

/** Chữ lý do của một lựa chọn — "Khác" lấy chữ gõ; chưa đủ thì rỗng. */
export function lyDoChu(c: ChonDu): string {
  if (c.ly_do === '') return ''
  if (c.ly_do === 'khac') return c.khac.trim()
  return LY_DO_DU.find((x) => x.key === c.ly_do)?.label ?? ''
}

type DongDu = { po_line_id: string; code: string | null; name: string }

/**
 * Dòng dư đầu tiên còn thiếu lựa chọn — câu chặn ở chân hộp nói đúng dòng đó
 * và thiếu gì. null = đủ, ghi sổ được.
 */
export function kiemChonDu(
  du: readonly DongDu[],
  chon: Readonly<Record<string, ChonDu>>,
): { po_line_id: string; message: string } | null {
  for (const d of du) {
    const c = chon[d.po_line_id] ?? CHON_DU_TRONG
    const thieu = [
      c.free == null ? 'phần dư' : null,
      c.ly_do === '' ? 'lý do' : c.ly_do === 'khac' && c.khac.trim() === '' ? 'chữ lý do' : null, // prettier-ignore
    ].filter(Boolean)
    if (thieu.length)
      return {
        po_line_id: d.po_line_id,
        message: `${d.code ?? d.name} chưa chọn ${thieu.join(' và ')}`,
      }
  }
  return null
}

/** Payload gửi máy chủ — chỉ gọi khi `kiemChonDu` đã null. */
export function duGui(
  du: readonly DongDu[],
  chon: Readonly<Record<string, ChonDu>>,
): DuGui[] {
  return du.map((d) => {
    const c = chon[d.po_line_id] ?? CHON_DU_TRONG
    return { po_line_id: d.po_line_id, free: c.free === true, reason: lyDoChu(c) }
  })
}

/** Dấu lý do dư trên dòng sổ — phiếu in (bước 2) đọc lại bằng `docLyDoDu`. */
export const DAU_LY_DO_DU = '[Lý do dư]'

export const ghiChuLyDoDu = (note: string | null | undefined, reason: string): string =>
  [note?.trim(), `${DAU_LY_DO_DU} ${reason.trim()}`].filter(Boolean).join(' · ')

export function docLyDoDu(note: string | null | undefined): string | null {
  if (!note) return null
  const i = note.indexOf(DAU_LY_DO_DU)
  if (i < 0) return null
  return (
    note
      .slice(i + DAU_LY_DO_DU.length)
      .split(' · ')[0]
      .trim() || null
  )
}

/**
 * Ghi chú phiếu khi nhận dư theo từng dòng: "[Nhận vượt] VT-1: NCC chạy dư ·
 * VT-2: Cân theo cuộn (không tính tiền)". Máy chủ ghi, màn xem trước bản in dựng
 * cùng hàm để hai bên một chữ.
 */
export function ghiChuNhanVuot(
  ds: readonly { ma: string; reason: string; free: boolean }[],
): string | null {
  if (!ds.length) return null
  return `[Nhận vượt] ${ds
    .map((d) => `${d.ma}: ${d.reason}${d.free ? ' (không tính tiền)' : ''}`)
    .join(' · ')}`
}
