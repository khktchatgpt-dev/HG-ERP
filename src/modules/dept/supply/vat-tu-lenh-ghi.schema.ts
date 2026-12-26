import { z } from 'zod'
import { GHI_TOI_DA, GHI_TOI_THIEU } from '@/lib/vat-tu-ghi-lenh'

/**
 * GHI CHÚ / dấu "KHÔNG PHẢI ĐẶT" theo (lệnh × vật tư) — bảng 0332, bản vẽ 7 bước B4.
 * Hình dữ liệu khớp `ThemGhiLenhBody` ở `lib/vat-tu-ghi-lenh` (client dùng chung).
 */

/** Khoá vật tư do `khoaGhiVtl` dựng: theo mã kho (kèm quy cách đã chuẩn hoá) hoặc theo dòng. */
export const KHOA_VT =
  /^(ma:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(:[0-9x.]{1,60})?|dong:[A-Za-z0-9-]{1,100})$/

export const themGhiLenhSchema = z.object({
  khoa: z.string().regex(KHOA_VT, 'Khoá vật tư không hợp lệ'),
  loai: z.enum(['note', 'skip']),
  noiDung: z
    .string()
    .trim()
    .min(GHI_TOI_THIEU, `Gõ ít nhất ${GHI_TOI_THIEU} ký tự`)
    .max(GHI_TOI_DA, `Dài quá ${GHI_TOI_DA} ký tự`),
  tenVt: z.string().trim().max(300).default(''),
})

export type ThemGhiLenhInput = z.infer<typeof themGhiLenhSchema>
