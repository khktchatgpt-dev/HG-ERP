import Link from 'next/link'
import { authService } from '@/modules/core/auth/auth.service'
import { canAction } from '@/modules/core/rbac/rbac.service'
import { loadDonHang } from '@/modules/dept/warehouse/don-hang.service'
import { todayVn } from '@/lib/date-vn'
import { cheDoMacDinh, khopGiu } from '@/lib/kho-phu-trach'
import { nguoiGiuTheoDon, phamViCuaToi } from '@/modules/dept/warehouse/phu-trach.service'
import { KhoKhung, Rong } from '../../_erp/khung'
import { LA_UUID, URL_DON_HANG } from '../don-hang.shared'
import { DonHangChiTietScreen, type DhTab } from './DonHangChiTietScreen'

export const metadata = { title: 'Kho · Đơn mua của lệnh' }
export const dynamic = 'force-dynamic'

const TABS: readonly DhTab[] = ['don-mua', 'vat-tu', 'phieu-nhap']

/**
 * KHO · TRANG MỘT ĐƠN HÀNG — khuôn D (bản vẽ 8itZyQ2axRhoGZU59peai1, duyệt
 * 01/12/2026). Số từ CÙNG `loadDonHang` với danh sách (lọc một đơn) nên hai trang
 * khớp. Thay trang lệnh cũ `/warehouse/nhap/theo-lenh/[id]` (link cũ chuyển ở proxy).
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ lsxId: string }>
  searchParams: Promise<{ tab?: string }>
}) {
  const [user, { lsxId }, sp] = await Promise.all([
    authService.requirePageUser(),
    params,
    searchParams,
  ])
  const today = todayVn()
  const [data, canEdit, pv] = await Promise.all([
    LA_UUID.test(lsxId) ? loadDonHang(user, today, lsxId) : Promise.resolve(null),
    user.role === 'admin'
      ? Promise.resolve(true)
      : canAction(user, 'warehouse.stock.write'),
    phamViCuaToi(user),
  ])
  const lenh = data?.lenh[0]
  if (!data || !lenh) {
    return (
      <KhoKhung label="Không tìm thấy lệnh">
        <Rong
          tieuDe="Không tìm thấy lệnh này"
          lyDo="Đường dẫn sai hoặc lệnh đã bị xoá."
          tiep={
            <Link href={URL_DON_HANG} className="kh-btn">
              Về danh sách lệnh
            </Link>
          }
        />
      </KhoKhung>
    )
  }
  const tab = (TABS as readonly string[]).includes(sp.tab ?? '')
    ? (sp.tab as DhTab)
    : null

  // Kho giữ từng đơn mua (phụ trách nhóm vật tư, 0305): đơn của người Kho khác chữ
  // nhạt — vẫn hiện, vì trang trả lời "đơn hàng này còn chờ gì" cho CẢ đơn hàng.
  const poIds = [...new Set(data.rows.map((r) => r.po_id))]
  const giuBy = await nguoiGiuTheoDon(poIds, pv.pc, pv.thuKho)
  const toi =
    cheDoMacDinh(
      user.id,
      pv.nguoi,
      [...giuBy.values()].map((g) => g.giu),
    ) === 'toi'
  const giu = Object.fromEntries(
    poIds.map((id) => {
      const g = giuBy.get(id)?.giu ?? []
      return [
        id,
        {
          ten: g
            .map((u) => pv.nguoi.find((n) => n.id === u)?.name)
            .filter(Boolean)
            .join(' · '),
          khac: toi && !khopGiu(g, 'toi', user.id),
        },
      ]
    }),
  )

  return (
    <DonHangChiTietScreen
      lenh={lenh}
      ma={data.ma[lenh.id] ?? []}
      rows={data.rows}
      today={today}
      canEdit={canEdit}
      giu={pv.nguoi.length > 0 ? giu : undefined}
      tab={tab}
    />
  )
}
