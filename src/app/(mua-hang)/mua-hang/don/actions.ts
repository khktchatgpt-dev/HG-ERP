import { canReschedule } from '@/lib/po-reschedule'
import { cancelBlock } from '@/lib/po-guards'
import { PO_STATUS_LABEL, type PoStatus } from '@/lib/po-status'
import { guiDuyetSanLoi } from '@/lib/mua-san'
import { LY_DO_TRA_LAI_TOI_THIEU } from '@/lib/po-review'

/**
 * HÀNH ĐỘNG THEO BƯỚC — chép Action Pane của Dynamics 365: bày ĐỦ hành động của
 * bước hiện tại, nút không dùng được thì KHOÁ kèm lý do, không giấu.
 *
 * Xem `docs/mua-hang-phieu-mua.md` §4.5. File thuần, có test: gọi nhầm route là
 * ghi nhầm vào sổ đơn thật mà giao diện trông vẫn bình thường.
 *
 * KHÔNG MỞ ĐƯỜNG GHI MỚI: mọi route ở đây là route màn chi tiết
 * `/planning/pos/[id]` đang gọi. Màn danh sách chỉ rút ngắn đường tới chúng.
 */

export type ApiCall = {
  path: string
  method: 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
}

export type Perm = {
  /** Đúng người phụ trách, hoặc trưởng phòng / admin. */
  own: boolean
  approve: boolean
  /** Bàn giao đơn cho người khác — trưởng phòng CƯ / Giám đốc / admin. */
  reassign?: boolean
  /** Admin / trưởng phòng CƯ / người duyệt — đủ quyền hạ đơn về nháp. */
  privileged?: boolean
  /** Đơn đã có phiếu nhập kho: chặn cứng đường hạ về nháp. */
  hasReceipts?: boolean
  /**
   * Còn hàng của đơn trong kho (đã về + khu chờ, net phiếu đảo) — đúng số
   * server dùng để chặn huỷ (`cancelBlock`). Khác `hasReceipts`: phiếu nhập đã
   * đảo hết thì vẫn có phiếu nhưng huỷ được.
   */
  hasStock?: boolean
  /**
   * Đơn CHƯA CÓ HẸN GIAO — chặn đường gửi NCC.
   *
   * Đo 17/09/2026: 44/63 đơn trống `expected_at`, vì ô hẹn giao không bắt
   * buộc lúc soạn và không ai bị hỏi lại lúc gửi. Hệ quả dây chuyền: màn Nhận
   * hàng xếp chúng vào rổ "chưa hẹn ngày", cột "Về" ở Tồn & cân đối in "chưa
   * hẹn", ô "Hàng về 7 ngày tới" luôn rỗng, và cảnh báo NCC trễ hẹn không thể
   * bắn — không có ngày thì không có gì để trễ.
   *
   * Chặn ở bước GỬI chứ không phải bước soạn: lúc gõ nháp chưa cần biết ngày,
   * nhưng gửi một tờ đơn ra khỏi cửa mà không biết bao giờ hàng về thì cả dây
   * chuyền phía sau mù.
   */
  noEta?: boolean
  /** Trưởng phòng Cung ứng / admin — được gửi gấp trước khi ký (0218). */
  lead?: boolean
  /**
   * NCC của đơn là SÀN (0279) — `shop` là tên shop đang ghi. Có thì gửi duyệt bắt
   * tên shop, và nút chính sau duyệt là "Đặt trên sàn" thay cho "NCC xác nhận".
   * Xem `sanCua`.
   */
  san?: { shop: string | null }
  /**
   * BƯỚC TRƯỞNG PHÒNG CƯ XEM (0293 + luồng 0294). Thiếu = không áp: chưa ai giữ
   * vai trưởng phòng, hoặc người xem là admin / GĐ (đi đường cũ).
   */
  tp?: {
    /** Người xem CHÍNH LÀ trưởng phòng CƯ. */
    toi: boolean
    /** Đơn của chính người xem (phụ trách / người lập) — trưởng phòng tự lập thì gửi như cũ. */
    minh: boolean
    /** Đơn chờ duyệt đã có dấu "trưởng phòng đã xem". */
    daXem: boolean
  }
}

export type ActionId =
  | 'submit'
  | 'withdraw'
  | 'reopen'
  | 'approve'
  | 'reject'
  | 'send'
  | 'reschedule'
  | 'nudge'
  | 'edit'
  | 'duplicate'
  | 'delete'
  | 'cancel'
  | 'edit_terms'
  | 'adjust'
  | 'reassign'
  | 'open'
  | 'urgent_send'
  /** Tab Nhận hàng của màn chứng từ — định nghĩa tại màn, không qua actionsFor. */
  | 'confirm'
  | 'transit'
  | 'accept'
  | 'close_short'
  /** Đơn sàn (0279): ghi mã đơn sàn + tiền đã trả — hộp riêng ở màn chứng từ. */
  | 'place_san'
  /** Trưởng phòng CƯ (0293): đã xem — trình GĐ / trả lại để sửa. */
  | 'review'
  | 'return_review'
  /** NV (0294): gửi thẳng GĐ, bỏ qua trưởng phòng xem — cùng route `submit`. */
  | 'submit_direct'

