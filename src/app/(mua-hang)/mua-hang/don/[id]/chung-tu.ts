import { chuanCau, KHOA_DK } from '@/lib/dau-don-mua'
import type { MauGan } from '@/lib/po-form'
import type { PoTemplate, PoTerms } from '@/lib/po-template'
import { poTemplateMeta } from '@/lib/po-template'
import {
  templateDefaults,
  type PoHeader,
} from '@/app/(mua-hang)/mua-hang/don/_lib/po-draft'
import type { Line } from '@/app/(mua-hang)/mua-hang/don/_lib/po-line'
import type { Check } from '@/components/kit'
import {
  duplicateLinePairs,
  duplicateLinesMessage,
  type DupLine,
} from '@/lib/po-line-dup'

/**
 * LOGIC THUẦN CỦA MÀN CHỨNG TỪ HỢP NHẤT — không React, có test.
 *
 * Hai việc: (1) đổi một đơn đã lưu thành `PoHeader` mà form hiểu, và ngược lại
 * dựng `PoHeader` trống cho đơn mới; (2) bảng kiểm trước khi gửi duyệt — trước
 * đây nằm inline trong `PoDetailScreen.tsx:540-573`, không kiểm được.
 */

export type PoForHeader = {
  template: PoTemplate
  mau?: MauGan | null
  production_order_id: string | null
  project_id?: string | null
  supplier_id: string
  /** Tên shop khi NCC là sàn (0279). */
  marketplace_shop?: string | null
  currency: string
  fx_rate?: number | null
  vat_rate: number | null
  price_includes_vat: boolean
  discount_amount: number | null
  discount_percent?: number | null
  discount_after_vat?: boolean | null
  discount_note?: string | null
  contract_no: string | null
  expected_at: string | null
  note: string | null
  signer_role: string | null
  terms_quality: string | null
  terms_delivery_place: string | null
  terms_payment: string | null
  terms_invoice: string | null
  terms_lead_time: string | null
}

/**
 * Đơn đã lưu → đầu đơn để sửa. ĐIỀU KHOẢN TRỐNG THÌ GIỮ TRỐNG (sửa 30/09/2026).
 *
 * Bản trước điền câu mẫu vào ô trống: mở đơn ra sửa một ghi chú rồi Lưu là đơn
 * mang luôn "Tạm ứng 50%…" mà người soạn không hề gõ — PO-2026-0111/0112 của anh
 * Truyền dính đúng vậy (đã trả về trống). Ô trống chỉ hiện gợi ý cách ghi (placeholder)
 * — muốn câu nào thì gõ câu đó, không tự chèn.
 */
export function headerFromPo(po: PoForHeader, extraLsxIds: string[]): PoHeader {
  const meta = poTemplateMeta(po.template)
  const terms: PoTerms = {
    quality: po.terms_quality ?? '',
    delivery_place: po.terms_delivery_place ?? '',
    payment: po.terms_payment ?? '',
    invoice: po.terms_invoice ?? '',
    lead_time: po.terms_lead_time ?? '',
  }
  return {
    template: po.template,
    mau: po.mau ?? null,
    poType: po.production_order_id ? 'lsx' : 'standalone',
    lsxId: po.production_order_id ?? '',
    extraLsxIds,
    projectId: po.project_id ?? '',
    supplierId: po.supplier_id,
    expectedAt: po.expected_at ? po.expected_at.slice(0, 10) : '',
    contractNo: po.contract_no ?? '',
    marketplaceShop: po.marketplace_shop ?? '',
    currency: po.currency,
    fxRate: po.fx_rate == null ? '' : Number(po.fx_rate),
    note: po.note ?? '',
    // % thắng số tiền (0292): đơn gõ % thì ô hiện lại đúng %, không hiện tiền đã tính.
    discount: po.discount_percent ?? po.discount_amount ?? '',
    discountUnit: po.discount_percent != null ? 'pct' : 'vnd',
    discountAfterVat: !!po.discount_after_vat,
    discountNote: po.discount_note ?? '',
    vat: po.vat_rate ?? '',
    inclVat: po.price_includes_vat,
    terms,
    signerRole: po.signer_role ?? meta.signerRole,
  }
}

/** Đầu đơn cho ĐƠN MỚI — mẫu 'simple', mọi thứ lấy mặc định của mẫu. */
export function newHeader(opts: {
  supplierId?: string
  lsxId?: string
  currency?: string
  template?: PoTemplate
  /**
   * Mở từ dòng TỒN KHO (mua bù tồn) — đơn ngoài lệnh ngay từ đầu.
   *
   * Mặc định còn lại là THEO LỆNH: gần như mọi đơn của phòng đều gắn lệnh sản
   * xuất, và ô "Lệnh sản xuất" bị KHOÁ khi đơn ngoài lệnh — mặc định sai thì
   * người soạn mở form ra thấy ô lệnh xám và không hiểu vì sao (đo 10/09/2026).
   */
  fromStock?: boolean
  /** Hạng mục sẵn (`?hm=` từ hồ sơ hạng mục, hoặc "Dự trữ kho" khi mua bù tồn). */
  projectId?: string
}): PoHeader {
  // Mặc định PHỤ KIỆN (26/09/2026): 0/82 đơn thật dùng "Đơn giản", phụ kiện nhiều
  // nhất (33). "Đơn giản" kéo theo VAT 10% + "giá đã gồm VAT" — soạn đơn phụ kiện
  // mà quên đổi mẫu là tổng tiền sai lặng lẽ (PO-2026-0091).
  const template = opts.template ?? 'accessory'
  const d = templateDefaults(template)
  return {
    template,
    poType: (opts.fromStock || opts.projectId) && !opts.lsxId ? 'standalone' : 'lsx',
    lsxId: opts.lsxId ?? '',
    extraLsxIds: [],
    // Mở từ dòng tồn kho = mua bù tồn: chỗ gọi truyền hạng mục "Dự trữ kho".
    projectId: opts.projectId ?? '',
    supplierId: opts.supplierId ?? '',
    expectedAt: '',
    contractNo: '',
    currency: opts.currency ?? 'VND',
    note: '',
    discount: '',
    discountUnit: 'vnd',
    discountAfterVat: false,
    discountNote: '',
    vat: d.vat,
    inclVat: d.inclVat,
    terms: d.terms,
    signerRole: d.signerRole,
  }
}

