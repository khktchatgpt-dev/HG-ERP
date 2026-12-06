import { describe, expect, it } from 'vitest'
import { PO_STATUSES } from '@/lib/po-status'
import { actionsFor, bulkActionsFor } from './actions'

const own = { own: true, approve: false }
const boss = { own: true, approve: true, privileged: true }
const other = { own: false, approve: false }

describe('actionsFor — mỗi bước đúng một nút chính, luôn có đường mở đơn', () => {
  for (const s of PO_STATUSES) {
    it(`bước ${s}`, () => {
      const acts = actionsFor(s, boss)
      expect(acts.filter((a) => a.primary)).toHaveLength(1)
      expect(acts.some((a) => a.id === 'open' || a.id === 'edit')).toBe(true)
      // Nút chính đứng đầu — người dùng học vị trí.
      expect(acts[0].primary).toBe(true)
    })
  }
})

describe('khoá kèm lý do, không giấu', () => {
  it('không phải người phụ trách thì nút vẫn CÓ, chỉ bị khoá', () => {
    const acts = actionsFor('draft', other)
    const submit = acts.find((a) => a.id === 'submit')!
    expect(submit.blocked).toMatch(/người khác phụ trách/)
    expect(acts.find((a) => a.id === 'delete')!.blocked).toBeTruthy()
  })

  it('người ngoài không có quyền duyệt: Duyệt và Trả lại vẫn CÓ, bị khoá kèm lý do', () => {
    const acts = actionsFor('pending_approval', other)
    expect(acts.find((a) => a.id === 'approve')!.blocked).toMatch(/quyền duyệt/)
    expect(acts.find((a) => a.id === 'reject')!.blocked).toMatch(/quyền duyệt/)
  })

  /**
   * Báo lỗi 05/10/2026: người soạn gửi duyệt xong không tìm ra đường về nháp —
   * nút chính "Duyệt đơn" khoá, "Hạ về nháp để sửa" khoá ("Chỉ Giám đốc…") đứng
   * cạnh "Rút về nháp". Với người soạn không có quyền duyệt: nút chính là rút về
   * nháp, ba việc họ không bao giờ làm được không bày ra.
   */
  it('người soạn không có quyền duyệt: nút chính "Rút về nháp để sửa", không bày việc khoá vô ích', () => {
    const acts = actionsFor('pending_approval', own)
    expect(acts[0]).toMatchObject({ id: 'withdraw', label: 'Rút về nháp để sửa', primary: true }) // prettier-ignore
    expect(acts[0].blocked).toBeUndefined()
    expect(acts.filter((a) => a.primary)).toHaveLength(1)
    for (const id of ['approve', 'reject', 'reopen'])
      expect(acts.some((a) => a.id === id)).toBe(false)
  })

  it('người duyệt nhìn như cũ: nút chính Duyệt đơn, Rút về / Hạ về nháp vẫn trong menu', () => {
    const acts = actionsFor('pending_approval', boss)
    expect(acts[0]).toMatchObject({ id: 'approve', primary: true })
    expect(acts.find((a) => a.id === 'withdraw')!.primary).toBeFalsy()
    expect(acts.find((a) => a.id === 'reopen')!.blocked).toBeFalsy()
  })
})