export type Action = {
  id: ActionId
  label: string
  /** Nút CHÍNH của bước — mỗi bước đúng một. */
  primary?: boolean
  /** Có = bị khoá, và đây là lý do hiện trên `title`. */
  blocked?: string
  /** `direct` bấm là chạy · `sheet` hỏi thêm · `link` mở trang khác. */
  ui: 'direct' | 'sheet' | 'link'
  stakes: 'nhe' | 'vua' | 'nang'
  danger?: boolean
  href?: (id: string) => string
  needReason?: boolean
  /** Ô chữ KHÔNG bắt buộc (ghi chú) — bày như ô lý do nhưng để trống vẫn bấm được. */
  optReason?: boolean
  /** Độ dài lý do tối thiểu (mặc định 1) — khớp hàng rào zod ở server, chặn
   *  ngay ở nút thay vì để server dội lỗi về sau khi người dùng đã bấm. */
  minReason?: number
  needDate?: boolean
  /**
   * Hỏi CHỌN MỘT NGƯỜI trong sheet. Chỉ `reassign` dùng — và nó là hành động
   * duy nhất trên màn này không đổi trạng thái đơn mà đổi NGƯỜI GIỮ nó.
   */
  needPerson?: boolean
  reasonLabel?: string
  reasonHint?: string
  consequence?: string
  /**
   * Nhãn NÚT XÁC NHẬN trong sheet, khi nó phải ngắn hơn `label`.
   *
   * Hành động theo dòng đặt tên dòng vào `label` để tiêu đề sheet nói rõ đang
   * làm gì với dòng nào — nhưng nhét nguyên tên vật tư lên một cái nút đỏ thì
   * nút không còn đọc ra là hành động gì nữa.
   */
  confirmLabel?: string
  done?: string
  build?: (i: {
    id: string
    reason: string
    date: string
    /** Chỉ hành động `needPerson` dùng tới. */
    personId?: string
  }) => ApiCall[]
  /** Chạy được hàng loạt. */
  bulk?: boolean
}

/**
 * ĐẶT TRÊN SÀN (0279, bản vẽ khung 2) — thay "NCC xác nhận" làm nút chính của đơn sàn.
 * `build` không có: hộp riêng (`dat-tren-san.tsx`) gom mã đơn sàn, cách trả, số tiền
 * rồi mới gọi `confirm`. Không chạy hàng loạt — mỗi đơn một mã, một số tiền.
 */
const DAT_TREN_SAN = (blocked?: string): Action => ({ id: 'place_san', label: 'Đặt trên sàn', primary: true, ui: 'sheet', stakes: 'vua', blocked }) // prettier-ignore

/**
 * TRƯỞNG PHÒNG CƯ XEM ĐƠN (0293) — đường ghi ở `po-review.service`. Ghi chú cho
 * Giám đốc KHÔNG bắt buộc (Q3); trả lại thì bắt lý do ≥ 5 ký tự.
 */
const REVIEW = (tu: 'draft' | 'pending_approval'): Action => ({
  id: 'review',
  label: 'Đã xem — trình GĐ',
  primary: true,
  ui: 'sheet',
  stakes: 'nhe',
  optReason: true,
  reasonLabel: 'Ghi chú cho Giám đốc (không bắt buộc)',
  reasonHint: 'Ví dụ: giá giữ như đơn trước cùng NCC. Để trống cũng được.',
  consequence:
    'Đơn vẫn Chờ duyệt. Giám đốc nhận thông báo và thấy dấu "trưởng phòng đã xem" kèm ghi chú.',
  confirmLabel: 'Đã xem — trình GĐ',
  done: 'Đã trình GĐ',
  /* Hàng loạt (30/11/2026, bản vẽ 5VRuDBQE… Q2): trưởng phòng trình GĐ cả mẻ nháp
     — mỗi đơn vẫn đi đúng route `review` của nó, hàng rào gửi duyệt áp từng đơn. */
  bulk: true,
  build: ({ id, reason }) => [
    { path: `/api/dept/supply/pos/${id}/review`, method: 'POST', body: { note: reason || null, tu } }, // prettier-ignore
  ],
})
const RETURN_REVIEW = (tu: 'draft' | 'pending_approval'): Action => ({
  id: 'return_review',
  label: 'Trả lại để sửa',
  ui: 'sheet',
  stakes: 'vua',
  needReason: true,
  minReason: LY_DO_TRA_LAI_TOI_THIEU,
  reasonLabel: 'Cần sửa gì',
  reasonHint: 'Người lập đọc câu này để sửa — nói rõ thiếu gì, sai gì.',
  consequence:
    'Đơn về nháp kèm lý do, giữ nguyên số phiếu — không lên bàn Giám đốc. Người lập sửa rồi gửi lại.',
  done: 'Đã trả lại để sửa',
  build: ({ id, reason }) => [
    { path: `/api/dept/supply/pos/${id}/return`, method: 'POST', body: { reason, tu } },
  ],
})

const OPEN: Action = { id: 'open', label: 'Mở đơn đầy đủ', ui: 'link', stakes: 'nhe', href: (id) => `/mua-hang/don/${id}` } // prettier-ignore
const EDIT = (blocked?: string): Action => ({ id: 'edit', label: 'Sửa đơn', ui: 'link', stakes: 'nhe', href: (id) => `/mua-hang/don/${id}?sua=1`, blocked }) // prettier-ignore
const DUP: Action = { id: 'duplicate', label: 'Nhân bản', ui: 'link', stakes: 'nhe', href: (id) => `/mua-hang/don/moi?tu=${id}` } // prettier-ignore

/**
 * HUỶ ĐƠN ĐÃ GỬI — hành động màn cũ CÓ (`PoDetailScreen.tsx:711`) mà màn mới
 * KHÔNG CÓ NÚT nào, dù route `cancel` đã sẵn sàng từ lâu.
 *
 * Đây không phải thiếu sót thẩm mỹ: `closeShort` từ chối đơn chưa nhận được gì
 * bằng câu *"NCC không giao gì nữa thì dùng Huỷ đơn"* — trỏ vào một cái nút
 * không tồn tại trong module mới. Người mua đọc xong không còn đường nào đi,
 * ngoài việc quay về `/planning`.
 *
 * `draft` vẫn bày nút nhưng KHOÁ, đúng lối Action Pane: nháp thì xoá hẳn
 * (`remove`), không huỷ — nhưng người dùng phải học được vị trí của nút, và nút
 * lúc có lúc không thì họ không học được.
 */
