import type { PoHeader } from '@/app/(mua-hang)/mua-hang/don/_lib/po-draft'
import { ganMau } from '@/lib/po-form'
import { poTemplateMeta } from '@/lib/po-template'
import { thueMacDinh } from '@/lib/po-thue'
import { retemplate } from './chung-tu'
import type { Props } from './don-chung-tu.shared'
import { daTuChinh, mauDuyNhat, theoNcc, tienCua } from './theo-ncc'

type P = Pick<
  Props,
  'po' | 'lines' | 'seedHeader' | 'suppliers' | 'thueNcc' | 'forms' | 'mauTheoNcc'
>

const thueCua = (p: P, sid: string) => thueMacDinh({ ncc: p.thueNcc?.[sid], nccVat: p.suppliers.find((s) => s.id === sid)?.vat_rate }) // prettier-ignore

/** Đơn mới mở kèm NCC sẵn (`?ncc=`): mẫu, tiền tệ, thuế theo NCC đó — như vừa chọn tay. */
export function khoiTaoTheoNcc(p: P, h: PoHeader): PoHeader {
  if (!h.supplierId) return h
  const duy = mauDuyNhat(p.mauTheoNcc?.[h.supplierId], p.forms)
  const h1 = duy ? { ...retemplate(h, duy.t), mau: ganMau(duy.t, poTemplateMeta(duy.t).label, p.forms ?? [], duy.id), mauMoi: true } : h // prettier-ignore
  const s = p.suppliers.find((x) => x.id === h.supplierId)
  return theoNcc(h1, { id: h.supplierId, currency: tienCua(s) }, thueCua(p, h.supplierId), { vat: false, currency: false }) // prettier-ignore
}

/** Ô tiền tệ / thuế nào người soạn đã tự chỉnh — khác số mặc định của NCC thì là tự chỉnh. */
export function tuChinhCua(p: P, h: PoHeader) {
  const s = p.suppliers.find((x) => x.id === h.supplierId)
  return daTuChinh(h, tienCua(s), thueCua(p, h.supplierId))
}

/**
 * Đơn đã có mẫu chưa. Nháp lưu khi CHƯA chọn mẫu mang mẫu mặc định `accessory` và không
 * có dòng nào — mở lại phải hỏi mẫu, không để lặng lẽ thành đơn phụ kiện.
 */
export function daCoMau(p: P, h: PoHeader): boolean {
  if (p.po) return p.lines.length > 0 || h.template !== 'accessory' || !!h.mau?.id
  return !!p.seedHeader || !!h.mauMoi
}
