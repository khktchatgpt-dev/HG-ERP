'use client'

import { useRef, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { isoToVn, maskVnDate, vnToIso } from '@/lib/date-vn'

/**
 * Ô NGÀY dd/mm/yyyy của khu Sản xuất / Thống kê (gia công UX vòng 1, U-4 — bản vẽ
 * X4XzD4mFanXSSnZUo61DKR). `<input type="date">` vẽ chữ theo NGÔN NGỮ TRÌNH DUYỆT:
 * Chrome tiếng Anh hiện mm/dd/yyyy, và 03/08 với 08/03 không cách nào phân biệt.
 *
 * Cùng luật với ô ngày của khu Kho (`warehouse/_erp/o-nhap.tsx` → `ONgay`) nhưng là bản
 * RIÊNG của khu — hai phòng không import giao diện của nhau. Gõ "141226" thành 14/12/2026
 * (`maskVnDate`); giá trị vào/ra vẫn là ISO nên chỗ gọi không đổi. Báo ra ngoài khi
 * chữ thành một ngày CÓ THẬT; gõ dở rồi rời ô thì trả về ngày đang giữ. [min, max] chỉ
 * gạch đỏ chữ + giới hạn lịch — KHÔNG nuốt ngày, như ô type=date cũ: màn tự nói câu chặn
 * của nó ("ngày ghi sổ không được sau hôm nay"), nuốt im lặng là người gõ không biết vì sao. Nút lịch mở bộ chọn của trình duyệt qua `showPicker` trên một input
 * type=date trong suốt (không được `display:none` — showPicker từ chối phần tử không vẽ).
 */
export function ONgay({
  value,
  onChange,
  label,
  min,
  max,
  disabled,
  id,
  className,
}: {
  /** ISO yyyy-mm-dd, hoặc ''. */
  value: string
  onChange: (iso: string) => void
  /** Tên ô cho trình đọc màn hình ("Ngày ghi sổ", "Từ ngày"…). */
  label: string
  min?: string
  max?: string
  disabled?: boolean
  id?: string
  /** Lớp của ô chữ (vd `sx-cell num` trong lưới). */
  className?: string
}) {
  const [text, setText] = useState(() => isoToVn(value))
  const [seen, setSeen] = useState(value)
  const lich = useRef<HTMLInputElement>(null)
  if (seen !== value) {
    setSeen(value)
    if (vnToIso(text) !== (value || null)) setText(isoToVn(value))
  }
  const iso = vnToIso(text)
  const ngoai = !!iso && ((!!min && iso < min) || (!!max && iso > max))
  const moLich = () => {
    const o = lich.current
    if (!o) return
    try {
      o.showPicker()
    } catch {
      o.focus()
    }
  }
  return (
    <span className="sx-ngay">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={10}
        placeholder="dd/mm/yyyy"
        className={[className, 'ng', ngoai && 'ngoai'].filter(Boolean).join(' ')}
        aria-label={label}
        aria-invalid={ngoai || undefined}
        title={
          ngoai
            ? `Ngoài khoảng cho phép${min ? ` · từ ${isoToVn(min)}` : ''}${max ? ` · tới ${isoToVn(max)}` : ''}`
            : undefined
        }
        disabled={disabled}
        value={text}
        onChange={(e) => {
          const next = maskVnDate(e.target.value)
          setText(next)
          const v = vnToIso(next)
          if (v) onChange(v)
          else if (next === '') onChange('')
        }}
        onBlur={() => {
          if (!iso && text !== '') setText(isoToVn(value))
        }}
      />
      <input
        ref={lich}
        type="date"
        className="an"
        tabIndex={-1}
        aria-hidden
        value={value}
        min={min}
        max={max}
        disabled={disabled}
        onChange={(e) => {
          const v = e.target.value
          if (!v) return
          setText(isoToVn(v))
          onChange(v)
        }}
      />
      <button
        type="button"
        className="nut"
        aria-label={`Chọn ${label.toLowerCase()} trên lịch`}
        title="Chọn trên lịch"
        disabled={disabled}
        onClick={moLich}
      >
        <CalendarDays size={13} strokeWidth={1.8} aria-hidden />
      </button>
    </span>
  )
}
