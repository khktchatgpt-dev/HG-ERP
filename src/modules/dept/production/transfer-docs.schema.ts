import { z } from 'zod'
import { defaultAssemblyLineId } from '@/lib/default-assembly'
import { finishRowLineId } from '@/lib/finish-stages'

/**
 * PHIẾU GIAO TỔ (PGT, 0289) — B4 của docs/san-xuat-cau-hinh-thiet-ke.md.
 * Hai nhịp: tổ giao lập → tổ nhận xác nhận. Huỷ khi chưa nhận; đã nhận thì
 * chỉ đảo bằng phiếu ngược. Số lượng dương; chênh khi nhận bắt lý do (kiểm ở
 * service vì ở đây chưa biết số giao).
 */

const stageCode = z.string().trim().min(1).max(50)

/**
 * id dòng giao: dòng thật (uuid) HOẶC cụm mặc nhiên chưa vật chất hoá
 * (`default-asm:<uuid dòng SP>`, lib/default-assembly) — service sinh dòng
 * thật lúc lập phiếu (06/11/2026), như Ghi sản lượng làm ở lượt ghi đầu.
 * Bộ thành phẩm chưa ghi sổ (`finish:<uuid dòng SP>`) đi cùng đường (03/12/2026).
 */
const lineComponentId = z
  .string()
  .trim()
  .refine(
    (v) =>
      z
        .string()
        .uuid()
        .safeParse(defaultAssemblyLineId(v) ?? finishRowLineId(v) ?? v).success,
    'id dòng giao không hợp lệ',
  )

export const transferDocCreateSchema = z
  .object({
    production_order_id: z.string().uuid(),
    from_stage: stageCode,
    from_team_id: z.string().uuid(),
    to_stage: stageCode,
    to_team_id: z.string().uuid(),
    entry_date: z.string().date(),
    note: z.string().trim().max(500).optional().nullable(),
    /** Người giao / nhận hàng thật — gõ tự do, mặc định tổ trưởng (0310, Q4 02/12/2026). */
    giver_name: z.string().trim().max(100).optional().nullable(),
    receiver_name: z.string().trim().max(100).optional().nullable(),
    /**
     * NHẬN MỘT NHỊP (chủ dự án chốt 10/12/2026: Thống kê ghi hộ cả hai phía):
     * phiếu ra đời ở trạng thái đã nhận, số nhận = số giao từng dòng. Nhận lệch
     * thì bỏ cờ này rồi nhận ở trang phiếu (đường hai nhịp vẫn giữ).
     */
    nhan_ngay: z.boolean().optional(),
    /** Phiếu GIAO BÙ cho dòng chênh Thiếu (B3) — nhận xong thì dòng chênh đóng. */
    diff_id: z.string().uuid().optional().nullable(),
    /** Phiếu GIAO LẠI hàng đã sửa — trỏ phiếu trả lỗi PTL (B4). */
    repair_doc_id: z.string().uuid().optional().nullable(),
    lines: z
      .array(
        z.object({
          component_id: lineComponentId,
          qty: z.coerce.number().positive('SL giao phải > 0'),
          /** Ghi chú dòng (in lên phiếu) — "tổ đếm lại", "thiếu 2 cây"… */
          note: z.string().trim().max(200).optional().nullable(),
        }),
      )
      .min(1, 'Phiếu phải có ít nhất một dòng')
      // 02 ROSCO có 790 chi tiết Phôi — trần 200 làm phiếu giao cả lệnh báo lỗi (02/12/2026).
      .max(1000, 'Một phiếu tối đa 1.000 dòng — tách thành hai phiếu'),
  })
  .superRefine((d, ctx) => {
    if (d.from_stage === d.to_stage) {
      ctx.addIssue({
        code: 'custom',
        path: ['to_stage'],
        message: 'Công đoạn nhận phải khác công đoạn giao',
      })
    }
    const seen = new Set<string>()
    for (const l of d.lines) {
      if (seen.has(l.component_id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['lines'],
          message: 'Một dòng ghi hai lần trong cùng phiếu — gộp số lại',
        })
        break
      }
      seen.add(l.component_id)
    }
  })
