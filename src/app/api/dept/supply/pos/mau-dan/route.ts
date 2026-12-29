import { z } from 'zod'
import { handle, parseQuery } from '@/server/http'
import { xlsxResponse } from '@/server/xlsx'
import { authService } from '@/modules/core/auth/auth.service'
import { buildMauDanExcel } from '@/modules/dept/supply/mau-dan-excel'
import { PO_TEMPLATES, PO_TEMPLATE_META } from '@/lib/po-template'
import { tenFileXuat } from '@/lib/ten-file-xuat'

const query = z.object({
  template: z.enum(PO_TEMPLATES),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default('VND'), // prettier-ignore
})

/** File Excel mẫu cho hộp "Dán từ Excel" — chỉ có dòng ví dụ, không có dữ liệu thật. */
export const GET = handle(async (req: Request) => {
  await authService.requireUser()
  const { template, currency } = parseQuery(new URL(req.url), query)
  const buf = await buildMauDanExcel(template, currency)
  return xlsxResponse(buf, tenFileXuat('Mẫu dán đơn mua', PO_TEMPLATE_META[template].label)) // prettier-ignore
})
