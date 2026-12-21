import { NextResponse } from 'next/server'
import { handle, parseJson, parseQuery } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { materialsService } from '@/modules/dept/warehouse/warehouse.service'
import {
  materialMergePreviewSchema,
  materialMergeSchema,
} from '@/modules/dept/warehouse/warehouse.schema'

/** Hộp Gộp mã — xem trước: điều kiện ✓/✗, thứ sẽ chuyển, tên gợi ý (0326). */
export const GET = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const q = parseQuery(new URL(req.url), materialMergePreviewSchema)
  const xem = await materialsService.mergePreview(user, q.ids, q.keep)
  return NextResponse.json(xem)
})

/** Gộp các mã bỏ vào mã giữ — một giao dịch, vướng điều kiện thì 409 nguyên câu. */
export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const input = await parseJson(req, materialMergeSchema)
  const kq = await materialsService.merge(user, input)
  return NextResponse.json(kq)
})
