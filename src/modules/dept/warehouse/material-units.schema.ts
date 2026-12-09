import { z } from 'zod'

/** Bảng gõ "Đơn vị khác" (0314) — server GIẢI LẠI bằng `giaiDong`, không nhận factor từ client. */
export const materialUnitsSchema = z.object({
  dong: z
    .array(
      z.object({
        unit: z.string().max(30),
        n: z.string().max(30),
        ve: z.string().max(30),
        dao: z.boolean(),
        /** 0316 — vắng thì máy chủ đoán theo cặp đơn vị (`doanLoai`). */
        loai: z.enum(['co_dinh', 'uoc_luong']).optional(),
      }),
    )
    .max(20),
})
