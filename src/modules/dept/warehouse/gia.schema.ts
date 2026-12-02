import { z } from 'zod'
import { LY_DO_GIA, type MaLyDoGia } from '@/lib/kho-sua-gia'

/** Giá trị tồn B2 (0309): đổi giá một dòng nhập / điền giá nhiều mã. */

const gia = z.number().positive('Đơn giá phải lớn hơn 0').max(1e12, 'Đơn giá quá lớn')

export const suaGiaSchema = z.object({
  movement_id: z.string().uuid(),
  /** Giá người sửa đã thấy — null = dòng đang thiếu giá. */
  gia_cu: z.number().nullable(),
  gia_moi: gia,
  ly_do: z.enum(LY_DO_GIA.map((x) => x.ma) as [MaLyDoGia, ...MaLyDoGia[]]),
  ghi_chu: z.string().trim().max(300).nullish(),
})

export const dienGiaSchema = z.object({
  items: z
    .array(z.object({ material_id: z.string().uuid(), gia }))
    .min(1, 'Chưa điền giá mã nào')
    .max(500),
})
