import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { poTrackingService } from '@/modules/dept/supply/po-tracking.service'
import { resolveIssueSchema } from '@/modules/dept/supply/po-tracking.schema'

type Params = { params: Promise<{ id: string }> }

/** Đóng sự cố kèm cách xử lý (đổi hàng, trả NCC, NCC giao bù…). */
export const POST = handle(async (req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  const { resolution, po_line_id } = await parseJson(req, resolveIssueSchema)
  const r = await poTrackingService.resolveIssue(user, id, resolution, po_line_id ?? undefined)
  return NextResponse.json({ ok: true, ...r })
})
