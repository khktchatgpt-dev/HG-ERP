import { authService } from '@/modules/core/auth/auth.service'
import { loadDonHang } from '@/modules/dept/warehouse/don-hang.service'
import { phamViCuaToi } from '@/modules/dept/warehouse/phu-trach.service'
import { DH_RO, type DhRo } from '@/lib/kho-don-hang'
import { todayVn } from '@/lib/date-vn'
import { DonHangScreen, type DhPham } from './DonHangScreen'

export const metadata = { title: 'Kho · Đơn mua theo lệnh' }
export const dynamic = 'force-dynamic'

const PHAM: readonly DhPham[] = ['chay', 'xong', 'all']

/**
 * KHO › ĐƠN MUA THEO LỆNH — danh sách, khuôn C (bản vẽ 3,
 * https://claude.ai/artifact/8itZyQ2axRhoGZU59peai1, Q12–Q16 duyệt 01/12/2026).
 * Chủ dự án: "Kho không quan tâm lịch xuất hàng, chỉ quan tâm các đơn mua của
 * LSX" — mỗi lệnh một dòng, đếm ĐƠN MUA. Lọc nằm trên URL (`?ro=&pham=&khach=
 * &nhom=&chon=`): quay lại từ trang lệnh vẫn đúng chỗ. Nhân viên Kho đã được giao
 * nhóm thì mở sẵn "Nhóm của tôi" (như Tồn kho, 0305).
 */
export default async function DonHangPage({
  searchParams,
}: {
  searchParams: Promise<{
    ro?: string
    pham?: string
    khach?: string
    nhom?: string
    chon?: string
  }>
}) {
  const [user, sp] = await Promise.all([authService.requirePageUser(), searchParams])
  const today = todayVn()
  const [data, pv] = await Promise.all([loadDonHang(user, today), phamViCuaToi(user)])
  const ro: DhRo = (DH_RO as readonly string[]).includes(sp.ro ?? '')
    ? (sp.ro as DhRo)
    : 'cho'
  const pham: DhPham = (PHAM as readonly string[]).includes(sp.pham ?? '')
    ? (sp.pham as DhPham)
    : 'chay'
  const chon = sp.chon && data.lenh.some((l) => l.id === sp.chon) ? sp.chon : null

  // Chuỗi tìm của từng lệnh: số đơn mua, NCC, mã + tên vật tư — "VAI0262" hay
  // "Tân Hoàng Long" ra các lệnh có nó. Chỉ gửi chuỗi, không gửi cả lưới.
  const tim: Record<string, string> = {}
  for (const l of data.lenh) {
    tim[l.id] = [
      ...l.dons.flatMap((d) => [d.po_code, d.supplier]),
      ...(data.ma[l.id] ?? []).flatMap((m) => [m.ma, m.ten]),
    ].join(' ')
  }
  // Nhóm có trên đơn của các lệnh — nhiều mã trước.
  const demNhom = new Map<string, number>()
  for (const l of data.lenh)
    for (const m of data.ma[l.id] ?? [])
      if (m.nhom) demNhom.set(m.nhom, (demNhom.get(m.nhom) ?? 0) + 1)

  return (
    <DonHangScreen
      lenh={data.lenh}
      tim={tim}
      today={today}
      ro={ro}
      pham={pham}
      khach={sp.khach?.trim() || ''}
      nhom={sp.nhom?.trim() || (pv.macDinh ? 'toi' : '')}
      nhomMacDinh={pv.macDinh ? 'toi' : ''}
      nhomToi={pv.nhom}
      nhomOptions={[...demNhom].sort((a, b) => b[1] - a[1]).map(([n]) => n)}
      chon={chon}
    />
  )
}