describe('trưởng phòng CƯ xem đơn trước GĐ (0293 · B4)', () => {
  // Anh Hiếu: supply.lead (quản lý mọi đơn) nhưng KHÔNG có quyền duyệt.
  const hieu = (daXem: boolean) => ({ own: true, approve: false, privileged: true, lead: true, tp: { toi: true, minh: false, daXem } }) // prettier-ignore

  it('chưa xem: nút chính "Đã xem — trình GĐ" (ghi chú không bắt buộc), có "Trả lại để sửa"', () => {
    const acts = actionsFor('pending_approval', hieu(false))
    expect(acts[0]).toMatchObject({ id: 'review', label: 'Đã xem — trình GĐ', primary: true, optReason: true }) // prettier-ignore
    expect(acts.filter((a) => a.primary)).toHaveLength(1)
    expect(acts[0].build!({ id: 'p', reason: '', date: '' })).toEqual([
      {
        path: '/api/dept/supply/pos/p/review',
        method: 'POST',
        body: { note: null, tu: 'pending_approval' },
      },
    ])
    const tra = acts.find((a) => a.id === 'return_review')!
    expect(tra).toMatchObject({ needReason: true, minReason: 5 })
    expect(tra.build!({ id: 'p', reason: 'Thiếu khổ 670', date: '' })).toEqual([
      { path: '/api/dept/supply/pos/p/return', method: 'POST', body: { reason: 'Thiếu khổ 670', tu: 'pending_approval' } }, // prettier-ignore
    ])
    // Rút về nháp vẫn còn (lùi vào menu), không còn là nút chính.
    expect(acts.find((a) => a.id === 'withdraw')!.primary).toBeFalsy()
  })

  it('đã xem rồi: hết hai nút xem; người không phải trưởng phòng không thấy chúng', () => {
    const ids = (perm: Parameters<typeof actionsFor>[1]) => actionsFor('pending_approval', perm).map((a) => a.id) // prettier-ignore
    expect(ids(hieu(true))).not.toContain('review')
    expect(ids(hieu(true))).not.toContain('return_review')
    expect(ids(boss)).not.toContain('review')
    expect(ids(own)).not.toContain('review')
  })
})

describe('lỗ hổng màn cũ được lấp', () => {
  it('Rút về nháp có mặt ở bước chờ duyệt và gọi đúng route withdraw', () => {
    const w = actionsFor('pending_approval', own).find((a) => a.id === 'withdraw')!
    expect(w.build!({ id: 'p', reason: '', date: '' })).toEqual([
      { path: '/api/dept/supply/pos/p/withdraw', method: 'POST' },
    ])
  })

  /**
   * `closeShort` đẩy người dùng sang "Huỷ đơn" bằng câu lỗi. Nút đó phải có
   * thật ở đúng những bước mà service `cancel` nhận, không thì câu lỗi kia trỏ
   * vào chỗ trống.
   */
  it('Huỷ đơn có mặt ở mọi bước service cancel nhận, kèm lý do và đúng route', () => {
    for (const s of [
      'pending_approval',
      'approved',
      'ordered',
      'confirmed',
      'in_transit',
      'partial',
    ] as const) {
      // prettier-ignore
      const c = actionsFor(s, own).find((a) => a.id === 'cancel')
      expect(c, `bước ${s} phải có nút Huỷ đơn`).toBeTruthy()
      expect(c!.blocked, `bước ${s} không được khoá với người phụ trách`).toBeUndefined()
      expect(c!.needReason).toBe(true)
      expect(c!.danger).toBe(true)
      expect(c!.build!({ id: 'p', reason: 'NCC hết hàng', date: '' })).toEqual([
        { path: '/api/dept/supply/pos/p/cancel', method: 'POST', body: { reason: 'NCC hết hàng' } }, // prettier-ignore
      ])
    }
  })

  it('nháp thì nút Huỷ có mặt nhưng KHOÁ — nháp là xoá hẳn, không huỷ', () => {
    const c = actionsFor('draft', own).find((a) => a.id === 'cancel')!
    expect(c.blocked).toMatch(/xoá hẳn/)
    // Và nút đúng cho bước đó thì mở.
    expect(
      actionsFor('draft', own).find((a) => a.id === 'delete')!.blocked,
    ).toBeUndefined()
  })

  it('đơn đã đóng thì không còn nút Huỷ — service cũng chặn', () => {
    for (const s of ['received', 'cancelled'] as const) {
      expect(actionsFor(s, own).some((a) => a.id === 'cancel')).toBe(false)
    }
  })

  it('không phải người phụ trách thì Huỷ bị khoá, không bị giấu', () => {
    const c = actionsFor('ordered', other).find((a) => a.id === 'cancel')!
    expect(c.blocked).toMatch(/người khác phụ trách/)
  })

  it('Huỷ theo hàng CÒN trong kho, không theo có phiếu — phiếu đảo hết thì huỷ được như server', () => {
    const daDao = actionsFor('partial', { ...own, hasReceipts: true, hasStock: false })
    expect(daDao.find((a) => a.id === 'cancel')!.blocked ?? null).toBeNull()
    const conHang = actionsFor('partial', { ...own, hasReceipts: true, hasStock: true })
    expect(conHang.find((a) => a.id === 'cancel')!.blocked).toMatch(/có hàng về kho/)
  })

  /**
   * Chữ trên phiếu (điều khoản, số HĐ, người ký, ghi chú) sửa được cả sau khi
   * duyệt — đúng phạm vi `posService.updateTerms` mở. Không có nút này thì
   * người mua phải huỷ đơn tạo lại chỉ vì NCC đổi nơi giao.
   */
  it('Sửa điều khoản có mặt ở mọi bước service updateTerms nhận', () => {
    for (const s of [
      'pending_approval',
      'approved',
      'ordered',
      'confirmed',
      'in_transit',
      'partial',
      'received',
    ] as const) {
      // prettier-ignore
      const a = actionsFor(s, own).find((x) => x.id === 'edit_terms')
      expect(a, `bước ${s} phải có nút Sửa điều khoản`).toBeTruthy()
      expect(a!.blocked, `bước ${s} không được khoá với người phụ trách`).toBeUndefined()
      // Không gọi route nào ngay — nó bật chế độ sửa hẹp tại màn.
      expect(a!.build).toBeUndefined()
    }
  })

  it('nháp thì KHÔNG có nút "Sửa" hẹp — "Sửa đơn" sửa được hết, hai nút Sửa là hai cửa', () => {
    expect(actionsFor('draft', own).some((x) => x.id === 'edit_terms')).toBe(false)
    expect(actionsFor('draft', own).find((x) => x.id === 'edit')!.blocked).toBeUndefined()
  })

  it('trên đơn đã gửi, nút hẹp mang nhãn "Sửa" (một nút, một cửa — 28/09/2026)', () => {
    expect(actionsFor('ordered', own).find((x) => x.id === 'edit_terms')!.label).toBe(
      'Sửa',
    )
  })

  it('đơn đã huỷ thì không sửa điều khoản — service cũng chặn', () => {
    expect(actionsFor('cancelled', own).some((a) => a.id === 'edit_terms')).toBe(false)
  })

  it('Nhân bản có mặt ở nháp, đã duyệt, đang về, đã đóng', () => {
    for (const s of ['draft', 'approved', 'ordered', 'received', 'cancelled'] as const) {
      expect(actionsFor(s, own).some((a) => a.id === 'duplicate')).toBe(true)
    }
  })
})

