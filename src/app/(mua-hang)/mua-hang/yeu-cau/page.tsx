import { todayVn, TZ_VN } from '@/lib/date-vn'
import { authService } from '@/modules/core/auth/auth.service'
import {
  buildLsxSupplyRows,
  loadPoReportDetails,
} from '@/modules/dept/supply/lsx-supply.service'
import { isSupplyStaff } from '@/modules/dept/supply/suppliers.service'
import { dsLenhChon } from '@/modules/dept/supply/vat-tu-lenh.service'
import { assessMeetingRisk } from '@/lib/supply-meeting'
import { YeuCauScreen } from './YeuCauScreen'
import { posRepo } from '@/modules/dept/supply/pos.repo'
import { canAction } from '@/modules/core/rbac/rbac.service'
import { defaultScope, myLsxIds, parseScope } from '@/lib/supply-scope'

export const metadata = { title: 'Mua hàng · Lệnh sản xuất' }
export const dynamic = 'force-dynamic'

/**
 * LỆNH SẢN XUẤT CỦA CUNG ỨNG — Khuôn C, dựng lại KHÔNG kit (03/12/2026, bản vẽ
 * V3TnMB1etmsKTkA4g1Nn36 duyệt). Trước đó là bản kit dựng 15/09/2026.
 *
 * Câu trang trả lời: "Lệnh nào còn thiếu đồ, cần đặt gì?" — trục chính là MỨC
 * RỦI RO, không phải danh sách lệnh xếp theo mã. Mỗi dòng nói ba điều người mua
 * cần để quyết: vướng gì, ai đang cầm bóng, làm gì tiếp; bấm ▸ thấy các đơn mua.
 *
 * KHÔNG VIẾT SERVICE MỚI: `buildLsxSupplyRows` + `assessMeetingRisk` là đúng hai
 * thứ `/planning/lsx`, ba trang Họp và file Excel họp đang dùng — một nguồn số
 * cho tất cả, nên màn này không thể nói khác bảng họp. Số dòng về kho của từng
 * đơn lấy từ `loadPoReportDetails` (4 truy vấn gộp, không N+1).
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ pham_vi?: string; muc?: string }>
}) {
  const sp = await searchParams
  const user = await authService.requirePageUser()
  const today = todayVn()
  const [rows, supplyStaff, owned, canApprove, dsSoCan] = await Promise.all([
    buildLsxSupplyRows(user, today),
    isSupplyStaff(user),
    posRepo.listOwnership(),
    user.role === 'admin' ? Promise.resolve(true) : canAction(user, 'supply.po.approve'),
    // Cột "Số cần vật tư" (bản rà 8 bước 9): cùng hàm với ô chọn lệnh của khu Vật tư theo
    // lệnh. Thông tin phụ — đọc hỏng thì cột chỉ còn lối mở, danh sách vẫn chạy.
    dsLenhChon().catch((e) => {
      console.error('[yeu-cau] không đọc được nguồn số cần của các lệnh', e)
      return null
    }),
  ])
  const soCan = dsSoCan && new Map(dsSoCan.map((l) => [l.id, l]))
  // Lệnh của tôi = lệnh có đơn của tôi (lib/supply-scope) — gồm lệnh gộp.
  const mine = myLsxIds(owned, user.id)
  // Một đơn gộp nằm ở nhiều lệnh: nạp chi tiết MỘT lần cho mọi đơn.
  const poIds = [...new Set(rows.flatMap((r) => r.pos.map((p) => p.id)))]
  const detail = await loadPoReportDetails(poIds)
  const capNhat = new Date().toLocaleTimeString('vi-VN', {
    timeZone: TZ_VN,
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <YeuCauScreen
      today={today}
      capNhat={capNhat}
      rows={rows.map((r) => {
        const risk = assessMeetingRisk(r, today)
        return {
          id: r.id,
          code: r.code,
          customer_name: r.customer_name,
          order_codes: r.order_codes,
          ship_date: r.ship_date,
          materials_due_at: r.materials_due_at,
          products: r.products.length,
          posTotal: r.posTotal,
          posUnsent: r.posUnsent,
          posOpen: r.posOpen,
          posLate: r.posLate,
          level: risk.level,
          reason: risk.reason,
          owner: risk.owner,
          action: risk.action,
          mine: mine.has(r.id),
          // Người đảm nhận = người phụ trách các đơn trên lệnh (0128).
          buyers: [
            ...new Set(r.pos.map((p) => p.assignee_name).filter((x): x is string => !!x)),
          ],
          soCan: !soCan
            ? null
            : soCan.get(r.id)?.coBangKe
              ? ('bang_ke' as const)
              : soCan.get(r.id)?.coHoSo
                ? ('ho_so' as const)
                : ('chua' as const),
          pos: r.pos.map((p) => {
            const d = detail[p.id]
            const total = d?.line_count ?? 0
            return {
              id: p.id,
              code: p.code,
              supplier: p.supplier_name,
              status: p.status,
              expected_at: p.expected_at,
              late: p.late,
              shared: p.shared,
              assignee: p.assignee_name,
              lines_total: total,
              // Đơn đã huỷ không nợ hàng; đơn về đủ thì mọi dòng đã về.
              lines_done: d ? Math.max(0, total - d.lines_missing) : 0,
            }
          }),
        }
      })}
      canEdit={user.role === 'admin' || supplyStaff}
      meId={user.id}
      defaultScope={defaultScope({ canApprove })}
      urlScope={parseScope(sp.pham_vi)}
      initialMuc={sp.muc ?? null}
    />
  )
}
