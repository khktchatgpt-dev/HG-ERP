import '@/events/register'
import { emit } from '@/events/bus'
import { assertAction } from '@/modules/core/rbac/rbac.service'
import type { User } from '@/modules/core/users/users.repo'
import { BadRequest, Conflict, NotFound } from '@/server/http'
import {
  chanGhi,
  chuanKyHieu,
  chuanSoHd,
  khoaHd,
  nhanHd,
  phieuDoiHd,
  type PhieuChon,
} from '@/lib/hoa-don-ncc'
import { receiptInvoiceRepo, type InvoiceDoc } from './receipt-invoice.repo'
import type { ReceiptInvoiceInput } from './receipt-invoice.schema'

const dmy = (d: string) => d.split('-').reverse().join('/')
const nhanDay = (h: InvoiceDoc['invoice']) =>
  h ? `${nhanHd(h)} ngày ${dmy(h.date)}` : null

/** Phiếu ghi được hoá đơn: phiếu NHẬP đã ghi sổ, không phải phiếu đảo. */
const laPhieuNhap = (d: InvoiceDoc) =>
  d.kind === 'receipt' && d.status === 'posted' && !d.reversal_of_doc_id

/**
 * GHI SỐ HOÁ ĐƠN NCC LÊN PHIẾU NHẬP (0306, bản vẽ XrJg473jDFvKXHZfKAX6vA bản 2).
 * Một lượt = MỘT hoá đơn cho một hay nhiều phiếu của CÙNG một NCC (Q2). Không đổi
 * tồn, không đổi giá, ghi được cả khi kỳ kho đã chốt (Q6). Vết trước → sau vào
 * Trao đổi của đơn mua, cùng sự kiện với "Sửa thông tin phiếu".
 */
export const receiptInvoiceService = {
  async ghi(
    user: User,
    input: ReceiptInvoiceInput,
  ): Promise<{ count: number; label: string | null }> {
    await assertAction(user, 'accounting.receipt_invoice.write')
    const ids = [...new Set(input.doc_ids)]
    const docs = await receiptInvoiceRepo.docs(ids)
    if (docs.length !== ids.length) throw NotFound('Có phiếu không tồn tại')
    const sai = docs.filter((d) => !laPhieuNhap(d))
    if (sai.length > 0)
      throw BadRequest(
        `${sai.map((d) => d.code).join(', ')} không phải phiếu nhập đã ghi sổ — phiếu đảo / xuất không mang hoá đơn`,
      )
    const khongNcc = docs.filter((d) => d.suppliers.length !== 1)
    if (khongNcc.length > 0)
      throw BadRequest(
        `${khongNcc.map((d) => d.code).join(', ')} không thuộc đúng một NCC — hoá đơn ghi ở chi tiết phiếu`,
      )

    const symbol = chuanKyHieu(input.symbol)
    const no = chuanSoHd(input.no)
    const date = no ? input.date : null
    const chon: PhieuChon[] = docs.map((d) => ({
      doc_id: d.id,
      doc_code: d.code,
      supplier_id: d.suppliers[0].id,
      supplier_name: d.suppliers[0].name,
      kind: 'in',
      invoice: d.invoice,
    }))

    if (no) {
      const chan = chanGhi({ ds: chon, symbol, no, date })
      if (chan) throw BadRequest(chan)
      const ncc = chon[0].supplier_id
      // Q5 — cùng hoá đơn đã thuộc NCC khác: gần như chắc gõ nhầm.
      const khac = (await receiptInvoiceRepo.docsWithInvoice(symbol, no)).filter((d) =>
        d.suppliers.some((s) => s.id !== ncc),
      )
      if (khac.length > 0) {
        const s = khac[0].suppliers.find((x) => x.id !== ncc)!
        throw Conflict(
          `${nhanHd({ symbol, no })} đã là hoá đơn của ${s.name} (${khac.map((d) => d.code).join(', ')}). Kiểm lại số trên tờ hoá đơn.`,
          'INVOICE_OTHER_SUPPLIER',
        )
      }
      const doi = phieuDoiHd(chon, { symbol, no })
      if (doi.length > 0 && !input.ghi_de)
        throw Conflict(
          `${doi.map((d) => d.doc_code).join(', ')} đang mang hoá đơn khác — xác nhận để đổi`,
          'INVOICE_REPLACE',
        )
    }

    const moi = no && date ? { symbol, no, date } : null
    const doiThat = docs.filter(
      (d) => (d.invoice ? khoaHd(d.invoice) + d.invoice.date : '') !== (moi ? khoaHd(moi) + moi.date : ''), // prettier-ignore
    )
    if (doiThat.length === 0) throw BadRequest('Không có phiếu nào thay đổi hoá đơn')

    await receiptInvoiceRepo.set(
      doiThat.map((d) => d.id),
      { symbol, no, date },
      user.id,
    )
    const after = nhanDay(moi)
    await Promise.all(
      doiThat.flatMap((d) =>
        d.po_ids.slice(0, 1).map((po_id) =>
          emit({
            name: 'warehouse.doc.info_edited',
            doc_id: d.id,
            doc_code: d.code,
            po_id,
            actor_id: user.id,
            actor_name: user.name ?? user.email,
            reason: moi ? 'Bổ sung hoá đơn NCC' : 'Gỡ hoá đơn NCC ghi nhầm',
            changes: [{ label: 'Hoá đơn NCC', before: nhanDay(d.invoice), after }],
          }),
        ),
      ),
    )
    return { count: doiThat.length, label: moi ? nhanHd(moi) : null }
  },
}