describe('route — không mở đường ghi mới', () => {
  it('mọi route đều thuộc tập màn chi tiết đang dùng', () => {
    const allowed = new Set([
      '/api/doc-notes',
      '/api/dept/supply/pos/p',
      '/api/dept/supply/pos/p/submit',
      '/api/dept/supply/pos/p/withdraw',
      '/api/dept/supply/pos/p/decide',
      '/api/dept/supply/pos/p/advance',
      // Route sẵn có của tab Nhận hàng — 06/10/2026 nút chính của đơn đã duyệt
      // là "NCC xác nhận" (bỏ bước gửi), đi qua đúng route này.
      '/api/dept/supply/pos/p/confirm',
      '/api/dept/supply/pos/p/reschedule',
      // Màn cũ gọi ở `PoDetailScreen.tsx:711` — không phải đường ghi mới.
      '/api/dept/supply/pos/p/cancel',
      // Đường MỚI 15/09/2026: hạ đơn đã gửi về nháp để sửa số nhập sai.
      '/api/dept/supply/pos/p/reopen',
      // Bàn giao (0128) — route màn chi tiết đã gọi từ lâu; 16/09/2026 đưa
      // lên danh sách để chuyển nhiều đơn một lượt thay vì mở từng trang.
      '/api/dept/supply/pos/p/reassign',
      // Đường MỚI 01/10/2026 (0218, chủ dự án chốt): trưởng phòng gửi NCC
      // trước khi ký, Giám đốc ký bù sau — luật ở lib/po-signature.
      '/api/dept/supply/pos/p/urgent-send',
    ])
    for (const s of PO_STATUSES) {
      for (const a of actionsFor(s, boss)) {
        for (const c of a.build?.({ id: 'p', reason: 'r', date: '2026-09-20' }) ?? []) {
          expect(allowed.has(c.path)).toBe(true)
        }
      }
    }
  })

  it('từ chối gửi lý do; duyệt thì không', () => {
    const acts = actionsFor('pending_approval', boss)
    expect(acts.find((a) => a.id === 'reject')!.build!({ id: 'p', reason: 'thiếu giá', date: '' })[0].body) // prettier-ignore
      .toEqual({ decision: 'reject', reason: 'thiếu giá' })
    expect(acts.find((a) => a.id === 'approve')!.build!({ id: 'p', reason: '', date: '' })[0].body) // prettier-ignore
      .toEqual({ decision: 'approve' })
  })

  it('ghi việc đã giục: ghi chú trước, dời hẹn sau và chỉ khi có ngày', () => {
    const n = actionsFor('ordered', own).find((a) => a.id === 'nudge')!
    expect(n.build!({ id: 'p', reason: 'gọi rồi', date: '' }).map((c) => c.path)).toEqual(['/api/doc-notes']) // prettier-ignore
    expect(
      n.build!({ id: 'p', reason: 'gọi rồi', date: '2026-09-20' }).map((c) => c.path),
    ).toEqual([
      // prettier-ignore
      '/api/doc-notes',
      '/api/dept/supply/pos/p/reschedule',
    ])
  })

  it('đổi hẹn giao khoá đúng theo canReschedule', () => {
    expect(
      actionsFor('approved', own).find((a) => a.id === 'reschedule')!.blocked,
    ).toBeUndefined()
    // Đã nhận đủ / đã huỷ không có nút đổi hẹn (không xuất hiện) — kiểm gián tiếp:
    expect(actionsFor('received', own).some((a) => a.id === 'reschedule')).toBe(false)
  })
})