const CANCEL = (blocked?: string): Action => ({
  id: 'cancel',
  label: 'Huỷ đơn',
  ui: 'sheet',
  stakes: 'nang',
  danger: true,
  blocked,
  needReason: true,
  reasonLabel: 'Vì sao huỷ đơn',
  reasonHint: 'Đơn đã gửi đi nên không xoá được — huỷ và ghi lại lý do. Chỉ cần sửa nội dung thì rút về nháp, đừng huỷ.', // prettier-ignore
  consequence: 'Đơn đóng lại, phần chưa về thôi tính là "đang đặt" nên đề xuất mua sẽ giục mua lại chỗ khác. Không mở lại được — muốn mua tiếp thì nhân bản thành đơn mới.', // prettier-ignore
  done: 'Đã huỷ đơn',
  build: ({ id, reason }) => [
    { path: `/api/dept/supply/pos/${id}/cancel`, method: 'POST', body: { reason } },
  ],
})

/**
 * SỬA ĐIỀU KHOẢN — thao tác HẸP, mở cho đơn ĐÃ DUYỆT và đã gửi.
 *
 * Vì sao không mở lại "Sửa đơn": sau khi duyệt, giá và dòng hàng là cam kết với
 * Giám đốc và là bản NCC đang cầm. Nhưng CHỮ TRÊN PHIẾU thì sửa thật — NCC đổi
 * nơi giao, kế toán đòi ghi số hợp đồng, đổi người ký. Không có đường ghi lại
 * thì người mua phải chọn giữa để phiếu in sai hoặc huỷ đơn tạo lại.
 *
 * Service (`posService.updateTerms`) mở cho MỌI trạng thái trừ đã huỷ — kể cả
 * đã về đủ, vì ghi chú đối chiếu vẫn cần sửa. `ui: 'link'` chỉ để `start()` bắt
 * lấy: nó bật CHẾ ĐỘ sửa hẹp trên chính màn này, không gọi route nào ngay.
 */
const EDIT_TERMS = (blocked?: string): Action => ({
  id: 'edit_terms',
  /*
    MỘT NÚT "SỬA" (28/09/2026, artboard 14): trên đơn đã gửi nó mở chế độ sửa
    tại chỗ gồm hẹn giao + số HĐ + điều khoản + người ký + ghi chú. "Đổi hẹn
    giao" không còn là mục riêng trên màn đơn (vẫn là hành động hàng loạt ở sổ).
    Id giữ `edit_terms` vì sổ, test và màn cũ đang trỏ vào nó.
  */
  label: 'Sửa',
  ui: 'link',
  stakes: 'nhe',
  blocked,
})

/**
 * ĐIỀU CHỈNH ĐƠN — sửa đơn ĐÃ DUYỆT / ĐÃ GỬI ngay tại chỗ (0210, chốt
 * 25/09/2026): SL, giá, thêm/bỏ dòng. Không hạ về nháp, không duyệt lại —
 * phần chênh ghi thành phát sinh riêng cho kế toán, người duyệt nhận thông
 * báo. Đây là đường sửa HẰNG NGÀY của người mua; "Hạ về nháp" chỉ còn cho
 * Ban quản lý khi phải làm lại cả đơn.
 *
 * `ui: 'link'` chỉ để `start()` bắt lấy — nó bật chế độ điều chỉnh trên chính
 * màn chứng từ, không gọi route nào ngay.
 */
const ADJUST = (blocked?: string): Action => ({
  id: 'adjust',
  label: 'Điều chỉnh đơn',
  ui: 'link',
  stakes: 'vua',
  blocked,
})

/**
 * HẠ VỀ NHÁP ĐỂ SỬA — đường sửa sai DỮ LIỆU của đơn đã gửi.
 *
 * Khác `withdraw` ở chỗ dùng cho ai và khi nào: `withdraw` là người soạn tự rút
 * bản mình vừa gửi duyệt, còn cái này là trưởng phòng / Giám đốc mở lại một đơn
 * đã đi xa hơn, để sửa số nhập sai. Vì nó VÔ HIỆU HOÁ CHỮ KÝ DUYỆT nên bắt lý
 * do, và service chặn cứng khi đơn đã có phiếu nhập kho.
 *
 * Nút vẫn BÀY khi bị khoá, đúng lối Action Pane — nói rõ vướng gì thay vì biến
 * mất để người dùng đi tìm.
 */
const REOPEN = (blocked?: string): Action => ({
  id: 'reopen',
  label: 'Hạ về nháp để sửa',
  ui: 'sheet',
  stakes: 'nang',
  blocked,
  needReason: true,
  /* Lý do đi vào ghi chú đơn và vào thông báo gửi Giám đốc — một dấu chấm cho
     qua cửa thì cả hai chỗ đó thành vô nghĩa. Ngưỡng khớp hàng rào zod ở server. */
  minReason: 5,
  reasonLabel: 'Vì sao phải sửa lại đơn',
  reasonHint: 'Ghi rõ sai ở đâu — lý do được đóng dấu vào ghi chú đơn để người sau đọc lại hiểu.', // prettier-ignore
  consequence: 'Đơn quay về NHÁP và mất dấu duyệt: Giám đốc phải duyệt lại từ đầu. Chỉ dùng khi số trên đơn nhập sai, không dùng để đổi ý.', // prettier-ignore
  done: 'Đã hạ về nháp — sửa xong nhớ gửi duyệt lại',
  build: ({ id, reason }) => [
    { path: `/api/dept/supply/pos/${id}/reopen`, method: 'POST', body: { reason } },
  ],
})

