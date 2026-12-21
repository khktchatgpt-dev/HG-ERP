import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { stageProductsService } from '@/modules/dept/production/stage-products.service'
import { stageProductSetSchema } from '@/modules/dept/production/stage-config.schema'

type Params = { params: Promise<{ code: string }> }

/** Thêm / bỏ một mã đi qua công đoạn — ghi lộ trình cụm ở hồ sơ SP. */
export const POST = handle(async (req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { code } = await params
  const b = await parseJson(req, stageProductSetSchema)
  return NextResponse.json(
    await stageProductsService.set(user, code, b.product_id, b.them),
  )
})