describe('hạ về nháp để sửa — đường sửa sai dữ liệu của đơn đã gửi', () => {
  const buoc = ['pending_approval', 'approved', 'ordered', 'confirmed', 'in_transit', 'partial'] as const // prettier-ignore

  it.each(buoc)('có mặt ở bước %s và gọi đúng route reopen', (s) => {
    const a = actionsFor(s, boss).find((x) => x.id === 'reopen')
    expect(a).toBeDefined()
    expect(a!.blocked).toBeUndefined()
    expect(a!.needReason).toBe(true)
    expect(a!.build?.({ id: 'p', reason: 'gõ nhầm SL', date: '' })).toEqual([
      { path: '/api/dept/supply/pos/p/reopen', method: 'POST', body: { reason: 'gõ nhầm SL' } }, // prettier-ignore
    ])
  })

  it('người thường thấy nút nhưng BỊ KHOÁ, kèm lý do — không giấu', () => {
    const a = actionsFor('ordered', own).find((x) => x.id === 'reopen')
    expect(a).toBeDefined()
    expect(a!.blocked).toMatch(/Giám đốc hoặc trưởng phòng/)
  })

  it('đơn đã có phiếu nhập kho thì khoá, nói rõ vì sao', () => {
    const a = actionsFor('partial', { ...boss, hasReceipts: true }).find((x) => x.id === 'reopen') // prettier-ignore
    expect(a!.blocked).toMatch(/phiếu nhập kho/)
  })

  it('không bày ở nháp, đã về đủ và đã huỷ — service cũng chặn ba chỗ đó', () => {
    for (const s of ['draft', 'received', 'cancelled'] as const) {
      expect(actionsFor(s, boss).some((x) => x.id === 'reopen')).toBe(false)
    }
  })

  it('là việc NẶNG và nói trước hậu quả mất dấu duyệt', () => {
    const a = actionsFor('ordered', boss).find((x) => x.id === 'reopen')!
    expect(a.stakes).toBe('nang')
    expect(a.consequence).toMatch(/duyệt lại/)
  })
})

/**
 * HÀNG LOẠT — bày ĐỦ việc, mỗi việc tự nói vướng gì.
 *
 * Bản cũ (`bulkActionFor`) trả đúng MỘT hành động và chỉ trả khi mọi đơn cùng
 * bước; chọn lẫn bước thì thanh nói "không cùng một bước" rồi thôi, người dùng
 * không biết mình vừa mất gì. Cặp test này canh hành vi mới: danh sách đầy đủ,
 * lý do khoá ĐẾM ĐƯỢC, và bàn giao chạy được kể cả khi tập lẫn bước.
 */