/**
 * XOÁ NHÁP — và ở mọi bước khác, một cái nút KHOÁ CHỈ ĐƯỜNG.
 *
 * Trước 17/09/2026 nút này chỉ tồn tại ở bước `draft`; các bước sau nó biến mất
 * hẳn. Chủ dự án tìm không ra: _"tôi chưa thấy tính năng xoá đơn khi tạo
 * nhầm"_ — mà tạo nhầm rồi lỡ bấm gửi duyệt thì đúng là bước `draft` đã qua.
 *
 * Đây là chính lối mòn tài liệu đã phê phán khi bày `CANCEL` ở đơn nháp: nút
 * lúc có lúc không thì người dùng không học được vị trí, và không ai đi tìm
 * thứ mình không biết là có. Nay nút luôn có mặt, và khi khoá thì lý do phải
 * CHỈ ĐƯỜNG ĐI TIẾP, không chỉ nói "không được".
 *
 * Luật đằng sau không đổi và không nên đổi: nháp chưa vào sổ nên xoá hẳn được;
 * từ lúc gửi duyệt trở đi tờ giấy đã qua tay người khác, nên chỉ rút về nháp
 * hoặc huỷ có lý do. Xoá một tờ đã vào sổ là làm sổ nói dối một cách trơn tru.
 */
const DELETE = (blocked?: string): Action => ({
  id: 'delete',
  label: 'Xoá nháp',
  ui: 'sheet',
  stakes: 'nang',
  danger: true,
  blocked,
  consequence: 'Xoá hẳn, không có thùng rác. Chỉ đơn nháp mới xoá được.',
  done: 'Đã xoá nháp',
  build: ({ id }) => [{ path: `/api/dept/supply/pos/${id}`, method: 'DELETE' }],
})

/**
 * GỬI GẤP, KÝ BÙ SAU (0218, chủ dự án chốt 01/10/2026) — đơn đi NCC trước khi
 * có chữ ký. Đo: 56/78 đơn đã gửi không có chữ ký trên hệ thống — ngoài đời gửi
 * trước rồi ký là chuyện thường. Mở một lối có tên, có lý do, có MỘT người đứng
 * tên (trưởng phòng Cung ứng), thay vì để nó tiếp tục xảy ra ngoài sổ.
 *
 * Luật ở `lib/po-signature.canUrgentSend` — server gọi đúng hàm đó.
 */
const URGENT_SEND = (perm: Perm): Action => ({
  id: 'urgent_send',
  label: 'Gửi NCC gấp, ký bù sau',
  ui: 'sheet',
  stakes: 'nang',
  // Cùng câu với server (`canUrgentSend`). Trưởng phòng thao tác được mọi đơn,
  // nên không cần thêm hàng rào "đúng người phụ trách".
  blocked: !perm.lead
    ? 'Chỉ trưởng phòng Cung ứng gửi gấp được — nhờ trưởng phòng bấm, hoặc gửi Giám đốc duyệt như thường'
    : perm.noEta
      ? 'Chưa có hẹn giao — khai ngày dự kiến trước, không thì không ai đo được NCC trễ hay đúng'
      : undefined,
  needReason: true,
  minReason: 5,
  reasonLabel: 'Vì sao không chờ Giám đốc ký được',
  reasonHint: 'Giám đốc đọc câu này trước khi ký bù — nói rõ việc gấp và ai đã đồng ý miệng (nếu có).', // prettier-ignore
  consequence: 'Đơn sang ĐÃ GỬI NCC ngay mà CHƯA có chữ ký. Giám đốc thấy nó ở mục "chờ ký bù" (nhãn đỏ) và có thể không đồng ý — khi đó bạn phải điều chỉnh hoặc huỷ đơn.', // prettier-ignore
  done: 'Đã gửi gấp — chờ Giám đốc ký bù',
  build: ({ id, reason }) => [
    { path: `/api/dept/supply/pos/${id}/urgent-send`, method: 'POST', body: { reason } },
  ],
})

const NOTE = (id: string, body: string): ApiCall => ({
  path: '/api/doc-notes',
  method: 'POST',
  body: { doc_type: 'po', doc_id: id, audience: 'internal', body },
})

/**
 * Bảng hành động của một đơn ở trạng thái `status`, với quyền `perm`.
 *
 * Trả về theo THỨ TỰ HIỆN: nút chính trước, rồi các nút phụ, nút nguy hiểm sau
 * cùng. Nút bị khoá vẫn có mặt — Dynamics làm vậy vì người dùng học vị trí nút;
 * nút lúc có lúc không thì họ không học được.
 */
