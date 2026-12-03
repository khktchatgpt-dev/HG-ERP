import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { NhapPrint } from './NhapPrint'

/**
 * XEM TRƯỚC phiếu giao tổ từ bản ĐANG LẬP — cùng tờ `GiaoToSheet` với
 * `/print/giao-to/[id]` (03/12/2026), như phiếu đặt hàng (10/10/2026).
 */
export default async function GiaoToDraftPage() {
  const user = await authService.currentUser()
  if (!user) redirect('/login')
  return (
    <Suspense>
      <NhapPrint />
    </Suspense>
  )
}
