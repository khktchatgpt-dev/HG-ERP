import { z } from 'zod'

/** Đầu vào các route của luồng Excel SP (09/10/2026). Đường dẫn file tạm do server cấp. */
const pathSchema = z.string().trim().min(1).max(300)

export const spExcelPreviewSchema = z.object({ path: pathSchema })

export const spExcelCommitSchema = z.object({
  path: pathSchema,
  /** Số hàng Excel của lô này (≤ 50). */
  rows: z.array(z.number().int().min(4)).min(1).max(50),
  /** Dòng THÊM MỚI đã ghi ở lô trước — để không cấp mã lần hai. */
  written: z
    .array(z.object({ row: z.number().int(), code: z.string().min(1) }))
    .default([]),
})

export const spExcelFinishSchema = z.object({
  path: pathSchema,
  filename: z.string().trim().min(1).max(200),
  written: z.array(
    z.object({
      row: z.number().int(),
      code: z.string().min(1),
      version: z.string(),
      imageRef: z.string().nullable().optional(),
    }),
  ),
})

export const spExcelExportQuerySchema = z.object({
  /** Mẫu trống. */
  blank: z.string().optional(),
  /** SP của một lệnh SX (mã lệnh). */
  lsx: z.string().trim().max(60).optional(),
  // Bộ lọc thư viện — đúng tham số URL của /thu-vien.
  q: z.string().trim().max(200).optional(),
  kh: z.string().max(200).optional(),
  loai: z.string().max(4).optional(),
  khung: z.string().max(4).optional(),
  /** Trạng thái hồ sơ (0145). */
  hs: z.string().max(20).optional(),
  thieu: z.string().max(20).optional(),
  kt: z.string().optional(),
  tt: z.string().optional(),
  lenh: z.string().optional(),
  mau: z.string().optional(),
  /** Có mẫu chưa treo thẻ (0303) — chip của /thu-vien. */
  the: z.string().optional(),
  /** Khu showroom (0304). */
  khu: z.string().max(4).optional(),
  /** Ảnh đại diện: co / chua. */
  anh: z.string().max(4).optional(),
  /**
   * Mẫu showroom (0303) — nút Xuất ở `/products`: `co` = có mẫu, `chua_the` =
   * có mẫu chưa treo thẻ.
   */
  showroom: z.enum(['co', 'chua_the']).optional(),
})
export type SpExcelExportQuery = z.infer<typeof spExcelExportQuerySchema>

/**
 * Xuất các SP ĐÃ TICK trong Thư viện (POST, không đặt id trong URL — 500 uuid
 * vượt giới hạn URL). Trần 500 khớp trang lấy dữ liệu của xuất theo bộ lọc.
 */
export const spExcelExportIdsSchema = z.object({
  ids: z
    .array(z.string().uuid())
    .min(1, 'Chưa chọn SP nào')
    .max(500, 'Chọn tối đa 500 SP mỗi lần xuất'),
})
export type SpExcelExportIds = z.infer<typeof spExcelExportIdsSchema>
