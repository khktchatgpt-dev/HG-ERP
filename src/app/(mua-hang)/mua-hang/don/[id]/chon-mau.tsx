'use client'

import type { MauGan, PoForm } from '@/lib/po-form'
import { ChonNhom, khop, type DongChon } from '../../_erp/chon-nhom'
import { PO_TEMPLATE_META, type PoTemplate } from '@/lib/po-template'

/**
 * Ô CHỌN MẪU ĐƠN ở đầu đơn (12/10/2026; 27/12 cùng loại ô với việc / NCC / thuế).
 *
 * Đơn mới KHÔNG có mẫu cho tới khi người soạn chọn (`value` null → ô để trống). Mẫu NCC hay dùng chỉ là GỢI Ý: đứng đầu danh sách, kèm tên NCC —
 * không tự áp như bản 26/09, vì một NCC có thể giao nhiều loại hàng (Hiệp Hưng
 * giao cả thùng carton lẫn tem nhãn).
 */
export function ChonMau({
  value,
  mau,
  forms = [],
  goiY,
  nccTen,
  onChon,
}: {
  value: PoTemplate | null
  /** Mẫu đang gắn trên đơn — mẫu tự đặt thì ô hiện tên mẫu đó. */
  mau?: MauGan | null
  /** Mẫu phòng tự đặt (0333). */
  forms?: readonly PoForm[]
  goiY?: PoTemplate | null
  nccTen?: string | null
  onChon: (t: PoTemplate, id: string | null) => void
}) {
  const all = Object.values(PO_TEMPLATE_META)
  const tuDat = forms.filter((f) => !f.is_base)
  const dongMau = (m: (typeof all)[number]): DongChon => ({
    value: m.key,
    label: m.label,
    hint: m.hint,
  })
  // prettier-ignore
  const nhom = [
    { title: `${nccTen?.trim() || 'NCC này'} hay dùng`, rows: goiY ? [dongMau(PO_TEMPLATE_META[goiY])] : [] },
    { title: 'Mẫu phòng tự đặt', rows: tuDat.map((f): DongChon => ({ value: `f:${f.id}`, label: f.name })) },
    { title: goiY || tuDat.length ? 'Mẫu có sẵn' : 'Mẫu đơn', rows: all.filter((m) => m.key !== goiY).map(dongMau) },
  ]
  return (
    <ChonNhom
      label="Mẫu đơn"
      placeholder="Chọn loại hàng"
      listWidth={340}
      value={value == null ? '' : mau?.id ? `f:${mau.id}` : value}
      // Mẫu tự đặt đã bỏ khỏi danh sách mà đơn vẫn dùng: ô vẫn hiện tên, không chọn lại được.
      text={value == null ? '' : mau?.id ? mau.name : PO_TEMPLATE_META[value].label}
      nhom={(q) =>
        nhom.map((g) => ({
          ...g,
          rows: g.rows.filter((x) => !q || khop(q, x.label, x.hint)),
        }))
      }
      onPick={(v) => {
        const f = tuDat.find((x) => `f:${x.id}` === v)
        if (f) onChon(f.base_template, f.id)
        else if (!v.startsWith('f:')) onChon(v as PoTemplate, null)
      }}
    />
  )
}
