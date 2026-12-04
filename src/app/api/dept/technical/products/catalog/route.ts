import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { spExcelService } from '@/modules/dept/technical/sp-excel.service'
import { spExcelExportIdsSchema } from '@/modules/dept/technical/sp-excel.schema'

/** `POST {ids}` → các dòng catalog gửi khách (đã lọc trường) cho trang in. */
export const POST = handle(async (req: Request) => {
  await authService.requireUser()
  const body = await parseJson(req, spExcelExportIdsSchema)
  return NextResponse.json({ rows: await spExcelService.catalogRows(body.ids) })
})