export function actionsFor(status: PoStatus, perm: Perm): Action[] {
  const notOwn = perm.own ? undefined : 'Đơn này do người khác phụ trách'
  const canReassign = perm.reassign
    ? undefined
    : 'Chỉ trưởng phòng Cung ứng hoặc Giám đốc bàn giao đơn được'
  /*
    Hai hàng rào client BIẾT được thì nói ngay tại nút; hàng rào còn lại (trạng
    thái) do chính chỗ gọi quyết định bằng cách có bày nút hay không. Server vẫn
    kiểm đủ cả bốn — đây chỉ là để người dùng không bấm rồi mới biết.
  */
  const notReopen = !perm.privileged
    ? 'Chỉ Giám đốc hoặc trưởng phòng Cung ứng hạ đơn về nháp được'
    : perm.hasReceipts
      ? 'Đơn đã có phiếu nhập kho — sửa dòng sẽ làm phiếu nhập mồ côi'
      : notOwn

  // Đơn đã có hàng về kho: huỷ cả đơn là bỏ lại phiếu nhập treo — chỉ đường chốt thiếu.
  // Cùng câu với server (`cancelBlock`, lib/po-guards).
  const notCancel = (perm.hasStock ? cancelBlock(status, 1) : null) ?? notOwn

  switch (status) {
    case 'draft': {
      /*
        LUỒNG CHỐT 05/11/2026 chiều: NV lập NHÁP, KHÔNG có nút gửi chính — trưởng
        phòng xem mọi nháp rồi "Đã xem — trình GĐ" / "Trả lại để sửa". "Gửi thẳng
        Giám đốc" (không bắt lý do) nằm trong Chuyển trạng thái cho lúc cần.
        Trưởng phòng tự lập, hoặc không áp bước (`tp` thiếu: admin, chưa ai giữ
        vai trưởng phòng) → như cũ.
      */
      const tp = perm.tp
      const nv = !!tp && !tp.toi
      const tpTrinh = !!tp && tp.toi && !tp.minh
      const sanLoi = perm.san ? (guiDuyetSanLoi({ marketplace_shop: perm.san.shop }) ?? undefined) : undefined // prettier-ignore
      return [
        ...(tpTrinh ? [REVIEW('draft'), RETURN_REVIEW('draft')] : []),
        ...(tpTrinh
          ? []
          : [
              {
                id: nv ? ('submit_direct' as const) : ('submit' as const),
                label: nv ? 'Gửi thẳng Giám đốc' : 'Gửi Giám đốc duyệt',
                primary: nv ? undefined : true,
                ui: 'sheet',
                stakes: 'vua',
                blocked: notOwn ?? sanLoi,
                consequence: nv
            ? 'Đơn lên bàn Giám đốc ngay, CHƯA qua trưởng phòng xem — Giám đốc thấy "trưởng phòng chưa xem", trưởng phòng được báo. Gửi rồi thì không sửa được cho tới khi Giám đốc quyết, hoặc bạn rút về nháp.' // prettier-ignore
            : 'Gửi rồi thì không sửa được cho tới khi Giám đốc quyết, hoặc bạn rút về nháp. Đơn còn thiếu thông tin sẽ bị chặn và báo tên.', // prettier-ignore
                done: 'Đã gửi duyệt',
                bulk: !nv,
                build: ({ id }: { id: string }) => [
                  { path: `/api/dept/supply/pos/${id}/submit`, method: 'POST' as const },
                ],
              } satisfies Action,
            ]),
        EDIT(notOwn),
        URGENT_SEND(perm),
        DUP,
        DELETE(notOwn),
        // Nháp: "Sửa đơn" sửa được hết — không bày thêm một nút "Sửa" thứ hai bị khoá.
        REASSIGN(canReassign),
        CANCEL('Đơn nháp thì xoá hẳn, không cần huỷ'),
        OPEN,
      ]
    }

    case 'pending_approval': {
      /*
        NGƯỜI SOẠN KHÔNG CÓ QUYỀN DUYỆT (05/10/2026 — báo lỗi "đơn gửi sếp duyệt
        không chuyển về nháp để sửa được"). Bản trước bày cho họ nút chính "Duyệt
        đơn" KHOÁ, còn "Rút về nháp" nằm trong "Chuyển trạng thái" cạnh hai mục
        cũng khoá: "Trả lại để sửa" và "Hạ về nháp để sửa" ("Chỉ Giám đốc hoặc
        trưởng phòng…"). Người soạn bấm đúng mục có chữ "để sửa", gặp câu khoá,
        kết luận là không sửa được. Nay với họ: nút chính = "Rút về nháp để sửa",
        ba việc của người duyệt / người kéo đơn hộ không bày ra. Người duyệt nhìn
        như cũ. Luật server không đổi (withdraw: người phụ trách / quản lý mọi đơn).
      */
      const chiRut = perm.own && !perm.approve
      /*
        TRƯỞNG PHÒNG CƯ CHƯA XEM (0293, bản vẽ khung 5·B): với anh ấy nút chính
        là "Đã xem — trình GĐ", cạnh đó "Trả lại để sửa". Anh ấy không có quyền
        duyệt nên `chiRut` cũng đúng — "Rút về nháp" lùi vào Chuyển trạng thái.
      */
      const xem = !!perm.tp?.toi && !perm.tp.daXem
      return [
        ...(xem ? [REVIEW('pending_approval'), RETURN_REVIEW('pending_approval')] : []),
        ...(chiRut
          ? []
          : [
              {
                id: 'approve' as const,
                label: 'Duyệt đơn',
                primary: true,
                ui: 'direct',
                stakes: 'vua',
                blocked: perm.approve ? undefined : 'Cần quyền duyệt đơn mua',
                done: 'Đã duyệt',
                /*
            KHÔNG KÝ HÀNG LOẠT Ở ĐÂY (27/09/2026, chủ dự án chốt "một nơi ký,
            một luật"). Ký nhiều đơn một lúc chỉ ở hộp ký (Chờ tôi ký /
            /exec/approvals), nơi phiếu GIÁ TRỊ LỚN không có ô tích. Đơn lẻ vẫn
            duyệt được ngay trên trang đơn.
          */
                bulk: false,
                build: ({ id }: { id: string }) => [
                  { path: `/api/dept/supply/pos/${id}/decide`, method: 'POST' as const, body: { decision: 'approve' } }, // prettier-ignore
                ],
              } satisfies Action,
            ]),
        /**
         * RÚT VỀ NHÁP — hành động màn cũ CÓ HÀM mà KHÔNG CÓ NÚT ở đâu
         * (`usePoActions.withdrawPo`, đo 10/09/2026). Người gửi nhầm phải nhờ
         * Giám đốc từ chối. Đây là lỗ hổng rẻ nhất để lấp.
         */
        {
          id: 'withdraw',
          label: 'Rút về nháp để sửa',
          primary: (chiRut && !xem) || undefined,
          ui: 'sheet',
          stakes: 'vua',
          blocked: notOwn,
          consequence:
            'Đơn rời bàn Giám đốc, về nháp để bạn sửa. Gửi lại thì xếp hàng từ đầu.',
          done: 'Đã rút về nháp',
          build: ({ id }) => [
            { path: `/api/dept/supply/pos/${id}/withdraw`, method: 'POST' },
          ],
        },
        ...(chiRut
          ? []
          : [
              {
                /*
            TÊN THEO VIỆC ĐÃ XẢY RA. Hành động này đưa đơn về NHÁP kèm lý do,
            giữ số phiếu và lịch sử, để người soạn sửa rồi gửi lại — mở đường
            đi tiếp, không đóng cửa. Gọi nó là "Từ chối" thì người duyệt ngần
            ngại bấm (nghe như đánh trượt cả đơn) còn người soạn tưởng phải làm
            lại từ đầu.

            `id` và giá trị gửi lên server vẫn là `reject` — đổi nhãn là việc
            của tầng nhìn, đổi mã đã ghi vào sổ thì không.
          */
                id: 'reject',
                label: 'Trả lại để sửa',
                ui: 'sheet',
                stakes: 'vua',
                blocked: perm.approve ? undefined : 'Cần quyền duyệt đơn mua',
                needReason: true,
                reasonLabel: 'Cần sửa gì',
                reasonHint: 'Người soạn đọc câu này để sửa — nói rõ thiếu gì, sai gì.',
                consequence:
                  'Đơn về nháp kèm lý do, giữ nguyên số phiếu. Người soạn sửa rồi gửi duyệt lại.',
                done: 'Đã trả lại để sửa',
                build: ({ id, reason }: { id: string; reason: string }) => [
                  { path: `/api/dept/supply/pos/${id}/decide`, method: 'POST' as const, body: { decision: 'reject', reason } }, // prettier-ignore
                ],
              } satisfies Action,
            ]),
        EDIT_TERMS(notOwn),
        URGENT_SEND(perm),
        // "Hạ về nháp" là việc của GĐ / trưởng phòng (bắt lý do) — người soạn
        // không có quyền duyệt đã có "Rút về nháp để sửa" làm đúng việc đó.
        ...(chiRut ? [] : [REOPEN(notReopen)]),
        DELETE('Đơn đã gửi duyệt — bấm "Rút về nháp để sửa" trước, rồi mới xoá được'),
        REASSIGN(canReassign),
        CANCEL(notCancel),
        OPEN,
      ]
    }

    case 'approved':
      return [
        // Đơn sàn (0279): đặt trong app là trả tiền luôn — hộp riêng ghi mã đơn + tiền.
        ...(perm.san ? [DAT_TREN_SAN(notOwn)] : []),
        /*
          NCC XÁC NHẬN thay cho "Gửi nhà cung cấp" (06/10/2026, chủ dự án chốt):
          Giám đốc duyệt xong, người mua gửi đơn ngoài hệ thống rồi chờ NCC ừ —
          bấm khi NCC ĐÃ ừ, đơn sang "Chờ giao". Bỏ hẳn bước "Đã gửi NCC" ở giữa.
          `id` giữ là 'send' (vị trí trên thanh, nhóm "Đi tiếp" không đổi); server
          giữ đủ hàng rào của bước gửi — xem `posService.confirm`. Lịch giao đề
          nghị lúc soạn giữ nguyên làm lịch giao; NCC hẹn khác thì sửa đợt ở hộp
          Giao nhận.
        */
        {
          id: 'send',
          label: 'Chuyển Chờ giao',
          primary: !perm.san,
          ui: 'sheet',
          stakes: 'vua',
          // Lý do NÓI LUÔN CÁCH GỠ — nút gỡ ("Sửa") đứng ngay đầu thanh (28/09/2026).
          blocked:
            notOwn ??
            (perm.noEta
              ? 'Chưa có hẹn giao — bấm "Sửa" khai ngày NCC hứa giao trước, không thì không ai đo được NCC trễ hay đúng'
              : undefined),
          consequence:
            'Đơn sang "Chờ giao" — Kho thấy để chờ nhận hàng. Đơn thường đã TỰ sang Chờ giao ngay khi Giám đốc duyệt; đơn này còn ở "Đã duyệt" vì trước đó chưa có hẹn giao hoặc NCC đang bị khoá đặt.',
          confirmLabel: 'Chuyển Chờ giao',
          done: 'Đơn đã sang Chờ giao',
          bulk: true,
          build: ({ id }) => [
            { path: `/api/dept/supply/pos/${id}/confirm`, method: 'POST', body: { shipments: [] } }, // prettier-ignore
          ],
        },
        ADJUST(notOwn),
        reschedule(status, notOwn),
        EDIT_TERMS(notOwn),
        REOPEN(notReopen),
        DUP,
        DELETE('Đơn đã ra khỏi cửa — sổ phải giữ lại vết, dùng "Huỷ đơn" thay vì xoá'),
        REASSIGN(canReassign),
        CANCEL(notCancel),
        OPEN,
      ]

    case 'ordered':
    case 'confirmed':
    case 'in_transit':
    case 'partial':
      return [
        { ...OPEN, primary: true, label: 'Mở đơn · ghi nhận nhận hàng ở Kho' },
        ADJUST(notOwn),
        /**
         * GHI VIỆC ĐÃ GIỤC — cùng nhịp với hộp thư việc: gọi NCC xong thì để lại
         * vết trên đơn, kèm hẹn mới nếu NCC hứa. Không có vết thì mai người thứ
         * hai lại gọi lần nữa.
         */
        {
          id: 'nudge',
          label: 'Ghi việc đã giục',
          ui: 'sheet',
          stakes: 'vua',
          blocked: notOwn,
          needReason: true,
          reasonLabel: 'Nhà cung cấp nói gì',
          reasonHint: 'Lưu thành ghi chú nội bộ trên đơn. Có hẹn mới thì điền ngày để đơn rời nhóm quá hẹn.', // prettier-ignore
          done: 'Đã ghi việc giục',
          build: ({ id, reason, date }) => {
            const calls: ApiCall[] = [NOTE(id, `[Đã giục NCC] ${reason}`)]
            if (date)
              calls.push({ path: `/api/dept/supply/pos/${id}/reschedule`, method: 'POST', body: { expected_at: date, reason } }) // prettier-ignore
            return calls
          },
        },
        reschedule(status, notOwn),
        EDIT_TERMS(notOwn),
        REOPEN(notReopen),
        DUP,
        DELETE('Đơn đã ra khỏi cửa — sổ phải giữ lại vết, dùng "Huỷ đơn" thay vì xoá'),
        REASSIGN(canReassign),
        CANCEL(notCancel),
      ]

    case 'received':
      return [
        { ...OPEN, primary: true },
        // Về đủ (0280, 28/10/2026): vẫn điều chỉnh được nhưng CHỈ GIÁ — NCC đối
        // chiếu công nợ báo giá khác; phiếu nhập kho định giá lại theo.
        ADJUST(notOwn),
        EDIT_TERMS(notOwn),
        DUP,
        DELETE('Đơn đã đóng sổ — không xoá được nữa'),
      ]

    case 'cancelled':
      return [
        { ...OPEN, primary: true },
        { ...DUP, label: 'Tạo lại từ đơn này' },
        DELETE('Đơn đã đóng sổ — không xoá được nữa'),
      ]
  }
}

