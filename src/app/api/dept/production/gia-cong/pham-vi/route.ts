import { NextResponse } from 'next/server'
import { BadRequest, handle } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { giaCongService } from '@/modules/dept/production/gia-cong.service'

/** Mã SP + cụm của một lệnh — dòng "ngoài phương án" ở màn Ghi phiếu gia công. */
export const GET = handle(async (req: Request) => {
  const user = await authService.requireUser()
  const lsx = new URL(req.url).searchParams.get('lsx') ?? ''
  if (!/^[0-9a-f-]{36}$/i.test(lsx)) throw BadRequest('Thiếu lệnh')
  return NextResponse.json({ pham_vi: await giaCongService.phamVi(user, lsx) })
})
