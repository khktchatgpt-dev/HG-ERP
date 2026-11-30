import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/modules/core/notifications/notifications.service', () => ({
  notificationsService: { notify: vi.fn() },
}))

import { _resetForTests, emit } from '../bus'
import { registerPoNotificationHandlers } from './po.notifications'
import { notificationsService } from '@/modules/core/notifications/notifications.service'

/**
 * BÀN GIAO NHIỀU ĐƠN → MỘT chuông (Q6 bản vẽ chọn nhiều đơn, 30/11/2026). Mỗi đơn
 * vẫn bắn `po.reassigned` (vết bàn giao từng đơn) nhưng cờ `gop` tắt chuông lẻ.
 */
const notify = vi.mocked(notificationsService.notify)

beforeEach(() => {
  vi.clearAllMocks()
  _resetForTests()
  registerPoNotificationHandlers()
})

const le = (code: string, gop?: boolean) =>
  emit({ name: 'po.reassigned', po_id: code, code, from_user_id: 'u-huy', to_user_id: 'u-thi', reassigned_by: 'u-tp', gop }) // prettier-ignore

describe('po.notifications — bàn giao', () => {
  it('bàn giao MỘT đơn (trang đơn) vẫn báo như cũ', async () => {
    await le('PO-2026-0001')
    expect(notify).toHaveBeenCalledTimes(1)
  })

  it('lượt nhiều đơn: chuông lẻ tắt, MỘT chuông gộp kể số đơn, người cũ, mở danh sách của mình', async () => {
    const codes = Array.from({ length: 23 }, (_, i) => `PO-2026-${String(i + 1).padStart(4, '0')}`) // prettier-ignore
    for (const c of codes) await le(c, true)
    await emit({ name: 'po.reassigned_batch', codes, from_names: ['Nguyễn Đình Huy'], to_user_id: 'u-thi', reassigned_by: 'u-tp' }) // prettier-ignore
    expect(notify).toHaveBeenCalledTimes(1)
    expect(notify.mock.calls[0][0]).toMatchObject({
      recipientId: 'u-thi',
      type: 'po_reassigned',
      payload: {
        title: '23 đơn từ Nguyễn Đình Huy: PO-2026-0001 · PO-2026-0002 · PO-2026-0003 · PO-2026-0004 · PO-2026-0005 · +18', // prettier-ignore
        href: '/mua-hang/don?pham_vi=toi',
      },
    })
  })
})
