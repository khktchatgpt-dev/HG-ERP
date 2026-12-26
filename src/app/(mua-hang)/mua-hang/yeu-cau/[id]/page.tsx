import { notFound, redirect } from 'next/navigation'
import { fileImageSrcMap } from '@/server/file-image'
import { authService } from '@/modules/core/auth/auth.service'
import { isSupplyStaff } from '@/modules/dept/supply/suppliers.service'
import { buildLsxSupplyDetail } from '@/modules/dept/supply/lsx-supply.service'
import { loadLsxBangKe } from '@/modules/dept/supply/lsx-bang-ke.service'
import { trangThaiChoSoat } from '@/modules/dept/supply/lenh-doi.service'
import { todayVn } from '@/lib/date-vn'
import { LenhScreen } from './LenhScreen'
import type { LenhXem } from './lenh.shared'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Tiêu đề tab mang MÃ LỆNH. Người mua mở ba bốn lệnh ra ba bốn tab để so —
 * tab nào cũng "HG Manager" thì phải bấm từng cái mới biết cái nào là cái nào.
 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await authService.requirePageUser()
  const d = await buildLsxSupplyDetail(user, id, todayVn()).catch(() => null)
  return { title: d ? `Mua hàng · ${d.code}` : 'Mua hàng · Lệnh sản xuất' }
}

/**
 * MỘT LỆNH — "lệnh này thiếu gì, đã đặt những đơn nào" (Đợt 3, 15/09/2026).
 *
 * Tới hôm nay, bấm một mã lệnh ở `/mua-hang/yeu-cau` là RỜI KHỎI KHU MỚI sang
 * `/planning/lsx/[id]` — chủ dự án báo đúng. Người mua đang đi một mạch trong
 * khu Mua hàng thì bị đá về vỏ cũ, mất cả thanh điều hướng lẫn mạch việc.
 *
 * KHÔNG VIẾT SERVICE MỚI: `buildLsxSupplyDetail` là đúng thứ màn cũ dùng, nên
 * hai màn không thể nói khác nhau về cùng một lệnh.
 *
 * Câu màn trả lời, theo đúng thứ tự người mua hỏi:
 *   1. còn thiếu mấy mã, là những mã nào   → dải độ phủ + danh sách hụt
 *   2. đã đặt những đơn nào, đơn nào vướng → bảng đơn của lệnh
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ xem?: string; nhap?: string }>
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams])
  // Tab "Cân đối vật tư" đã gỡ (bản rà 8 bước 9, 26/12/2026): câu "lệnh này còn đặt gì"
  // chỉ còn MỘT nơi trả lời là khu Vật tư theo lệnh — địa chỉ cũ chuyển sang đó.
  if (sp.xem === 'can-doi' && UUID.test(id)) redirect(`/mua-hang/lenh-vat-tu/${id}`)
  const xem: LenhXem = sp.xem === 'vat-tu' || sp.xem === 'thay-doi' ? sp.xem : 'don'
  const user = await authService.requirePageUser()
  const today = todayVn()
  const [detail, supplyStaff, bangKe, choSoat] = await Promise.all([
    buildLsxSupplyDetail(user, id, today),
    isSupplyStaff(user),
    // Bảng kê chỉ nạp khi cần (tab Đơn theo vật tư); `?nhap=1` cộng định mức nháp.
    xem === 'vat-tu'
      ? loadLsxBangKe(user, id, today, sp.nhap === '1').catch(() => null)
      : null,
    // Tab Thay đổi: cùng nguồn với số "chờ soát" trên menu; hỏng thì thôi, màn vẫn mở.
    xem === 'thay-doi'
      ? trangThaiChoSoat().then(
          (m) => m.get(id) ?? null,
          () => null,
        )
      : null,
  ])
  if (!detail) notFound()
  /*
    ẢNH SP ĐI QUA ĐƯỜNG DẪN CỐ ĐỊNH `/api/files/<id>/img?s=<chữ ký>`, KHÔNG
    phải URL ký của Storage: URL ký đổi mỗi lần render, nên trình duyệt lẫn
    Vercel coi mỗi lượt xem là một ảnh mới và tối ưu lại từ đầu — đúng cái đã
    đốt hạn mức ở màn thư viện sản phẩm. Chữ ký HMAC ở đây bám theo id nên
    đường dẫn đứng yên qua các lượt vào trang.
  */
  const imageUrls = fileImageSrcMap(detail.products.map((p) => p.image_file_id))
  return (
    <LenhScreen
      lsx={detail}
      today={today}
      imageUrls={imageUrls}
      canEdit={user.role === 'admin' || supplyStaff}
      xem={xem}
      bangKe={bangKe}
      choSoat={choSoat}
    />
  )
}
