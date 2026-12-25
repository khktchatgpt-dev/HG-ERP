import { z } from 'zod'
import { FORM_LABEL_MAX } from '@/lib/po-form'
import { PO_TEMPLATES } from '@/lib/po-template'

/** Mẫu đơn mua tự sửa (0333) — luật bộ cột nằm ở `loiBoCot` (lib/po-form). */
const columns = z
  .array(
    z.object({
      key: z.string().min(1).max(40),
      label: z.string().trim().max(FORM_LABEL_MAX).optional(),
      kind: z.enum(['text', 'number']).optional(),
    }),
  )
  .min(1)
  .max(40)
const name = z.string().trim().min(2, 'Tên mẫu cần ít nhất 2 ký tự').max(80)

export const poFormCreateSchema = z.object({
  base_template: z.enum(PO_TEMPLATES),
  name,
  columns,
})
export const poFormUpdateSchema = z.object({ name: name.optional(), columns })

export type PoFormCreate = z.infer<typeof poFormCreateSchema>
export type PoFormUpdate = z.infer<typeof poFormUpdateSchema>
