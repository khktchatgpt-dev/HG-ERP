import { on } from '../bus'
import { notificationsService } from '@/modules/core/notifications/notifications.service'

/**
 * Notify nghiệp vụ Kho: kiểm kê + tồn dưới mức tối thiểu
 * (FR-WMS-08 — đề xuất mua gửi Cung ứng). Đăng ký 1 lần ở boot.
 */
export function registerWarehouseNotificationHandlers(): void {
  /*
   * Hàng về / trả NCC / đảo phiếu KHÔNG báo nữa (06/12/2026, chủ dự án: "bỏ phần
   * thông báo, chỉ cần Cung ứng xem hiện trạng hàng về và nhập kho"). Mỗi phiếu
   * từng báo 8–14 người (30 ngày: 682 `wh_receipt`, 0 người đọc). Cung ứng xem ở
   * Hàng về › Đã về, dải Kho đã nhận + Chứng từ kho trên đơn. Sự kiện vẫn emit.
   */

  // Vòng duyệt kiểm kê (0157): lập → báo người duyệt; duyệt/từ chối → báo người lập.
  on('warehouse.stocktake.pending', async (e) => {
    await Promise.all(
      e.notify_ids.map((rid) =>
        notificationsService.notify({
          recipientId: rid,
          actorId: e.created_by,
          type: 'wh_stocktake_pending',
          payload: { title: `${e.code} — biên bản kiểm kê chờ duyệt` },
        }),
      ),
    )
  })

  on('warehouse.stocktake.decided', async (e) => {
    await notificationsService.notify({
      recipientId: e.recipient_id,
      actorId: e.decided_by,
      type: e.decision === 'approved' ? 'wh_stocktake_approved' : 'wh_stocktake_rejected',
      payload: {
        title: e.reason ? `${e.code}: ${e.reason}` : e.code,
      },
    })
  })

  on('warehouse.stock.low', async (e) => {
    await Promise.all(
      e.notify_ids.map((rid) =>
        notificationsService.notify({
          recipientId: rid,
          actorId: e.caused_by,
          type: 'wh_stock_low',
          payload: {
            title: `${e.material_code} — ${e.material_name}: còn dùng được ${e.qty_ok} (min ${e.min_stock})`,
          },
        }),
      ),
    )
  })
}
