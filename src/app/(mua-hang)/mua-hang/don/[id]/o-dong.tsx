'use client'

import { useState, type ReactNode } from 'react'
import {
  docTongGo,
  laM3MotTam,
  lineQty2,
  lineQty2Auto,
  m3MotTam,
  tongDv2,
  tongLechBac,
  tongM3,
  type Line,
  type Num,
} from '@/app/(mua-hang)/mua-hang/don/_lib/po-line'
import { fmtSoVn, type PoField } from '@/lib/po-fields'
import type { PoTemplate } from '@/lib/po-template'
import { numStr, toNum } from './don-chung-tu.shared'
import { OChuNo } from './o-chu-no'

/**
 * Ô THÔNG SỐ của dòng hàng — tách khỏi `don-chung-tu.shared` và viết tay, không qua
 * kit (26/12/2026, chủ dự án: thay dần kit ở chỗ đang sửa).
 */
const O_NHAP =
  'h-[28px] w-full rounded-[3px] border border-[var(--line)] bg-[var(--surface-card)] px-2 text-[13px] outline-none hover:border-[var(--ink-3)] focus:border-[var(--act)] focus:shadow-[0_0_0_2px_var(--act-line)]'

/** Ô số: giữ bản nháp khi gõ, chốt lúc rời ô; lăn chuột không đổi số. */
function OSo({
  label,
  value,
  onCommit,
  placeholder,
}: {
  label: string
  value: string
  onCommit: (v: string) => void
  placeholder?: string
}) {
  const [nhap, setNhap] = useState<string | null>(null)
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      value={nhap ?? value}
      placeholder={placeholder}
      onChange={(e) => setNhap(e.target.value)}
      onBlur={() => {
        if (nhap != null) onCommit(nhap)
        setNhap(null)
      }}
      onWheel={(e) => e.currentTarget.blur()}
      className={`num ${O_NHAP} text-right`}
    />
  )
}

