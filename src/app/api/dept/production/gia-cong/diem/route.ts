import { NextResponse } from 'next/server'
import { handle } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { giaCongService } from '@/modules/dept/production/gia-cong.service'

/** Điểm gia công kèm hàng đang giữ + câu chặn ngừng dùng (B2 Màn 5). */
export const GET = handle(async () => {
  await authService.requireUser()
  return NextResponse.json(await giaCongService.diem())
})
