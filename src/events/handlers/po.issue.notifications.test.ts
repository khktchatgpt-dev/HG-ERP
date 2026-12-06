import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/modules/core/notifications/notifications.service', () => ({
  notificationsService: { notify: vi.fn() },
}))

import { _resetForTests, emit } from '../bus'
import { registerPoNotificationHandlers } from './po.notifications'
import { registerWarehouseNotificationHandlers } from './warehouse.notifications'
import { notificationsService } from '@/modules/core/notifications/notifications.service'

/**
 * Hàng về KHÔNG báo nữa (06/12/2026): sự cố giao hàng và chốt thiếu chỉ hiện trên
 * đơn cho Cung ứng xem. Test canh để không ai gắn lại thông báo.
 */
const notify = vi.mocked(notificationsService.notify)

beforeEach(() => {
  vi.clearAllMocks()
  _resetForTests()
  registerPoNotificationHandlers()
  registerWarehouseNotificationHandlers()
})

describe('hàng về không bắn thông báo', () => {
  it('po.issue_recorded → không báo', async () => {
    await emit({
      name: 'po.issue_recorded',
      po_id: 'po-90',
      code: 'PO-2026-0090',
      supplier_name: 'CÔNG TY TNHH HIỆP HƯNG',
      owner_id: 'u-nga',
      reported_by: 'u-hao',
      kind_label: 'Hàng hỏng / lỗi',
      description: 'Thùng bị ướt',
    })
    expect(notify).not.toHaveBeenCalled()
  })
  it('phiếu nhập / trả NCC / đảo phiếu → không báo', async () => {
    await emit({ name: 'warehouse.receipt.created', doc_id: 'd1', code: 'PNK-1', po_code: 'PO-1', created_by: 'u-hao', notify_ids: ['u-nga', 'u-gd'] }) // prettier-ignore
    await emit({ name: 'warehouse.return.created', doc_id: 'd2', code: 'PXK-1', po_code: 'PO-1', reason: 'hỏng', created_by: 'u-hao', notify_ids: ['u-gd'] }) // prettier-ignore
    await emit({ name: 'warehouse.doc.reversed', original_doc_id: 'd1', original_code: 'PNK-1', reversal_doc_id: 'd3', reversal_code: 'PXK-2', reason: 'nhầm', reversed_by: 'u-hao', notify_ids: ['u-gd'] } as never) // prettier-ignore
    expect(notify).not.toHaveBeenCalled()
  })
})