function OChon({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: readonly { value: string; label: string }[]
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={O_NHAP}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

/** Dòng gợi ý dưới ô; có `onClick` = bấm để dùng số đó. */
function GoiY({
  tone,
  title,
  onClick,
  children,
}: {
  tone?: 'warn'
  title?: string
  onClick?: () => void
  children: ReactNode
}) {
  const cls =
    'mt-px block w-full text-right text-[11.5px] leading-[1.3] whitespace-nowrap'
  const mau = tone === 'warn' ? 'text-[var(--warn)]' : onClick ? 'text-[var(--act-text)]' : 'text-[var(--ink-3)]' // prettier-ignore
  return onClick ? (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`${cls} ${mau} font-semibold hover:underline`}
    >
      {children}
    </button>
  ) : (
    <div title={title} className={`${cls} ${mau}`}>
      {children}
    </div>
  )
}

/* ── ô theo `kind` của PO_FIELDS — dùng ở cả lưới và chi tiết dòng ───────── */

export function ViewCell({
  f,
  l,
  template,
}: {
  f: PoField
  l: Line
  template: PoTemplate
}) {
  if (f.kind === 'calc') {
    const v = lineQty2(template, l) ?? tongDv2(template, l)
    return <span className="num">{v == null ? '—' : fmtSoVn(v)}</span>
  }
  if (f.kind === 'm3sheet') return <M3Tam l={l} />
  if (f.kind === 'inner')
    return (
      <span className="num">
        {[l.inner_l_mm, l.inner_w_mm, l.inner_h_mm]
          .map((x) => (x === '' ? '?' : x))
          .join(' × ')}
      </span>
    )
  if (f.kind === 'unit2')
    return (
      <span className="num">
        {l.unit2_per_unit === '' ? '—' : `${l.unit2_per_unit} ${l.unit2_label}`}
      </span>
    )
  if (f.kind === 'cartonBasis')
    return (
      <>{f.options?.find((o) => o.value === l.carton_basis)?.label ?? l.carton_basis}</>
    )
  const v = f.field ? (l as unknown as Record<string, Num | string>)[f.field] : ''
  if (v === '' || v == null) return <span className="text-[var(--ink-empty)]">—</span>
  return typeof v === 'number' ? (
    <span className="num">{fmtSoVn(v)}</span>
  ) : (
    <>{String(v)}</>
  )
}

export function EditCell({
  f,
  l,
  template,
  onField,
  onPatch,
}: {
  f: PoField
  l: Line
  template: PoTemplate
  onField: (v: string) => void
  onPatch: (part: Partial<Line>) => void
}) {
  switch (f.kind) {
    case 'm3sheet':
      return <M3Tam l={l} />
    case 'calc': {
      /*
        TỔNG GÕ ĐÈ ĐƯỢC (02/10/2026 — user chốt "cho ghi đè tổng thật"). Ô trống =
        tự tính (số tự tính hiện làm placeholder); gõ số = theo đúng số trên tờ
        NCC, tiền tính theo số này. Xoá trắng ô là về tự tính.
      */
      const manual = l.qty2_manual ?? ''
      const auto = lineQty2Auto(template, l)
      // Xốp tính theo TẤM thì không có tổng tính tiền, nhưng tổng m³ vẫn phải bày để
      // đối chiếu báo giá NCC (09/10/2026 — hai cột Đơn giá / Đơn giá m³).
      const shown = manual === '' ? (lineQty2(template, l) ?? tongDv2(template, l)) : null
      return (
        <>
          <OSo
            label={f.label}
            value={numStr(manual)}
            onCommit={(v) => onPatch({ qty2_manual: docTongGo(template, l, v) })}
            placeholder={shown == null ? '—' : shown.toLocaleString('vi-VN')}
          />
          {/* Xốp (05/10/2026, đơn THL): hai lỗi đắt nhất bày NGAY tại ô — gõ m³
              MỘT tấm vào ô tổng, và dòng có số khối mà tiền vẫn tính theo tấm. */}
          {tongLechBac(template, l) ? (
            <GoiY
              tone="warn"
              title={`Số gõ ${numStr(manual)} lệch rất xa số tự tính từ kích thước / định mức — thường là gõ nhầm dấu thập phân (179,200 gõ thành 179200). Bấm để dùng số tự tính.`}
              onClick={() => onPatch({ qty2_manual: '' })}
            >
              gõ nhầm? dùng {tongLechBac(template, l)!.auto.toLocaleString('vi-VN')} ↩
            </GoiY>
          ) : laM3MotTam(l) ? (
            <GoiY
              tone="warn"
              title={`Ô này là TỔNG m³ của cả dòng — ${numStr(manual)} là m³ của MỘT tấm. Bấm để dùng tổng ${tongM3(l)?.toLocaleString('vi-VN')} m³ và tính tiền theo m³.`}
              onClick={() => onPatch({ qty2_manual: '', carton_basis: 'm3' })}
            >
              m³ 1 tấm? dùng {tongM3(l)?.toLocaleString('vi-VN')} ↩
            </GoiY>
          ) : manual !== '' ? (
            <GoiY
              title="Tổng gõ tay — bấm để về số tự tính"
              onClick={() => onPatch({ qty2_manual: '' })}
            >
              tự tính {auto == null ? '—' : auto.toLocaleString('vi-VN')} ↩
            </GoiY>
          ) : shown != null && shown > 0 ? (
            // Ô trống = máy đang tự tính; số chỉ là placeholder mờ nên nhìn tưởng
            // ô chưa có gì và người soạn gõ đè (chị Nga 09/10/2026) — nói rõ ra.
            <GoiY title="Máy tự tính từ kích thước × SL đặt — không cần gõ. Chỉ gõ khi tờ NCC ghi tổng khác.">
              ✓ tự tính
            </GoiY>
          ) : null}
          {template === 'foam' &&
            l.carton_basis !== 'm3' &&
            !laM3MotTam(l) &&
            // "tiền theo tấm · đổi m³" BỎ 09/10/2026: lưới xốp có hai cột Đơn giá /
            // Đơn giá m³ — gõ cột nào là chọn cơ sở tiền, nhắc ở đây thành thừa.
            (m3MotTam(l) == null && manual !== '' ? (
              // Chưa có kích thước thì KHÔNG cho đổi m³ — máy sẽ lấy số gõ tay
              // (thường là m³ MỘT tấm) làm tổng và ra tiền bé hẳn. Gõ quy cách
              // D×R×Dày là `withSpecDims` tự lo hết.
              <GoiY
                tone="warn"
                title="Tiền đang tính SL × đơn giá (theo tấm/cuộn). Xốp báo giá theo m³: gõ quy cách dạng 1000*800*50 — máy tự điền kích thước, tính tổng m³ và tiền theo m³."
              >
                tiền theo tấm · gõ quy cách D×R×Dày
              </GoiY>
            ) : null)}
        </>
      )
    }
    case 'number':
    case 'area':
      return (
        <OSo
          label={f.label}
          value={numStr((l as unknown as Record<string, Num>)[f.field ?? ''] ?? '')}
          onCommit={onField}
          placeholder={f.placeholder}
        />
      )
    case 'cartonBasis':
      return (
        <OChon
          label={f.label}
          value={l.carton_basis}
          onChange={(v) => onPatch({ carton_basis: v as Line['carton_basis'] })}
          options={f.options ?? []}
        />
      )
    case 'inner':
      return (
        <span className="flex gap-1">
          {(['inner_l_mm', 'inner_w_mm', 'inner_h_mm'] as const).map((k, i) => (
            <OSo
              key={k}
              label={`${f.label} ${['dài', 'rộng', 'cao'][i]}`}
              placeholder={['D', 'R', 'C'][i]}
              value={numStr(l[k])}
              onCommit={(v) => onPatch({ [k]: toNum(v) } as Partial<Line>)}
            />
          ))}
        </span>
      )
    case 'unit2':
      return (
        <span className="flex gap-1">
          <OSo
            label={`${f.label} số`}
            placeholder="17.5"
            value={numStr(l.unit2_per_unit)}
            onCommit={(v) => onPatch({ unit2_per_unit: toNum(v) })}
          />
          <OChuNo
            label={`${f.label} đơn vị`}
            placeholder="Lít"
            value={l.unit2_label}
            onCommit={(v) => onPatch({ unit2_label: v })}
          />
        </span>
      )
    case 'die':
    case 'openStyle':
    case 'text':
    default:
      return (
        <OChuNo
          label={f.label}
          mono={f.kind === 'die'}
          value={String(
            (l as unknown as Record<string, string | Num>)[f.field ?? ''] ?? '',
          )}
          onCommit={onField}
          placeholder={f.placeholder}
        />
      )
  }
}

/** m³ MỘT tấm xốp (D×R×Dày) — chỉ đọc, đúng cột "m3/tấm" của bảng NCC (09/10/2026). */
function M3Tam({ l }: { l: Line }) {
  const v = m3MotTam(l)
  return (
    <span className="num" title="D×R×Dày (mm) ÷ 10⁹ — sửa quy cách thì số này đổi theo">
      {v == null ? '—' : v.toLocaleString('vi-VN', { maximumFractionDigits: 6 })}
    </span>
  )
}
