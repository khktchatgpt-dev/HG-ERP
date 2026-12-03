import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { settingsService } from '@/modules/core/settings/settings.service'
import { docTemplatesService } from '@/modules/core/doc-templates/doc-templates.service'
import { transferDocsService } from '@/modules/dept/production/transfer-docs.service'
import { transferDocCreateSchema } from '@/modules/dept/production/transfer-docs.schema'

/**
 * XEM TRƯỚC PHIẾU GIAO TỔ từ bản đang lập (03/12/2026). Nhận đúng thân gửi của
 * nút "Gửi phiếu", KHÔNG ghi gì; trả props cho `GiaoToSheet` — cùng tờ in với
 * phiếu đã gửi.
 */
export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const input = await parseJson(req, transferDocCreateSchema)
  const [p, company, tpl] = await Promise.all([
    transferDocsService.xemTruoc(user, input),
    settingsService.getAll(),
    docTemplatesService.get('PGT'),
  ])
  return NextResponse.json({ p, company, tpl })
})