describe('bulkActionsFor — bày đủ việc, khoá kèm lý do đếm được', () => {
  const boss2 = { approve: true, reassign: true }

  it('không chọn gì thì không có việc nào', () => {
    expect(bulkActionsFor([], boss2)).toEqual([])
  })

  it('cùng bước nháp, đều của mình → Gửi duyệt mở', () => {
    const r = bulkActionsFor([{ status: 'draft', own: true }, { status: 'draft', own: true }], { approve: false }) // prettier-ignore
    const submit = r.find((x) => x.action.id === 'submit')
    expect(submit).toBeTruthy()
    expect(submit!.blocked).toBeUndefined()
  })

  it('có một đơn của người khác → BỎ QUA đơn đó, kể tên + lý do; đơn kia vẫn chạy (Q3)', () => {
    const r = bulkActionsFor([{ id: 'a', status: 'draft', own: true }, { id: 'b', status: 'draft', own: false }], { approve: false }) // prettier-ignore
    const submit = r.find((x) => x.action.id === 'submit')!
    expect(submit.blocked).toBeUndefined()
    expect(submit.run.map((x) => x.id)).toEqual(['a'])
    expect(submit.skip).toEqual([
      { id: 'b', why: expect.stringMatching(/người khác phụ trách/) },
    ])
  })

  it('mọi đơn đều của người khác → nút xám, nói đúng lý do', () => {
    const r = bulkActionsFor([{ status: 'draft', own: false }, { status: 'draft', own: false }], { approve: false }) // prettier-ignore
    expect(r.find((x) => x.action.id === 'submit')!.blocked).toMatch(
      /người khác phụ trách/,
    )
  })

  it('nháp chưa hẹn giao → trình GĐ bỏ qua nó, không chạy rồi hỏng', () => {
    const r = bulkActionsFor(
      [
        { id: 'a', status: 'draft', own: true },
        { id: 'b', status: 'draft', own: true, noEta: true },
      ],
      { approve: false, tpToi: true },
    )
    const review = r.find((x) => x.action.id === 'review')!
    expect(review.run.map((x) => x.id)).toEqual(['a'])
    expect(review.skip[0]).toMatchObject({
      id: 'b',
      why: expect.stringMatching(/hẹn giao/),
    })
  })

  it('trưởng phòng: nháp + chờ duyệt chưa xem cùng trình GĐ, mỗi đơn mang `tu` của nó', () => {
    const r = bulkActionsFor(
      [
        { id: 'a', status: 'draft', own: true },
        { id: 'b', status: 'pending_approval', own: true },
      ],
      { approve: false, tpToi: true },
    )
    const review = r.find((x) => x.action.id === 'review')!
    expect(review.blocked).toBeUndefined()
    const tu = review.run.map((x) => (x.action.build!({ id: x.id, reason: '', date: '' })[0].body as { tu: string }).tu) // prettier-ignore
    expect(tu).toEqual(['draft', 'pending_approval'])
  })

  it('NV (không phải trưởng phòng): trình GĐ vẫn BÀY nhưng xám, nói ai làm được (Q7)', () => {
    const r = bulkActionsFor([{ status: 'draft', own: true }], { approve: false, tpToi: false }) // prettier-ignore
    const review = r.find((x) => x.action.id === 'review')!
    expect(review.blocked).toMatch(/trưởng phòng/)
    expect(r.find((x) => x.action.id === 'submit')).toBeUndefined()
  })

  it('lẫn bước: `lack` kể đúng đơn ở bước không có việc này', () => {
    const r = bulkActionsFor([{ id: 'a', status: 'draft', own: true }, { id: 'b', status: 'approved', own: true }], boss2) // prettier-ignore
    expect(r.find((x) => x.action.id === 'submit')!.lack).toEqual(['b'])
    expect(r.find((x) => x.action.id === 'send')!.lack).toEqual(['a'])
  })

  it('lẫn bước: việc riêng của một bước bị khoá, lý do ĐẾM được và kể tên bước', () => {
    const r = bulkActionsFor([{ status: 'draft', own: true }, { status: 'approved', own: true }], boss2) // prettier-ignore
    const submit = r.find((x) => x.action.id === 'submit')!
    expect(submit.blocked).toMatch(/1\/2 đơn/)
    expect(submit.blocked).toMatch(/2 bước/)
  })

  it('BÀN GIAO chạy được dù tập lẫn bước — giao việc không phụ thuộc đơn ở đâu', () => {
    const r = bulkActionsFor(
      [
        { status: 'draft', own: true },
        { status: 'approved', own: true },
        { status: 'ordered', own: true },
      ],
      boss2,
    )
    const re = r.find((x) => x.action.id === 'reassign')!
    expect(re.blocked).toBeUndefined()
  })

  it('không có quyền bàn giao → nút vẫn có mặt, khoá kèm lý do', () => {
    const r = bulkActionsFor([{ status: 'draft', own: true }], { approve: false })
    const re = r.find((x) => x.action.id === 'reassign')!
    expect(re.blocked).toMatch(/trưởng phòng Cung ứng/)
  })

  it('DUYỆT không bao giờ chạy hàng loạt ở màn Đơn mua — chỉ ở hộp ký (27/09/2026)', () => {
    const r = bulkActionsFor([{ status: 'pending_approval', own: true }], { approve: true }) // prettier-ignore
    expect(r.find((x) => x.action.id === 'approve')).toBeUndefined()
    // Đơn lẻ vẫn duyệt được trên trang đơn.
    expect(actionsFor('pending_approval', boss).some((a) => a.id === 'approve')).toBe(
      true,
    )
  })
})