/**
 * BÀN GIAO — đổi người phụ trách đơn.
 *
 * Có mặt ở MỌI bước còn sống, vì lý do dùng nó không liên quan tới bước: người
 * phụ trách nghỉ phép, nghỉ việc, hay chia lại việc trong phòng. Một phòng
 * nhiều người thì đây là thao tác hàng ngày, mà trước 16/09/2026 nó chỉ có ở
 * trang chi tiết — muốn chuyển 12 đơn là mở 12 trang.
 *
 * Chạy hàng loạt được, và là hành động hàng loạt DUY NHẤT không đòi mọi đơn
 * cùng bước: giao việc không phụ thuộc đơn đang ở đâu.
 */
const REASSIGN = (blocked?: string): Action => ({
  id: 'reassign',
  label: 'Bàn giao',
  ui: 'sheet',
  stakes: 'vua',
  blocked,
  needPerson: true,
  done: 'Đã bàn giao',
  consequence:
    'Người nhận sẽ phụ trách đơn: sửa nháp, gửi duyệt, theo dõi giao hàng. Việc bàn giao được ghi vào lịch sử.',
  bulk: true,
  build: ({ id, personId }) => [
    { path: `/api/dept/supply/pos/${id}/reassign`, method: 'POST', body: { user_id: personId } }, // prettier-ignore
  ],
})

