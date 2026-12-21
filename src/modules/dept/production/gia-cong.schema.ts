import { z } from 'zod'

/**
 * Phiếu gia công (B2, 0324). Một nhịp (Q6): lưu là vào sổ. Dòng trỏ một phương án
 * (`plan_id`) hoặc mang `moi` = khoản chưa có phương án → máy chủ tự tạo (Q2).
 * Chuyển điểm: `to_plan_id` trống thì máy chủ tìm / tự tạo phương án của điểm đến (B2-6).
 */
const so = z.number().min(0).max(10_000_000)
const ngay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng yyyy-mm-dd')
const chu = (n: number) => z.string().trim().max(n).nullable().optional()
/** Lý do trả nguyên (B3, 0328) — cùng danh sách `LY_DO_TRA` của lib/gia-cong-so. */
const lyDoTra = z.enum(['phoi_loi', 'thieu_phoi', 'rut_ve', 'khac']).nullable().optional()

const khoanMoi = z.object({
  lsx_id: z.string().uuid(),
  product_code: z.string().trim().min(1).max(80),
  cluster_name: z.string().trim().min(1).max(200).nullable(),
  stage_from: z.string().trim().min(1).max(60),
  stage_to: z.string().trim().min(1).max(60),
})

export const phieuGiaCongLineSchema = z
  .object({
    plan_id: z.string().uuid().nullable().optional(),
    moi: khoanMoi.nullable().optional(),
    to_plan_id: z.string().uuid().nullable().optional(),
    qty: so.default(0),
    defect_qty: so.default(0),
    /** Trả nguyên (B3) — chỉ phiếu nhận. */
    returned_qty: so.default(0),
    return_reason: lyDoTra,
    signed_qty: so.nullable().optional(),
    note: chu(300),
  })
  .refine(
    (l) => !!l.plan_id !== !!l.moi,
    'Dòng phải trỏ một phương án hoặc khai khoản mới',
  )

export const phieuGiaCongSchema = z.object({
  kind: z.enum(['giao', 'nhan', 'chuyen']),
  move_kind: z.enum(['lam_xong', 'nguyen_trang']).nullable().optional(),
  supplier_id: z.string().uuid('Chọn điểm'),
  to_supplier_id: z.string().uuid().nullable().optional(),
  entry_date: ngay,
  partner_name: chu(100),
  paper_no: chu(40),
  note: chu(500),
  lines: z.array(phieuGiaCongLineSchema).min(1, 'Chưa dòng nào').max(300),
})
export type PhieuGiaCongInput = z.infer<typeof phieuGiaCongSchema>

/** Sửa tại chỗ (Q9): đầu phiếu + số / ghi chú từng dòng; dòng vắng mặt = xoá. */
export const phieuGiaCongSuaSchema = z.object({
  entry_date: ngay,
  partner_name: chu(100),
  paper_no: chu(40),
  note: chu(500),
  reason: chu(300),
  lines: z
    .array(
      z.object({
        id: z.string().uuid(),
        qty: so,
        defect_qty: so,
        returned_qty: so.default(0),
        return_reason: lyDoTra,
        signed_qty: so.nullable().optional(),
        note: chu(300),
      }),
    )
    .min(1, 'Phiếu phải còn ít nhất một dòng — muốn bỏ hết thì xoá phiếu')
    .max(300),
})
export type PhieuGiaCongSuaInput = z.infer<typeof phieuGiaCongSuaSchema>

/** Màn 5 — Thống kê sửa điểm (B2-7). */
export const diemSuaSchema = z.object({
  short_name: z.string().trim().min(2, 'Tên gọi ít nhất 2 ký tự').max(80),
  company_name: chu(200),
  contact_name: chu(120),
  contact_phone: chu(40),
  note: chu(300),
})
export type DiemSuaInput = z.infer<typeof diemSuaSchema>

export const diemTrangThaiSchema = z.object({ active: z.boolean() })

/** Báo cáo tháng (B4): `?thang=YYYY-MM[&diem=uuid][&dem=1]`. */
export const giaCongThangQuerySchema = z.object({
  thang: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Tháng dạng YYYY-MM'),
  diem: z
    .string()
    .uuid()
    .optional()
    .or(z.literal('').transform(() => undefined)),
  dem: z.enum(['1']).optional(),
})
