import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { poFormsService } from '@/modules/dept/supply/po-forms.service'
import { poFormUpdateSchema } from '@/modules/dept/supply/po-forms.schema'

type Ctx = { params: Promise<{ ma: string }> }

/** Sửa bộ cột — `ma` là khoá mẫu có sẵn hoặc id mẫu tự đặt. */
export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const user = await authService.requireUser()
  const { ma } = await params
  await poFormsService.update(user, ma, await parseJson(req, poFormUpdateSchema))
  return NextResponse.json({ ok: true })
})

/** Mẫu có sẵn về bộ cột gốc; mẫu tự đặt thôi dùng. */
export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const user = await authService.requireUser()
  const { ma } = await params
  await poFormsService.remove(user, ma)
  return NextResponse.json({ ok: true })
})
