import Link from 'next/link'
import { soDonMuaUrl } from '@/lib/kho-so-don-mua'

/**
 * "Tìm trong mọi đơn mua →" (B3, 07/12/2026, bản vẽ M3/M5): màn nào chỉ bày một
 * phần đơn (Nhận hàng = đơn đang về, Sổ phiếu = phiếu của kỳ) thì dẫn từ khoá
 * sang sổ Đơn mua — nơi có cả đơn đã về đủ và tìm theo mã / tên vật tư.
 */
export function TimMoiDon({
  q,
  className = 'kh-lnk',
}: {
  q: string
  className?: string
}) {
  const k = q.trim()
  if (!k) return null
  return (
    <Link href={soDonMuaUrl(k, true)} className={className}>
      Tìm “{k}” trong mọi đơn mua →
    </Link>
  )
}
