import { on } from '../bus'
import { causeLabel } from '@/lib/po-adjust-cause'
import { fmtMoney } from '@/lib/po-line'
import { notificationsService } from '@/modules/core/notifications/notifications.service'

/**
 * Notify luồng duyệt đơn đặt vật tư (BR-05, FR-ADM-03).
 * Đăng ký 1 lần ở boot (xem `src/events/register.ts`).
 */
export function registerPoNotificationHandlers(): void {
  on('po.submitted', async (e) => {
    const title = `${e.code} — ${e.supplier_name} ${e.lsx_code ? `(LSX ${e.lsx_code})` : '(ngoài LSX)'}`
    await Promise.all([
      ...e.approver_ids.map((rid) =>
        notificationsService.notify({
          recipientId: rid,
          actorId: e.submitted_by,
          type: 'po_submitted',
          payload: { title },
        }),
      ),
      // 0294: NV gửi thẳng GĐ (bỏ qua bước xem trên nháp) — trưởng phòng biết.
      ...e.lead_ids.map((rid) =>
        notificationsService.notify({
          recipientId: rid,
          actorId: e.submitted_by,
          type: 'po_sent_direct',
          payload: { title },
        }),
      ),
    ])
  })

  // Trưởng phòng đã xem → người duyệt, kèm ghi chú trưởng phòng để lại.
  on('po.reviewed', async (e) => {
    await Promise.all(
      e.approver_ids.map((rid) =>
        notificationsService.notify({
          recipientId: rid,
          actorId: e.reviewed_by,
          type: 'po_reviewed',
          payload: {
            title: `${e.code} — ${e.supplier_name}`,
            reason: e.note ?? undefined,
          },
        }),
      ),
    )
  })

  // Trưởng phòng trả lại → người phụ trách đơn, kèm lý do.
  on('po.returned', async (e) => {
    if (!e.owner_id || e.owner_id === e.returned_by) return
    await notificationsService.notify({
      recipientId: e.owner_id,
      actorId: e.returned_by,
      type: 'po_returned',
      payload: { title: e.code, reason: e.reason },
    })
  })

  // Báo kết quả cho NGƯỜI PHỤ TRÁCH đơn (0128), không phải người tạo: đơn đã
  // bàn giao thì người tạo cũ chẳng còn làm gì với nó nữa.
  on('po.decided', async (e) => {
    // 05/11/2026: GĐ duyệt khi trưởng phòng chưa xem → trưởng phòng biết để xem lại.
    await Promise.all(
      (e.unreviewed_lead_ids ?? []).map((rid) =>
        notificationsService.notify({
          recipientId: rid,
          actorId: e.decided_by,
          type: 'po_approved_unreviewed',
          payload: { title: e.code },
        }),
      ),
    )
    if (!e.owner_id || e.owner_id === e.decided_by) return
    await notificationsService.notify({
      recipientId: e.owner_id,
      actorId: e.decided_by,
      type: e.decision === 'approved' ? 'po_approved' : 'po_rejected',
      payload: { title: e.code, reason: e.reason },
    })
  })

  // Rút đơn về nháp (0128): báo người duyệt để họ khỏi xử lý bản đã rút.
  on('po.withdrawn', async (e) => {
    await Promise.all(
      e.approver_ids.map((rid) =>
        notificationsService.notify({
          recipientId: rid,
          actorId: e.withdrawn_by,
          type: 'po_withdrawn',
          payload: { title: e.code },
        }),
      ),
    )
  })

  // Mở lại đơn ĐÃ DUYỆT (16/09/2026): người duyệt phải biết chữ ký của mình
  // vừa bị gỡ, và đơn sẽ quay lại bàn họ một lần nữa.
  on('po.reopened', async (e) => {
    await Promise.all(
      e.approver_ids.map((rid) =>
        notificationsService.notify({
          recipientId: rid,
          actorId: e.reopened_by,
          type: 'po_reopened',
          payload: { title: e.code, reason: e.reason },
        }),
      ),
    )
  })

  // Điều chỉnh đơn đã gửi (0210): không chặn gì, chỉ để người ký biết đơn
  // mình duyệt vừa đổi bao nhiêu tiền và vì sao.
  on('po.adjusted', async (e) => {
    const sign = e.delta_total > 0 ? '+' : ''
    const money = `${sign}${fmtMoney(e.delta_total, e.currency)} ${e.currency}`
    // Chỉnh giá sau nhập kho (0280): Kế toán cũng nhận — nói rõ phiếu nào vừa đổi giá.
    const sau = e.chi_gia
      ? ` · sau nhập kho${e.phieu_nhap?.length ? ` · định giá lại ${e.phieu_nhap.join(', ')}` : ''}`
      : ''
    await Promise.all(
      e.notify_ids.map((rid) =>
        notificationsService.notify({
          recipientId: rid,
          actorId: e.adjusted_by,
          type: 'po_adjusted',
          payload: {
            title: `${e.code} · ${e.chi_gia ? 'điều chỉnh giá' : 'điều chỉnh'} lần ${e.seq}${sau} · ${causeLabel(e.cause)} · phát sinh ${money}`,
            reason: e.reason,
          },
        }),
      ),
    )
  })

  // ── 0218 · đơn mua sau chữ ký ────────────────────────────────────────────
  // Thu hồi chữ ký: người phụ trách phải biết nút "Gửi NCC" vừa khoá, và vì sao.
  on('po.unapproved', async (e) => {
    if (!e.owner_id || e.owner_id === e.unapproved_by) return
    await notificationsService.notify({
      recipientId: e.owner_id,
      actorId: e.unapproved_by,
      type: 'po_unapproved',
      payload: { title: e.code, reason: e.reason },
    })
  })

  // Gửi gấp chưa ký: mọi người có quyền duyệt — một trong ba người sẽ ký bù.
  on('po.urgent_sent', async (e) => {
    await Promise.all(
      e.approver_ids.map((rid) =>
        notificationsService.notify({
          recipientId: rid,
          actorId: e.sent_by,
          type: 'po_urgent_sent',
          payload: { title: e.code, reason: e.reason },
        }),
      ),
    )
  })

  // Câu hỏi của Giám đốc → người phụ trách; câu trả lời → người đã hỏi.
  on('po.question', async (e) => {
    if (!e.owner_id || e.owner_id === e.asked_by) return
    await notificationsService.notify({
      recipientId: e.owner_id,
      actorId: e.asked_by,
      type: 'po_question',
      payload: { title: e.code, reason: e.body },
    })
  })

  on('po.answered', async (e) => {
    if (e.asker_id === e.answered_by) return
    await notificationsService.notify({
      recipientId: e.asker_id,
      actorId: e.answered_by,
      type: 'po_answered',
      payload: { title: e.code, reason: e.body },
    })
  })

  // Bàn giao đơn (0128): báo người NHẬN phụ trách.
  on('po.reassigned', async (e) => {
    if (e.gop) return // lượt nhiều đơn: một chuông gộp ở `po.reassigned_batch`
    await notificationsService.notify({
      recipientId: e.to_user_id,
      actorId: e.reassigned_by,
      type: 'po_reassigned',
      payload: { title: e.code },
    })
  })

  /*
    BÀN GIAO NHIỀU ĐƠN (Q6 bản vẽ chọn nhiều đơn, 30/11/2026): MỘT chuông — 23 đơn
    của người nghỉ việc mà 23 chuông thì người nhận không đọc được cái nào. Bấm
    chuông mở đúng danh sách đơn của họ.
  */
  on('po.reassigned_batch', async (e) => {
    if (e.codes.length === 0) return
    const tu = e.from_names.length > 0 ? ` từ ${e.from_names.join(', ')}` : ''
    const ma = e.codes.slice(0, 5).join(' · ') + (e.codes.length > 5 ? ` · +${e.codes.length - 5}` : '') // prettier-ignore
    await notificationsService.notify({
      recipientId: e.to_user_id,
      actorId: e.reassigned_by,
      type: 'po_reassigned',
      payload: {
        title: `${e.codes.length} đơn${tu}: ${ma}`,
        href: '/mua-hang/don?pham_vi=toi',
      },
    })
  })

  // Chốt PHẦN THIẾU (0154): báo Kho ngừng chờ lô này + GĐ/QL nắm.
  // Sự cố giao hàng (0213 + 0231): báo người phụ trách đơn — Kho thấy hàng sai
  // trước, Cung ứng là người đi nói với NCC. Chính người phụ trách ghi thì khỏi báo.
  on('po.issue_recorded', async (e) => {
    if (!e.owner_id || e.owner_id === e.reported_by) return
    const mo =
      e.description.length > 140 ? `${e.description.slice(0, 139)}…` : e.description
    await notificationsService.notify({
      recipientId: e.owner_id,
      actorId: e.reported_by,
      type: 'po_issue',
      payload: { title: `${e.code} — ${e.supplier_name} · ${e.kind_label}: ${mo}` },
    })
  })

  on('po.closed_short', async (e) => {
    await Promise.all(
      e.notify_ids.map((rid) =>
        notificationsService.notify({
          recipientId: rid,
          actorId: e.closed_by,
          type: 'po_closed_short',
          payload: { title: `${e.code} — ${e.summary}: ${e.reason}` },
        }),
      ),
    )
  })
}
