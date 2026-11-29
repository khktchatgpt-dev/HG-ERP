import { registerTaskNotificationHandlers } from './handlers/task.notifications'
import { registerWarehouseNotificationHandlers } from './handlers/warehouse.notifications'
import { registerPoNotificationHandlers } from './handlers/po.notifications'
import { registerPoCatalogHandlers } from './handlers/po.catalog'
import { registerQuoteNotificationHandlers } from './handlers/quote.notifications'
import { registerLsxNotificationHandlers } from './handlers/lsx.notifications'
import { registerOrderNotificationHandlers } from './handlers/order.notifications'
import { registerProductionNotificationHandlers } from './handlers/production.notifications'
import { registerApprovalAuditHandlers } from './handlers/approval.audit'
import { registerRbacAuditHandlers } from './handlers/rbac.audit'
import { registerMaterialAuditHandlers } from './handlers/material.audit'
import { registerFeedbackNotificationHandlers } from './handlers/feedback.notifications'
import { registerWarehouseAuditHandlers } from './handlers/warehouse.audit'
import { registerDeNghiNotificationHandlers } from './handlers/de-nghi.notifications'
import { registerKhoHangVeNotificationHandlers } from './handlers/kho-hang-ve.notifications'
import { registerLuongNotificationHandlers } from './handlers/luong.notifications'
import { registerAssetNotificationHandlers } from './handlers/asset.notifications'
import { registerLenhDoiNotificationHandlers } from './handlers/lenh-doi.notifications'
import { registerKetCauLechHandlers } from './handlers/ket-cau-lech.tasks'

let registered = false

/**
 * Đăng ký toàn bộ handler. Gọi 1 lần khi app khởi động.
 * Idempotent — gọi nhiều lần không double-register.
 */
export function registerEventHandlers(): void {
  if (registered) return
  registered = true
  registerTaskNotificationHandlers()
  registerWarehouseNotificationHandlers()
  registerPoNotificationHandlers()
  registerPoCatalogHandlers()
  registerQuoteNotificationHandlers()
  registerLsxNotificationHandlers()
  registerOrderNotificationHandlers()
  registerProductionNotificationHandlers()
  registerApprovalAuditHandlers()
  registerRbacAuditHandlers()
  registerMaterialAuditHandlers()
  registerFeedbackNotificationHandlers()
  registerWarehouseAuditHandlers()
  registerDeNghiNotificationHandlers()
  registerKhoHangVeNotificationHandlers()
  registerLuongNotificationHandlers()
  registerAssetNotificationHandlers()
  registerLenhDoiNotificationHandlers()
  registerKetCauLechHandlers()
}

// Auto-register khi module import lần đầu — Next.js server sẽ chạy dòng này
// ở request đầu tiên tới bất cứ route nào import `emit` (qua bus.ts import path).
// Đủ đơn giản cho scope hiện tại. ERP lớn nên chuyển sang boot hook explicit.
registerEventHandlers()