/**
 * XOÁ ĐƠN — nút phải có mặt ở MỌI bước.
 *
 * Chủ dự án 17/09/2026: _"tôi chưa thấy tính năng xoá đơn khi tạo nhầm"_. Nút
 * có thật, nhưng chỉ tồn tại ở bước `draft` — tạo nhầm rồi lỡ gửi duyệt là đi
 * tìm không thấy gì. Cặp test này canh hai vế: nút luôn có mặt, và khi khoá thì
 * lý do phải CHỈ ĐƯỜNG đi tiếp chứ không chỉ nói "không được".
 */
describe('xoá đơn — nút luôn có mặt, khoá thì chỉ đường', () => {
  for (const s of PO_STATUSES) {
    it(`bước ${s} có nút Xoá nháp`, () => {
      expect(actionsFor(s, boss).some((a) => a.id === 'delete')).toBe(true)
    })
  }

  it('nháp của mình: xoá được thật', () => {
    const d = actionsFor('draft', own).find((a) => a.id === 'delete')!
    expect(d.blocked).toBeUndefined()
    expect(d.build!({ id: 'p', reason: '', date: '' })[0].method).toBe('DELETE')
  })

  it('đã gửi duyệt: khoá, và chỉ sang Rút về nháp', () => {
    const d = actionsFor('pending_approval', boss).find((a) => a.id === 'delete')!
    expect(d.blocked).toMatch(/Rút về nháp/)
  })

  it('đã duyệt / đang về: khoá, và chỉ sang Huỷ đơn', () => {
    for (const s of ['approved', 'ordered', 'in_transit', 'partial'] as const) {
      expect(actionsFor(s, boss).find((a) => a.id === 'delete')!.blocked).toMatch(/Huỷ đơn/) // prettier-ignore
    }
  })

  it('đã đóng sổ: khoá, nói thẳng là hết đường', () => {
    for (const s of ['received', 'cancelled'] as const) {
      expect(actionsFor(s, boss).find((a) => a.id === 'delete')!.blocked).toMatch(/đóng sổ/) // prettier-ignore
    }
  })

  it('CHỈ bước nháp mới thật sự xoá được — luật sổ, không phải luật giao diện', () => {
    const mo = PO_STATUSES.filter(
      (s) => !actionsFor(s, boss).find((a) => a.id === 'delete')!.blocked,
    )
    expect(mo).toEqual(['draft'])
  })
})

