'use client'

import { useRef, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { Popover as P } from 'radix-ui'
import { DayPicker } from 'react-day-picker'
import { vi } from 'react-day-picker/locale'
import { isoToVn, maskVnDate, vnToIso } from '@/lib/date-vn'

const THU = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
const p2 = (n: number) => String(n).padStart(2, '0')
/** Theo giờ máy — `new Date('2026-12-27')` hiểu là UTC, lệch ngày. */
const toDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return y && m && d ? new Date(y, m - 1, d) : undefined
}
const toIso = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`

/**
 * Ô HẠN GIAO: gõ liền dd/mm/yyyy (tự chèn "/"), hoặc mở lịch tiếng Việt, tuần bắt đầu
 * thứ Hai. Chỉ báo lên khi là ngày có thật; gõ dở rồi rời ô thì về ngày đang giữ.
 */
export function ONgay({
  value,
  onChange,
}: {
  value: string
  onChange: (iso: string) => void
}) {
  const [txt, setTxt] = useState<string | null>(null)
  const [mo, setMo] = useState(false)
  const o = useRef<HTMLInputElement>(null)
  const chon = value ? toDate(value) : undefined
  return (
    <P.Root open={mo} onOpenChange={setMo}>
      <input
        ref={o}
        aria-label="Hạn giao"
        aria-keyshortcuts="Alt+ArrowDown"
        inputMode="numeric"
        autoComplete="off"
        placeholder="dd/mm/yyyy"
        value={txt ?? isoToVn(value)}
        onChange={(e) => {
          const t = maskVnDate(e.target.value)
          setTxt(t)
          const iso = vnToIso(t)
          if (iso) onChange(iso)
          else if (!t) onChange('')
        }}
        onKeyDown={(e) => {
          if (e.altKey && e.key === 'ArrowDown') {
            e.preventDefault()
            setMo(true)
          }
        }}
        onBlur={() => setTxt(null)}
      />
      <P.Trigger asChild>
        <button
          type="button"
          tabIndex={-1}
          className="ddm-lich"
          aria-label="Mở lịch chọn hạn giao"
        >
          <CalendarDays size={16} strokeWidth={1.8} aria-hidden />
        </button>
      </P.Trigger>
      <P.Portal>
        <div className="kit contents">
          <P.Content
            align="end"
            sideOffset={8}
            collisionPadding={12}
            aria-label="Lịch chọn hạn giao"
            // Esc chỉ đóng lịch, không lọt ra màn (màn soạn dùng Esc làm Huỷ).
            onKeyDown={(e) => e.key === 'Escape' && e.stopPropagation()}
            onCloseAutoFocus={(e) => {
              e.preventDefault()
              o.current?.focus()
            }}
            className="ddm-hoplich z-[var(--z-pop)] rounded-[8px] border border-[var(--line)] bg-[var(--surface-card)] p-3 shadow-[0_10px_28px_rgba(15,20,28,.16)]"
          >
            <DayPicker
              mode="single"
              locale={vi}
              weekStartsOn={1}
              autoFocus
              selected={chon}
              defaultMonth={chon}
              formatters={{
                formatCaption: (m) => `Tháng ${m.getMonth() + 1}/${m.getFullYear()}`,
                formatWeekdayName: (d) => THU[d.getDay()],
              }}
              onSelect={(d) => {
                if (!d) return
                setTxt(null)
                onChange(toIso(d))
                setMo(false)
              }}
            />
          </P.Content>
        </div>
      </P.Portal>
    </P.Root>
  )
}
