import type { VtlGhiLenh } from './vat-tu-theo-lenh'

/**
 * GHI CHÚ / dấu "KHÔNG PHẢI ĐẶT" theo (lệnh × vật tư) — phần luật thuần dùng chung cho
 * màn Một vật tư (client) và `vat-tu-lenh-ghi.service` (máy chủ). Bảng 0332, bản vẽ 7 B4.
 */

export const GHI_TOI_THIEU = 3
export const GHI_TOI_DA = 1000

/** Thân yêu cầu POST `/api/dept/supply/vat-tu-lenh/<lệnh>/ghi-chu`. */
export type ThemGhiLenhBody = {
  /** `khoaGhiVtl(v)`. */
  khoa: string
  loai: 'note' | 'skip'
  noiDung: string
  /** Tên vật tư lúc ghi. */
  tenVt: string
}

/** Lý do bấm nhanh của "không phải đặt" (bản vẽ 7) — vẫn gõ lý do khác được. */
export const LY_DO_KHONG_DAT = ['Dùng tồn kho', 'Khách cấp'] as const

/** Câu chặn của ô nội dung; null = ghi được. `la` nói đang gõ thứ gì để câu chặn đúng chữ. */
export function loiNoiDungGhi(s: string, la: 'ghi chú' | 'lý do'): string | null {
  const t = s.trim()
  if (t.length === 0) return `Chưa gõ ${la}.`
  if (t.length < GHI_TOI_THIEU) return `Gõ ${la} ít nhất ${GHI_TOI_THIEU} ký tự.`
  if (t.length > GHI_TOI_DA)
    return `Dài quá ${GHI_TOI_DA} ký tự (đang ${t.length}) — rút gọn rồi ghi.`
  return null
}

/**
 * Ai xoá được một dòng: ghi chú thì người ghi (hoặc quản trị); dấu "không phải đặt" thì
 * ai có quyền ghi cũng bỏ được — đó là quyết định của phòng, không của riêng người bấm.
 */
export function duocXoaGhiLenh(
  g: Pick<VtlGhiLenh, 'loai' | 'aiId'>,
  toi: { id: string; admin: boolean },
  duocGhi: boolean,
): boolean {
  if (!duocGhi) return false
  return g.loai === 'skip' || toi.admin || g.aiId === toi.id
}
