import { NextResponse } from 'next/server'
import { handle } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { hoSoNvService } from '@/modules/dept/hr/cham-cong/ho-so-nv.service'
import { todayVn } from '@/lib/date-vn'

/** Tab "Mã máy chưa ghép" của Hồ sơ nhân viên: mã quẹt 45 ngày chưa thuộc hồ sơ nào. */
export const GET = handle(async () => {
  const user = await authService.requireUser()
  return NextResponse.json(await hoSoNvService.maChuaGhep(user, todayVn()))
})