/**
 * Đổi mẫu thì điều khoản / VAT / người ký theo mẫu mới — nhưng chỉ thay câu CÒN NGUYÊN
 * của mẫu cũ. Câu người soạn đã tự gõ (hay đã xoá trắng) thì giữ: trước 27/12/2026 đổi
 * mẫu là mất sạch câu vừa gõ mà không báo gì.
 */
export function retemplate(h: PoHeader, t: PoTemplate): PoHeader {
  const cu = templateDefaults(h.template)
  const d = templateDefaults(t)
  const giu = (dang: string, mauCu: string, mauMoi: string) =>
    chuanCau(dang) === chuanCau(mauCu) ? mauMoi : dang
  const terms = { ...d.terms }
  for (const k of KHOA_DK) terms[k] = giu(h.terms[k], cu.terms[k], d.terms[k])
  return { ...h, template: t, vat: d.vat, inclVat: d.inclVat, terms, signerRole: giu(h.signerRole, cu.signerRole, d.signerRole) } // prettier-ignore
}

/**
 * BẢNG KIỂM TRƯỚC KHI GỬI DUYỆT — năm luật y hệt màn chi tiết cũ, nay là hàm
 * thuần để hai màn không lệch nhau và để test được.
 *
 * `stop` chặn gửi; `warn` cho gửi nhưng nói ra. Chỉ có nghĩa khi đơn còn ở
 * nháp hoặc chờ duyệt — đơn đã gửi NCC thì bảng kiểm không còn việc.
 */
export function poChecks(
  po: {
    status: string
    production_order_id: string | null
    expected_at: string | null
    project_id?: string | null
  },
  lines: ({ unit_price: number | null } & DupLine)[],
  today: string,
): Check[] {
  /*
    BẢNG KIỂM SỐNG TỚI BƯỚC GỬI NCC, không dừng ở bước gửi duyệt (17/09/2026).

    Bản trước tắt bảng kiểm ngay khi đơn được duyệt — đúng lúc câu "chưa có
    hẹn giao" trở thành hàng rào thật (xem `advance` ở `pos.service`). Người
    dùng thấy nút "Gửi nhà cung cấp" khoá mà không biết vì sao, vì thứ giải
    thích vừa biến mất ở màn trước đó.
  */
  const SỐNG = ['draft', 'pending_approval', 'approved']
  if (!SỐNG.includes(po.status)) return []
  /** Đơn đã duyệt = đang đứng trước cửa gửi NCC, lời nhắc thành lời chặn. */
  const sapGui = po.status === 'approved'
  const out: Check[] = []
  const noPrice = lines.filter((l) => l.unit_price == null).length
  if (lines.length === 0) out.push({ level: 'stop', what: 'Đơn chưa có dòng vật tư nào', fix: 'Thêm ít nhất một dòng' }) // prettier-ignore
  if (noPrice > 0) out.push({ level: 'stop', what: `${noPrice} dòng chưa có đơn giá`, fix: 'Nhập giá hoặc ghi “chờ báo giá”' }) // prettier-ignore
  // Ngoài lệnh là lựa chọn hợp lệ — cái phải có là HẠNG MỤC (0230, server chặn cùng luật).
  if (!po.production_order_id && !po.project_id) out.push({ level: 'stop', what: 'Đơn ngoài lệnh chưa chọn hạng mục', fix: 'Bấm "Sửa", chọn ở ô "Cho việc" — vd. Dự trữ kho, Xây dựng văn phòng' }) // prettier-ignore
  if (!po.expected_at) out.push(sapGui
    ? { level: 'stop', what: 'Chưa có hẹn giao', fix: 'Bấm "Sửa" khai ngày dự kiến — chưa có ngày thì gửi NCC xong không ai đo được trễ' }
    : { level: 'warn', what: 'Chưa có hẹn giao', fix: 'Điền hạn giao — tới bước gửi NCC là bắt buộc' }) // prettier-ignore
  else if (po.expected_at.slice(0, 10) < today) out.push({ level: 'warn', what: `Hạn giao ${dmy(po.expected_at)} đã qua`, fix: 'Cập nhật hạn hoặc ghi lý do' }) // prettier-ignore
  // Trùng THẬT (cùng mã + quy cách + chiều dài) chỉ nhắc, không chặn — lib/po-line-dup.
  const trung = duplicateLinesMessage(duplicateLinePairs(lines))
  if (trung) out.push({ level: 'warn', what: trung, fix: 'Bấm "Sửa" → "Gộp" nếu gõ trùng; cố ý tách thì bỏ qua' }) // prettier-ignore
  return out
}

const dmy = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

/** Dòng nào của lưới đang thiếu gì — để tô ô và để câu chặn lưu nói đúng dòng. */
export function lineIssues(
  template: PoTemplate,
  lines: Line[],
  problemOf: (t: PoTemplate, l: Line) => string | null,
): { index: number; why: string }[] {
  return lines
    .map((l, index) => ({ index, why: problemOf(template, l) }))
    .filter((x): x is { index: number; why: string } => x.why != null)
}