/**
 * TRẢ LẠI ĐỂ SỬA — không phải từ chối, và không được bày như việc nguy hiểm.
 *
 * `decide('reject')` đưa đơn về NHÁP, giữ số phiếu và lịch sử, người soạn sửa
 * rồi gửi lại. Đó là *Request change*, không phải đóng cửa. Bày nó bằng nút đỏ
 * "Từ chối" thì người duyệt ngần ngại bấm đúng cái nút họ nên bấm — và quay ra
 * ký bừa hoặc để phiếu nằm im, đúng thứ đang xảy ra với 15 đơn chờ 15 ngày.
 *
 * Test này canh cả hai vế: nhãn nói đúng việc, và mức độ không bị nâng lên
 * `nang`/`danger` khi ai đó sửa lại sau này.
 */
describe('trả lại để sửa — từ vựng và mức độ', () => {
  const r = () => actionsFor('pending_approval', boss).find((a) => a.id === 'reject')!

  it('nhãn nói đúng việc đã xảy ra', () => {
    expect(r().label).toBe('Trả lại để sửa')
    expect(r().done).toMatch(/trả lại/i)
  })

  it('KHÔNG phải việc nguy hiểm — đơn về nháp, không mất gì', () => {
    expect(r().danger).toBeFalsy()
    expect(r().stakes).not.toBe('nang')
  })

  it('hậu quả nói rõ đơn đi đâu, để người duyệt dám bấm', () => {
    expect(r().consequence).toMatch(/nháp/i)
    expect(r().consequence).toMatch(/gửi duyệt lại|giữ nguyên số/i)
  })

  it('mã gửi lên server VẪN là reject — đổi nhãn, không đổi sổ', () => {
    expect(r().build!({ id: 'p', reason: 'thiếu giá', date: '' })[0].body).toEqual({
      decision: 'reject',
      reason: 'thiếu giá',
    })
  })

  it('huỷ đơn thì vẫn là việc nguy hiểm — hai thứ khác nhau', () => {
    const c = actionsFor('ordered', boss).find((a) => a.id === 'cancel')!
    expect(c.danger).toBe(true)
    expect(c.stakes).toBe('nang')
  })
})

describe('đơn đã duyệt: nút chính "NCC xác nhận" (06/10/2026 — bỏ bước gửi)', () => {
  it('ghi thẳng sang Chờ giao qua route confirm, có hộp hỏi lại', () => {
    const a = actionsFor('approved', { own: true, approve: false }).find((x) => x.id === 'send')! // prettier-ignore
    expect(a.label).toBe('Chuyển Chờ giao')
    expect(a.primary).toBe(true)
    expect(a.ui).toBe('sheet')
    expect(a.consequence).toMatch(/Chờ giao/)
    expect(a.build!({ id: 'p', reason: '', date: '' })).toEqual([
      { path: '/api/dept/supply/pos/p/confirm', method: 'POST', body: { shipments: [] } },
    ])
  })
})

describe('NCC xác nhận đòi hẹn giao (17/09/2026)', () => {
  const approved = { own: true, approve: false }
  it('thiếu hẹn giao thì nút "NCC xác nhận" KHOÁ, lý do chỉ luôn cách gỡ', () => {
    const send = actionsFor('approved', { ...approved, noEta: true }).find(
      (a) => a.id === 'send',
    )!
    expect(send.blocked).toMatch(/Chưa có hẹn giao/)
    expect(send.blocked).toMatch(/"Sửa"/)
    // Nút gỡ ("Sửa", id edit_terms) phải có mặt ngay trong cùng bảng hành
    // động, không thì lời khuyên kia là lời khuyên suông.
    expect(
      actionsFor('approved', { ...approved, noEta: true }).some(
        (a) => a.id === 'edit_terms',
      ),
    ).toBe(true)
  })
  it('có hẹn giao thì nút mở', () => {
    const send = actionsFor('approved', approved).find((a) => a.id === 'send')!
    expect(send.blocked).toBeUndefined()
  })
  it('không phải người phụ trách thì lý do đó ĐỨNG TRƯỚC — nói cái gần nhất', () => {
    const send = actionsFor('approved', { own: false, approve: false, noEta: true }).find(
      (a) => a.id === 'send',
    )!
    expect(send.blocked).toMatch(/người khác phụ trách/)
  })
})

