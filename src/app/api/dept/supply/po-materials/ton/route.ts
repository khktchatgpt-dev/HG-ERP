import { NextResponse } from 'next/server'
import { z } from 'zod'
import { handle, parseQuery } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { tonKhiMua } from '@/modules/dept/supply/ton-khi-mua.service'

const querySchema = z.object({
  /** Lệnh của đơn đang soạn (cách nhau dấu phẩy) — không tự giữ chỗ chống lại chính mình. */
  lsx: z.string().trim().max(2000).optional(),
  /** Đơn đang sửa — không tính là "đang về" của chính nó. */
  tru: z.string().uuid().optional(),
})

/** Phần giữ cho lệnh khác + hàng đang về theo vật tư, đọc một lần khi mở màn soạn. */
export const GET = handle(async (req: Request) => {
  await authService.requireUser()
  const { lsx, tru } = parseQuery(new URL(req.url), querySchema)
  return NextResponse.json(await tonKhiMua(lsx?.split(',').filter(Boolean) ?? [], tru))
})
