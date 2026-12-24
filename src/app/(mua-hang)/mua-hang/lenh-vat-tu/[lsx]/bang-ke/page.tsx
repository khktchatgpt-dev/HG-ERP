import { notFound, redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { duocSuaBangKe } from '@/modules/dept/supply/bang-ke-mua.service'
import { duocVeHoSo } from '@/modules/dept/supply/bang-ke-ve-ho-so.service'
import { loadVatTuLenh } from '@/modules/dept/supply/vat-tu-lenh.service'
import { raLocHopLe } from '@/lib/bang-ke-mua-sua'
import { GOC, laUuid, TO_HOI } from '../../vtl.shared'
import { BangKeScreen } from './BangKeScreen'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Mua hàng · Bảng kê mua' }

/**
 * VẬT TƯ THEO LỆNH · trang BẢNG KÊ MUA của một lệnh (bản vẽ 5, duyệt 23/12/2026:
 * https://claude.ai/artifact/8R1LGi1RVU45A5LKHMQNrQ). Quyền vào do layout khu Mua hàng
 * gác; ai vào được cũng XEM được. Cờ `duocSua` (người soạn được đơn mua) mở các nút rà
 * và sửa trên màn — quyền thật kiểm lại ở máy chủ lúc ghi (`bangKeMuaService.luuDong`).
 * Cờ `duocVeHoSo` mở lối "Cập nhật vào hồ sơ ›" trên đầu nhóm (`ngan-ho-so.tsx`).
 *
 * Dùng CHUNG một lượt đọc với trang Theo dõi (`loadVatTuLenh`): bảng kê là của sản phẩm
 * nhưng người rà vẫn cần số cần của lệnh đang mở, số sản phẩm dùng chung một vật tư và
 * câu cần hỏi — đều tính ở cùng một hàm, nên hai trang không thể ra hai số.
 *
 * URL: `?sp=` tờ sản phẩm · `?dong=` mở sẵn một dòng (tới từ "Sửa ở Bảng kê mua" của
 * trang Theo dõi) · `?ra=` ô lọc theo việc rà · `?tab=hoi` danh sách Cần hỏi. Lệnh chưa
 * có bảng kê nào vẫn mở được (24/12/2026): tờ sản phẩm trống có lối "+ Thêm vật tư" để
 * lập bảng kê cho loại hồ sơ chưa có định mức. Chỉ lệnh không có sản phẩm nào mới về
 * trang Theo dõi.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ lsx: string }>
  searchParams: Promise<{ sp?: string; tab?: string; ra?: string; dong?: string }>
}) {
  const [{ lsx }, q, user] = await Promise.all([
    params,
    searchParams,
    authService.requirePageUser(),
  ])
  if (!laUuid(lsx)) notFound()
  const [data, duocSua, duocVe] = await Promise.all([
    loadVatTuLenh(lsx),
    duocSuaBangKe(user),
    duocVeHoSo(user),
  ])
  if (!data) notFound()
  const { sp, dong } = data.kq
  if (sp.length === 0) redirect(`${GOC}/${lsx}`)
  // Tờ mở đầu: sản phẩm đầu tiên đã có bảng kê; chưa sản phẩm nào có thì sản phẩm đầu.
  const dauCoBk = sp.find((s) => s.soDong > 0) ?? sp[0]

  // Dòng mở sẵn quyết luôn tờ: liên kết cũ trỏ một dòng đã xoá thì bỏ qua, mở tờ như thường.
  const dongDau = q.dong ? (dong.find((d) => d.id === q.dong) ?? null) : null
  const toDau = dongDau
    ? dongDau.sp_id
    : q.tab === TO_HOI
      ? TO_HOI
      : q.sp && sp.some((s) => s.id === q.sp)
        ? q.sp
        : dauCoBk.id
  return (
    <BangKeScreen
      key={lsx}
      lenh={{ id: data.lenh.id, code: data.lenh.code }}
      sp={sp}
      dong={dong}
      vatTu={data.kq.vatTu}
      canRa={data.kq.canRa}
      toDau={toDau}
      dongDau={dongDau?.id ?? null}
      // Mở sẵn một dòng thì không bật ô lọc: ô lọc có thể ẩn chính dòng đó.
      raDau={dongDau ? null : raLocHopLe(q.ra)}
      duocSua={duocSua}
      // Cập nhật một loại của bảng kê vào định mức hồ sơ: phải sửa được cả hai phía.
      duocVeHoSo={duocSua && duocVe}
      lichSu={data.lichSu}
      datTheoMa={data.kq.datTheoMa}
    />
  )
}