describe('gửi gấp, ký bù sau (0218)', () => {
  const urgent = (
    s: Parameters<typeof actionsFor>[0],
    perm: Parameters<typeof actionsFor>[1],
  ) => actionsFor(s, perm).find((a) => a.id === 'urgent_send')
  it('chỉ có ở nháp và chờ duyệt — đơn đã ký thì gửi theo đường thường', () => {
    expect(urgent('draft', boss)).toBeTruthy()
    expect(urgent('pending_approval', boss)).toBeTruthy()
    expect(urgent('approved', boss)).toBeUndefined()
    expect(urgent('ordered', boss)).toBeUndefined()
  })
  it('không phải trưởng phòng → nút khoá, lý do chỉ cách đi tiếp', () => {
    expect(urgent('draft', boss)!.blocked).toMatch(/trưởng phòng/)
    expect(urgent('draft', { ...boss, lead: true })!.blocked).toBeUndefined()
  })
  it('thiếu hẹn giao → khoá dù là trưởng phòng; lý do bắt buộc ≥ 5 ký tự', () => {
    const a = urgent('pending_approval', { ...boss, lead: true, noEta: true })!
    expect(a.blocked).toMatch(/hẹn giao/)
    expect(a.needReason).toBe(true)
    expect(a.minReason).toBe(5)
    expect(a.build!({ id: 'p', reason: 'gấp', date: '' })[0]).toEqual({
      path: '/api/dept/supply/pos/p/urgent-send',
      method: 'POST',
      body: { reason: 'gấp' },
    })
  })
})

describe('Điều chỉnh đơn đã về đủ (0280)', () => {
  it('người phụ trách: Điều chỉnh đơn mở (chỉ giá — luật ở lib/po-adjust); người khác: khoá, nói ai giữ', () => {
    expect(
      actionsFor('received', own).find((a) => a.id === 'adjust')!.blocked,
    ).toBeUndefined()
    expect(actionsFor('received', other).find((a) => a.id === 'adjust')!.blocked).toMatch(/người khác phụ trách/) // prettier-ignore
  })
})

describe('nháp — trưởng phòng xem rồi trình GĐ, không có mốc gửi (05/11/2026 chiều)', () => {
  const nv = { own: true, approve: false, tp: { toi: false, minh: true, daXem: false } }
  const tp = (minh: boolean) => ({ own: true, approve: false, privileged: true, lead: true, tp: { toi: true, minh, daXem: false } }) // prettier-ignore
  const ids = (perm: Parameters<typeof actionsFor>[1]) => actionsFor('draft', perm).map((a) => a.id) // prettier-ignore

  it('NV: KHÔNG có nút gửi chính; "Gửi thẳng Giám đốc" còn đó, gọi route submit, không gửi hàng loạt', () => {
    const acts = actionsFor('draft', nv)
    expect(acts.filter((a) => a.primary)).toHaveLength(0)
    const gui = acts.find((a) => a.id === 'submit_direct')!
    expect(gui).toMatchObject({ label: 'Gửi thẳng Giám đốc', bulk: false })
    expect(gui.build!({ id: 'p', reason: '', date: '' })).toEqual([
      { path: '/api/dept/supply/pos/p/submit', method: 'POST' },
    ])
    expect(ids(nv)).not.toContain('submit')
    expect(ids(nv)).not.toContain('review')
  })

  it('trưởng phòng mở nháp của người khác: "Đã xem — trình GĐ" + "Trả lại để sửa", không có nút gửi trùng', () => {
    const acts = actionsFor('draft', tp(false))
    expect(acts[0]).toMatchObject({ id: 'review', primary: true })
    expect(ids(tp(false))).toContain('return_review')
    expect(ids(tp(false))).not.toContain('submit')
    expect(ids(tp(false))).not.toContain('submit_direct')
    expect(acts.filter((a) => a.primary)).toHaveLength(1)
  })

  it('trưởng phòng tự lập / không áp bước (admin, chưa ai giữ vai): như cũ — "Gửi Giám đốc duyệt"', () => {
    expect(actionsFor('draft', tp(true))[0]).toMatchObject({ id: 'submit', label: 'Gửi Giám đốc duyệt', primary: true }) // prettier-ignore
    expect(actionsFor('draft', own)[0]).toMatchObject({ id: 'submit', label: 'Gửi Giám đốc duyệt' }) // prettier-ignore
  })
})
