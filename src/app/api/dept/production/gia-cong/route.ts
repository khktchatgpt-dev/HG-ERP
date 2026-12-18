import { NextResponse } from 'next/server'
import { handle } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { giaCongService } from '@/modules/dept/production/gia-cong.service'

/** Sổ gia công (B2 Màn 1): mọi phương án mở kèm số và tình trạng. */
export const GET = handle(async () => {
  const user = await authService.requireUser()
  return NextResponse.json(await giaCongService.so(user))
})
