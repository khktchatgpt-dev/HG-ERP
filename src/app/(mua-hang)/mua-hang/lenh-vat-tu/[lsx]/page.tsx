import { notFound, redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { duocSuaBangKe } from '@/modules/dept/supply/bang-ke-mua.service'
import { loadKhungLenh } from '@/modules/dept/supply/khung-lenh.service'
import { loadVatTuLenh } from '@/modules/dept/supply/vat-tu-lenh.service'
import { ngayGioVn } from '@/lib/date-vn'
import { duongBangKe, laToKhac, laUuid, TO_HOI, xemHopLe } from '../vtl.shared'
import { LenhScreen } from './LenhScreen'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Mua hàng · Vật tư theo lệnh' }

/**
 * VẬT TƯ THEO LỆNH · trang THEO DÕI của một lệnh (bản vẽ 3 + bản vẽ 5, duyệt
 * 23/12/2026: https://claude.ai/artifact/8R1LGi1RVU45A5LKHMQNrQ). Quyền vào do layout
 * khu Mua hàng gác. Trang CHỈ XEM: cờ `duocSua` (người soạn được đơn mua) chỉ để bày
 * lối "Sửa ở Bảng kê mua" — rà và sửa bảng kê là trang `bang-ke/`.
 *
 * Gửi xuống MỘT lượt cả lệnh (dòng bảng kê + vật tư mức lệnh + đơn ngoài bảng kê + tổng
 * khung theo quy cách của tờ Khung, 24/12/2026): đổi
 * tờ sản phẩm là việc của trình duyệt, tức thì như bấm sang sheet khác của file Excel.
 * Lệnh 6 sản phẩm là 182 dòng + 116 vật tư.
 *
 * Tờ mở đầu: `?sp=` / `?tab=` trên URL; không có thì sản phẩm đầu tiên có số cần
 * (bảng kê mua, hoặc định mức vật tư mua ở hồ sơ sản phẩm — 24/12/2026); lệnh
 * chưa có số cần nào thì mở danh sách đơn đã đặt cho lệnh. `?tab=ra` là đường
 * dẫn của tờ Cần rà trước khi tách trang — chuyển sang danh sách Cần hỏi của Bảng kê mua.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ lsx: string }>
  searchParams: Promise<{ sp?: string; tab?: string; xem?: string }>
}) {
  const [{ lsx }, q, user] = await Promise.all([
    params,
    searchParams,
    authService.requirePageUser(),
  ])
  if (!laUuid(lsx)) notFound()
  if (q.tab === 'ra') redirect(`${duongBangKe(lsx)}?tab=${TO_HOI}`)
  const [data, duocSua, khung] = await Promise.all([
    loadVatTuLenh(lsx, { tuHoSo: true }),
    duocSuaBangKe(user),
    loadKhungLenh(lsx),
  ])
  if (!data) notFound()
  const { sp } = data.kq
  // Sản phẩm đầu tiên có tờ để mở: có bảng kê mua, hoặc hồ sơ có định mức dùng được.
  const dauCoTo = sp.find((s) => s.soDong > 0)
  const toDau = !dauCoTo
    ? q.tab === 'khung'
      ? 'khung'
      : 'ngoai'
    : q.sp && sp.some((s) => s.id === q.sp)
      ? q.sp
      : laToKhac(q.tab)
        ? q.tab
        : dauCoTo.id
  return (
    <LenhScreen
      key={lsx}
      lenh={{
        id: data.lenh.id,
        code: data.lenh.code,
        coBangKe: sp.some((s) => s.soBk > 0),
      }}
      dsLenh={data.dsLenh.map((l) => ({
        id: l.id,
        code: l.code,
        coBangKe: l.coBangKe,
        coHoSo: l.coHoSo,
      }))}
      sp={sp}
      dong={data.kq.dong}
      vatTu={data.kq.vatTu}
      ngoai={data.kq.ngoai}
      khung={khung}
      donKhung={data.donKhung}
      dongKhongSp={data.dongKhongSp}
      capNhat={ngayGioVn(new Date())}
      toDau={toDau}
      xemDau={xemHopLe(q.xem)}
      duocSua={duocSua}
    />
  )
}
