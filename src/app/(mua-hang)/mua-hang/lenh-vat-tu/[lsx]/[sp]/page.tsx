import { notFound, redirect } from 'next/navigation'
import { GOC, laUuid, xemHopLe } from '../../vtl.shared'

/**
 * Đường dẫn cũ của màn "một sản phẩm" (B2, 22/12/2026). Từ bản vẽ 3 (23/12/2026)
 * mỗi sản phẩm là một TỜ của màn lệnh — `?sp=<id>` — nên trang này chỉ còn chuyển
 * hướng, để liên kết đã lưu không gãy.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ lsx: string; sp: string }>
  searchParams: Promise<{ xem?: string }>
}) {
  const [{ lsx, sp }, q] = await Promise.all([params, searchParams])
  if (!laUuid(lsx) || !laUuid(sp)) notFound()
  const xem = xemHopLe(q.xem)
  redirect(`${GOC}/${lsx}?sp=${sp}${xem && xem !== 'tat_ca' ? `&xem=${xem}` : ''}`)
}
