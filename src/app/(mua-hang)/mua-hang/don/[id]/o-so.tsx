'use client'

import { useState } from 'react'
import { fmtSoVn } from '@/lib/po-fields'

/** ĐVT đo lường — SL có thể lẻ, nên "1.500" không chắc là một nghìn rưỡi. */
const DVT_DO =
  /^(kg|g|gram|tấn|tạ|yến|m|mét|md|cm|mm|m2|m²|mét vuông|m3|m³|khối|mét khối|l|lít|lit|ml)$/i

/** ĐVT đếm chiếc (cái, bộ, cây, tấm…): SL không bao giờ lẻ ba chữ số. */
export const laDvtDem = (unit: string | null | undefined) => {
  const u = unit?.trim() ?? '' // bản gõ dở đời cũ có dòng thiếu ĐVT
  return u !== '' && !DVT_DO.test(u)
}

/**
 * Lưới bày số có dấu chấm hàng nghìn nên người dùng gõ theo đúng như thế: "1.509" ở ô giá
 * VND là một nghìn năm trăm lẻ chín. `toNum` chung đọc dấu chấm là thập phân (1,509) — chỗ
 * gọi bật `nghin` khi số lẻ ba chữ số là chuyện không thể có. "0.125" vẫn là số lẻ.
 */
export const boDauNghin = (s: string) => {
  const t = s.trim().replace(/\s(?=\d{3})/g, '')
  return /^[1-9]\d{0,2}([.,]\d{3})+$/.test(t) ? t.replace(/[.,]/g, '') : t
}

/**
 * Ô SỐ CỦA LƯỚI DÒNG HÀNG (27/12/2026) — viết tay, không qua kit.
 *
 * Nằm yên thì bày số kiểu Việt Nam (1.509 · 17,5); vào ô thì về số trần và bôi đen sẵn, gõ
 * là thay như Excel. Giữ bản nháp khi gõ, chốt lúc rời ô; lăn chuột không đổi số.
 */
export function OSo({
  label,
  value,
  onCommit,
  placeholder,
  nghin,
  may,
  title,
}: {
  label: string
  /** Số đã chốt dạng chuỗi trần ("1509", "17.5"), '' = trống. */
  value: string
  onCommit: (v: string) => void
  placeholder?: string
  /** Đọc "1.509" là 1509 — chỉ bật cho giá VND và SL đếm chiếc. */
  nghin?: boolean
  /** Số máy tính ra (quy đổi) — chữ nghiêng; gõ đè được. */
  may?: boolean
  title?: string
}) {
  const [nhap, setNhap] = useState<string | null>(null)
  const [vao, setVao] = useState(false)
  const n = Number(value)
  const yen = value === '' || !Number.isFinite(n) ? value : fmtSoVn(n)
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      autoComplete="off"
      className={['num bdh-so', may && 'may'].filter(Boolean).join(' ')}
      title={title}
      value={nhap ?? (vao ? value.replace('.', ',') : yen)}
      placeholder={placeholder}
      onFocus={(e) => {
        const o = e.currentTarget
        setVao(true)
        requestAnimationFrame(() => document.activeElement === o && o.select())
      }}
      onChange={(e) => setNhap(e.target.value)}
      onBlur={() => {
        if (nhap != null) onCommit(nghin ? boDauNghin(nhap) : nhap)
        setNhap(null)
        setVao(false)
      }}
      onWheel={(e) => e.currentTarget.blur()}
    />
  )
}
