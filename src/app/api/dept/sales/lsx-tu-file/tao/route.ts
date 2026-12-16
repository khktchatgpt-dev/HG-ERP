import { NextResponse } from 'next/server'
import { handle } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { lsxTuFileService } from '@/modules/dept/sales/lsx-tu-file.service'
import { tuFileCreateSchema } from '@/modules/dept/sales/lsx-tu-file.schema'
import { readXlsxForm } from '../form'

/**
 * NHỊP 2: client gửi LẠI file + quyết định của Sale → tạo đơn bán theo PO + lệnh
 * NHÁP. Máy chủ đọc và khớp lại, không tin kết quả khớp của client.
 */
export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const { buffer, name, data } = await readXlsxForm(req)
  const input = tuFileCreateSchema.parse(data ?? {})
  return NextResponse.json(await lsxTuFileService.create(user, buffer, name, input))
})