function reschedule(status: PoStatus, notOwn?: string): Action {
  const g = canReschedule(status)
  return {
    id: 'reschedule',
    label: 'Đổi hẹn giao',
    ui: 'sheet',
    stakes: 'vua',
    blocked: notOwn ?? (g.ok ? undefined : g.reason),
    needReason: true,
    needDate: true,
    reasonLabel: 'Vì sao đổi',
    reasonHint:
      'Ghi vào vết của đơn — sau này ai hỏi "ai dời, dời vì gì" còn có chỗ tra.',
    done: 'Đã đổi hẹn giao',
    /* Dời hẹn HÀNG LOẠT: nhà cung cấp gọi báo lùi một tuần thì thường lùi cả
       mấy đơn đang chạy của họ, không phải một đơn. */
    bulk: true,
    build: ({ id, reason, date }) => [
      { path: `/api/dept/supply/pos/${id}/reschedule`, method: 'POST', body: { expected_at: date, reason } }, // prettier-ignore
    ],
  }
}

/**
 * MỌI hành động hàng loạt của một tập đơn, kèm lý do khoá của từng cái.
 *
 * Trước 16/09/2026 hàm này trả về ĐÚNG MỘT hành động, và chỉ trả khi mọi đơn
 * cùng một bước — chọn 5 đơn mà 3 nháp 2 đã duyệt thì thanh chỉ nói "các đơn
 * đang chọn không cùng một bước" rồi thôi. Người dùng không biết mình vừa mất
 * những gì, và không biết phải bỏ chọn đơn nào để làm được việc.
 *
 * Nay trả ĐỦ DANH SÁCH, mỗi cái tự nói vướng gì — đúng lối Action Pane của
 * Dynamics, nơi nút luôn có mặt và chỉ xám đi. Hai thay đổi đi kèm:
 *
 *  · **Bàn giao** áp cho mọi bước, nên nó là hành động hàng loạt duy nhất chạy
 *    được khi tập chọn lẫn lộn bước. Giao việc không phụ thuộc đơn đang ở đâu.
 *  · Lý do khoá ĐẾM ĐƯỢC: "3/5 đơn không ở bước Nháp" chỉ thẳng phải bỏ bao
 *    nhiêu dòng, thay vì một câu chung chung.
 */
export type BulkRow = {
  /** Id đơn — để thanh chọn kể tên đơn bị bỏ qua. Thiếu thì dùng số thứ tự. */
  id?: string
  status: PoStatus
  own: boolean
  /** Đơn chưa có hẹn giao — gửi duyệt / trình GĐ / NCC xác nhận bỏ qua nó. */
  noEta?: boolean
  /** Đơn do chính người xem phụ trách (bước trưởng phòng xem, `Perm.tp.minh`). */
  tpMinh?: boolean
  /** Đơn chờ duyệt đã có dấu "trưởng phòng đã xem" (`Perm.tp.daXem`). */
  daXem?: boolean
}

