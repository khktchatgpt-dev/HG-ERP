'use client'

import type { MauGan, PoForm } from '@/lib/po-form'
import { PO_TEMPLATE_META, type PoTemplate } from '@/lib/po-template'

/**
 * Ô CHỌN MẪU ĐƠN — một ô cho cả đầu đơn lẫn thanh lưới (12/10/2026).
 *
 * Đơn mới KHÔNG có mẫu cho tới khi người soạn chọn (`value` null → dòng "— Chọn
 * mẫu đơn —"). Mẫu NCC hay dùng chỉ là GỢI Ý: đứng đầu danh sách, kèm tên NCC —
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
  className,
}: {
  value: PoTemplate | null
  /** Mẫu đang gắn trên đơn — mẫu tự đặt thì ô hiện tên mẫu đó. */
  mau?: MauGan | null
  /** Mẫu phòng tự đặt (0333). */
  forms?: readonly PoForm[]
  goiY?: PoTemplate | null
  nccTen?: string | null
  onChon: (t: PoTemplate, id: string | null) => void
  className?: string
}) {
  const all = Object.values(PO_TEMPLATE_META)
  const ds = goiY ? [PO_TEMPLATE_META[goiY], ...all.filter((m) => m.key !== goiY)] : all
  const tuDat = forms.filter((f) => !f.is_base)
  const conDung = !mau?.id || tuDat.some((f) => f.id === mau.id)
  return (
    <select
      aria-label="Mẫu đơn"
      className={className}
      value={value == null ? '' : mau?.id ? `f:${mau.id}` : value}
      onChange={(e) => {
        const v = e.target.value
        const f = tuDat.find((x) => `f:${x.id}` === v)
        if (f) onChon(f.base_template, f.id)
        else if (v && !v.startsWith('f:')) onChon(v as PoTemplate, null)
      }}
    >
      {value == null && (
        <option value="" disabled>
          — Chọn mẫu đơn —
        </option>
      )}
      {/* Mẫu đã bỏ khỏi danh sách nhưng đơn này vẫn dùng — hiện tên, không cho chọn lại. */}
      {!conDung && (
        <option value={`f:${mau!.id}`} disabled>
          {mau!.name}
        </option>
      )}
      {tuDat.length > 0 && (
        <optgroup label="Mẫu phòng tự đặt">
          {tuDat.map((f) => (
            <option key={f.id} value={`f:${f.id}`}>
              {f.name}
            </option>
          ))}
        </optgroup>
      )}
      {ds.map((m) => (
        <option key={m.key} value={m.key} title={m.hint}>
          {m.label}
          {m.key === goiY ? ` · ${nccTen?.trim() || 'NCC này'} hay dùng` : ''}
        </option>
      ))}
    </select>
  )
}
