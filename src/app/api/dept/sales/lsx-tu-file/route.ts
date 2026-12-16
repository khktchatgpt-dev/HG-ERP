import { NextResponse } from 'next/server'
import { handle } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { lsxTuFileService } from '@/modules/dept/sales/lsx-tu-file.service'
import { tuFilePreviewSchema } from '@/modules/dept/sales/lsx-tu-file.schema'
import { readXlsxForm } from './form'

/**
 * NHỊP 1 của "Tạo lệnh từ file Excel": đọc tờ LSX, nhận khách, khớp hồ sơ SP.
 * Không ghi gì. Multipart: `file` + (tuỳ chọn) `data` = { customer_id }.
 */
export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const { buffer, name, data } = await readXlsxForm(req)
  const input = tuFilePreviewSchema.parse(data ?? {})
  return NextResponse.json(
    await lsxTuFileService.preview(user, buffer, name, input.customer_id),
  )
})
