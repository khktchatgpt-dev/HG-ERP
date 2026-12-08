import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { soDaGhiService } from '@/modules/dept/production/so-da-ghi.service'
import { soDaGhiSaveSchema } from '@/modules/dept/production/entries.schema'

/**
 * "Lưu" của ngăn sửa nhanh ở Sổ công đoạn — sửa số trên dòng đã ghi (service gác từng
 * dòng). Trang phiếu lưu qua `api/dept/production/phieu/[id]`. Lượt GET xuất Excel
 * của màn "Sổ theo ngày" đã gỡ cùng màn đó (08/12/2026) — Excel nay ở Phiếu đã ghi.
 */
export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const body = await parseJson(req, soDaGhiSaveSchema)
  const res = await soDaGhiService.save(user, body)
  return NextResponse.json(res)
})
