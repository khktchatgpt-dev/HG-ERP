import { z } from 'zod'

/** Số liệu kèm đầu đơn mua: `?ncc=&mau=&lsx=<id>,<id>` — thiếu tham số nào thì bỏ phần đó. */
export const dauDonQuerySchema = z.object({
  ncc: z.uuid().optional(),
  /** Đơn đang sửa — không tính nó là đơn trước của NCC. */
  tru: z.uuid().optional(),
  mau: z.string().max(40).optional(),
  lsx: z
    .string()
    .max(2000)
    .transform((s) => s.split(',').filter(Boolean))
    .pipe(z.array(z.uuid()).max(40))
    .optional(),
})
export type DauDonQuery = z.infer<typeof dauDonQuerySchema>