export type BulkAction = {
  action: Action
  /** Có = nút xám: KHÔNG đơn nào làm được, hoặc tập lẫn bước. */
  blocked?: string
  /** Đơn sẽ chạy, mỗi đơn kèm hành động CỦA NÓ (cùng id, `build` theo bước của đơn). */
  run: { id: string; action: Action }[]
  /** Đơn biết trước là không làm được — bỏ qua, kể tên + lý do (Q3). */
  skip: { id: string; why: string }[]
  /** Đơn không có việc này ở bước của nó — lý do của nút xám khi tập lẫn bước. */
  lack: string[]
}

/** Lý do biết trước một đơn sẽ bị server chặn — để bỏ qua nó thay vì chạy rồi hỏng. */
function biChanTruoc(a: Action, r: BulkRow): string | undefined {
  if (a.blocked) return a.blocked
  if (r.status === 'draft' && r.noEta && (a.id === 'submit' || a.id === 'review'))
    return 'chưa có hẹn giao — điền "Thời gian giao hàng" ở trang đơn rồi mới trình được'
  return undefined
}

/**
 * MỌI hành động hàng loạt của một tập đơn — mỗi việc nói đơn nào chạy, đơn nào
 * bỏ qua và vì sao.
 *
 * Lịch sử: trước 16/09/2026 trả ĐÚNG MỘT hành động khi mọi đơn cùng bước; từ
 * 16/09 trả đủ danh sách kèm lý do khoá đếm được; 30/11/2026 (bản vẽ chọn nhiều
 * đơn, Q3) thêm `run`/`skip`: một đơn trong mẻ biết trước là hỏng (chưa hẹn giao,
 * của người khác) thì BỎ QUA nó và kể tên, không khoá cả nút. Nút chỉ xám khi
 * không đơn nào làm được, hoặc tập lẫn bước (`lack` = đơn ở bước không có việc này).
 *
 * Bàn giao áp cho mọi bước nên là việc duy nhất chạy được khi tập lẫn bước.
 */
export function bulkActionsFor(
  rows: BulkRow[],
  perm: {
    approve: boolean
    reassign?: boolean
    /**
     * Người xem có phải trưởng phòng CƯ không. Thiếu = bước trưởng phòng xem
     * không áp (admin / GĐ / chưa ai giữ vai) — như `Perm.tp` thiếu.
     */
    tpToi?: boolean
  },
): BulkAction[] {
  if (rows.length === 0) return []
  const id = (r: BulkRow, i: number) => r.id ?? String(i)

  const order: ActionId[] = []
  const per = new Map<ActionId, { id: string; row: BulkRow; action: Action }[]>()
  rows.forEach((r, i) => {
    const acts = actionsFor(r.status, {
      own: r.own,
      approve: perm.approve,
      reassign: perm.reassign,
      noEta: r.noEta,
      tp:
        perm.tpToi === undefined
          ? undefined
          : { toi: perm.tpToi, minh: !!r.tpMinh, daXem: !!r.daXem },
    })
    for (const a of acts) {
      if (!a.bulk) continue
      if (!per.has(a.id)) {
        per.set(a.id, [])
        order.push(a.id)
      }
      per.get(a.id)!.push({ id: id(r, i), row: r, action: a })
    }
  })

  /*
    NV KHÔNG TRÌNH GĐ (Q7): với NV, bước nháp chỉ có "Gửi thẳng Giám đốc" (không
    chạy hàng loạt). Nút "Đã xem — trình GĐ" vẫn bày, xám, nói ai làm được — nút
    biến mất thì NV không biết việc đó có tồn tại.
  */
  const nvNhap = perm.tpToi === false && rows.some((r) => r.status === 'draft')
  const out: BulkAction[] = []
  if (nvNhap && !per.has('review')) {
    out.push({
      action: REVIEW('draft'),
      blocked:
        'Chỉ trưởng phòng Cung ứng trình GĐ cả mẻ — mở từng đơn để "Gửi thẳng Giám đốc"',
      run: [],
      skip: [],
      lack: [],
    })
  }

  const steps = [...new Set(rows.map((r) => PO_STATUS_LABEL[r.status] ?? r.status))]
  for (const aid of order) {
    const list = per.get(aid)!
    const action = list[0].action
    if (list.length < rows.length) {
      const co = new Set(list.map((x) => x.id))
      const lack = rows.map(id).filter((x) => !co.has(x))
      out.push({
        action,
        blocked:
          steps.length > 1
            ? `${lack.length}/${rows.length} đơn đang chọn không làm được việc này — tập đang lẫn ${steps.length} bước (${steps.join(' · ')})`
            : `${lack.length}/${rows.length} đơn đang chọn không làm được việc này`,
        run: [],
        skip: [],
        lack,
      })
      continue
    }
    const run: BulkAction['run'] = []
    const skip: BulkAction['skip'] = []
    for (const x of list) {
      const why = biChanTruoc(x.action, x.row)
      if (why) skip.push({ id: x.id, why })
      else run.push({ id: x.id, action: x.action })
    }
    const whys = [...new Set(skip.map((s) => s.why))]
    out.push({
      action,
      blocked:
        run.length > 0
          ? undefined
          : whys.length === 1
            ? whys[0]
            : `Không đơn nào làm được: ${whys.join(' · ')}`,
      run,
      skip,
      lack: [],
    })
  }
  return out
}

/** `Perm.san` của một đơn: có khi NCC của đơn là sàn (0279). */
export function sanCua(
  po: { supplier_id: string; marketplace_shop?: string | null },
  suppliers: { id: string; is_marketplace?: boolean }[],
): Perm['san'] {
  const s = suppliers.find((x) => x.id === po.supplier_id)
  return s?.is_marketplace ? { shop: po.marketplace_shop ?? null } : undefined
}
