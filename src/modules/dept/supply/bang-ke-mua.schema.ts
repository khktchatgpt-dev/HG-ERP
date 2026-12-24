import { z } from 'zod'

/**
 * RÀ BẢNG KÊ MUA (bản vẽ 4, 23/12/2026) — một lượt Lưu của MỘT dòng bảng kê (gắn /
 * gỡ mã vật tư, sửa các trường của dòng, đánh dấu đã rà), thêm một dòng, xoá một dòng.
 * Hình dữ liệu khớp `LuuDongBody` · `ThemDongBody` · `XoaDongBody` ở
 * `lib/bang-ke-mua-sua`.
 */

const SO_TOI_DA = 999_999_999
const tron6 = (x: number) => Math.round(x * 1e6) / 1e6
/** Chữ tuỳ chọn: chuỗi rỗng coi như bỏ trống. */
const chuHoacRong = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => (v ? v : null))

/**
 * Các trường của một dòng bảng kê — khớp `TruongDong`. Số định mức từ 0 trở lên, quy
 * đổi lớn hơn 0 (cùng ràng buộc với bảng 0329).
 */
const TRUONG = {
  ten: z.string().trim().min(1).max(200),
  quyCach: chuHoacRong(120),
  dvt: z.string().trim().min(1).max(30),
  dm: z
    .number()
    .min(0)
    .max(SO_TOI_DA)
    .nullable()
    .transform((v) => (v == null ? null : tron6(v))),
  quyDoi: z
    .object({
      so: z.number().gt(0).max(SO_TOI_DA).transform(tron6),
      dvtMua: z.string().trim().min(1).max(40),
    })
    .nullable(),
  /** Lý do không so cần – đặt; null = có so. */
  khongSo: z.string().trim().min(1).max(200).nullable(),
  ghiChu: chuHoacRong(500),
}

/** Lượt Lưu: chỉ các trường ĐỔI — trường nào vắng là giữ nguyên. */
const truongSchema = z.object(TRUONG).partial().strict()
/** Lượt Thêm: đủ mọi trường của dòng mới. */
const truongDaySchema = z.object(TRUONG).strict()

const phienBan = z.string().trim().min(10).max(40)

export const luuDongSchema = z
  .object({
    /** Mốc sửa của dòng lúc người bấm mở ngăn — khác bản đang lưu thì từ chối. */
    phien_ban: phienBan,
    them: z.array(z.string().uuid()).max(20).default([]),
    bo: z.array(z.string().uuid()).max(20).default([]),
    /** Dòng của các sản phẩm khác dùng chung vật tư: nhận cùng lượt đổi mã và trường chung. */
    ap_cho: z.array(z.string().uuid()).max(60).default([]),
    /** true = đánh dấu đã rà · false = bỏ đã rà · null = giữ nguyên. */
    da_ra: z.boolean().nullable().default(null),
    truong: truongSchema.optional(),
  })
  .refine((v) => !v.them.some((id) => v.bo.includes(id)), {
    message: 'Một mã không thể vừa gắn vừa gỡ trong cùng một lượt lưu',
    path: ['bo'],
  })

export type LuuDongInput = z.infer<typeof luuDongSchema>

/** Thêm MỘT dòng vào bảng kê của một sản phẩm (bước 3): có nhóm, tên, ĐVT. */
export const themDongSchema = z.object({
  product_id: z.string().uuid(),
  nhom: z.string().trim().min(1).max(80),
  truong: truongDaySchema,
  /** Mã vật tư gắn cho dòng, như mã đã chọn. */
  ma: z.array(z.string().uuid()).max(20).default([]),
  da_ra: z.boolean().default(false),
})
export type ThemDongInput = z.infer<typeof themDongSchema>

/**
 * Loại vật tư — mã loại của định mức ("NGU_KIM", "PACKAGING") hoặc `ten:…` cho nhóm tên
 * lạ. Không ép khuôn ở đây: loại không hợp lệ thì luật trả câu chặn đọc được.
 */
const maLoai = z.string().trim().min(1).max(80)

/** Xem trước việc cập nhật một loại của bảng kê mua vào định mức hồ sơ. */
export const xemVeHoSoSchema = z.object({
  product_id: z.string().uuid(),
  loai: maLoai,
})
export type XemVeHoSoInput = z.infer<typeof xemVeHoSoSchema>

/**
 * Cập nhật một loại vào định mức hồ sơ: mang `phien` của bản xem trước — bảng kê hoặc
 * hồ sơ vừa có người sửa thì từ chối, không ghi bản người bấm chưa thấy.
 */
export const veHoSoSchema = xemVeHoSoSchema.extend({
  phien: z.string().trim().min(1).max(32),
})
export type VeHoSoInput = z.infer<typeof veHoSoSchema>

/** Xoá một dòng: mang mốc sửa người bấm đã thấy — dòng vừa có người sửa thì từ chối. */
export const xoaDongSchema = z.object({ phien_ban: phienBan })
export type XoaDongInput = z.infer<typeof xoaDongSchema>

/** Ô tra mã của ngăn sửa: tìm trong danh mục vật tư theo mã hoặc tên. */
export const traMaSchema = z.object({
  q: z.string().trim().min(2).max(120),
})
