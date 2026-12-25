import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { poFormsService } from '@/modules/dept/supply/po-forms.service'
import { poFormCreateSchema } from '@/modules/dept/supply/po-forms.schema'

/** Tạo mẫu đơn mua từ một mẫu có sẵn (0333). */
export const POST = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const input = await parseJson(req, poFormCreateSchema)
  return NextResponse.json(await poFormsService.create(user, input), { status: 201 })
})