export type TransferDocCreateInput = z.infer<typeof transferDocCreateSchema>

/** Nhận ĐỦ nhiều phiếu một lượt (B2, Q3 03/12/2026) — nhận lệch thì mở từng phiếu. */
export const transferNhanDuSchema = z.object({
  ids: z.array(z.string().uuid()).min(1, 'Chưa chọn phiếu nào').max(100),
  receiver_name: z.string().trim().max(100).optional().nullable(),
})

/** Bốn hành động trên một phiếu — một route, phân biệt bằng `action`. */
export const transferDocActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('nhan'),
    /**
     * Người nhận hàng thật (0310). BẮT BUỘC khi NHẬN HỘ — Thống kê bấm thay tổ
     * nhận vì tổ trưởng không có tài khoản (Q2 bản vẽ C3CFrTWY…, 02/12/2026).
     */
    receiver_name: z.string().trim().max(100).optional().nullable(),
    /** Bỏ trống = NHẬN ĐỦ (received = qty mọi dòng). */
    lines: z
      .array(
        z.object({
          transfer_id: z.string().uuid(),
          /** ĐẠT (C1 12/12/2026 — cột cũ giữ nghĩa số vào khả dụng tổ sau). */
          received_qty: z.coerce.number().min(0, 'SL nhận không âm'),
          /** LỖI (0318, B2) — hàng về tổ nhận nhưng không dùng được; bắt lý do. */
          defect_qty: z.coerce.number().min(0, 'Lỗi không âm').optional(),
          /** Mã lý do lỗi (`LY_DO_LOI`, lib/pgt-nhan). */
          defect_reason: z.string().trim().max(30).optional().nullable(),
          /** Ghi chú dòng: lý do Thừa / lỗi "khác" / đếm lại… */
          diff_reason: z.string().trim().max(200).optional().nullable(),
        }),
      )
      .max(1000)
      .optional(),
  }),
  /**
   * SỬA SỐ GIAO (03/12/2026) — chỉ khi phiếu CÒN CHỜ NHẬN, tổ giao / người lập.
   * Gửi những dòng đổi; qty = 0 là bỏ dòng khỏi phiếu. Bắt lý do. Đã nhận thì
   * không sửa — đảo rồi lập phiếu mới.
   */
  z.object({
    action: z.literal('sua'),
    reason: z.string().trim().min(3, 'Sửa số giao phải ghi lý do').max(200),
    lines: z
      .array(
        z.object({
          transfer_id: z.string().uuid(),
          qty: z.coerce.number().min(0, 'SL giao không âm'),
        }),
      )
      .min(1, 'Chưa đổi số dòng nào')
      .max(1000),
  }),
  z.object({
    action: z.literal('huy'),
    reason: z.string().trim().min(1, 'Huỷ phải ghi lý do').max(200),
  }),
  z.object({
    action: z.literal('dao'),
    reason: z.string().trim().min(1, 'Đảo phải ghi lý do').max(200),
    /** Bỏ trống = đảo TRỌN số đã nhận của mọi dòng. */
    lines: z
      .array(
        z.object({
          transfer_id: z.string().uuid(),
          qty: z.coerce.number().positive('SL đảo phải > 0'),
        }),
      )
      .max(1000)
      .optional(),
  }),
])
export type TransferDocActionInput = z.infer<typeof transferDocActionSchema>

export const transferSourceQuerySchema = z.object({
  lsx: z.string().uuid(),
  /** Bỏ trống = nguồn của MỌI công đoạn một lượt (Lập phiếu đổi tổ không tải lại). */
  stage: stageCode.optional(),
})
export const transferInboxQuerySchema = z.object({
  lsx: z.string().uuid().optional(),
})
