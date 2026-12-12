import { z } from 'zod'

/** Đóng một dòng chênh (B3) — giao bù đi trang Lập phiếu, không qua đây. */
export const chenhXuLySchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('xu_ly'),
    cach: z.enum(['tra_sua', 'phe', 'chap_nhan']),
    reason: z.string().trim().min(3, 'Ghi lý do (ít nhất 3 ký tự)').max(300),
  }),
  z.object({
    action: z.literal('mo_lai'),
    reason: z.string().trim().min(3, 'Ghi lý do mở lại').max(300),
  }),
])
export type ChenhXuLyBody = z.infer<typeof chenhXuLySchema>
export type ChenhXuLyInput = { cach: 'tra_sua' | 'phe' | 'chap_nhan'; reason: string }
