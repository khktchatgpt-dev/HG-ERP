'use client'

import { useRef, useState } from 'react'

/**
 * Ô CÂU in lên phiếu (điều khoản, ghi chú) — đứng yên thì một dòng như mọi ô khác; bấm
 * vào thì nở ra tại chỗ: gõ nhiều dòng (Enter xuống dòng — phòng Cung ứng 21/10/2026:
 * "khó nhập, không cho xuống hàng"), bên dưới là các câu đã dùng, bấm là lấy.
 */
export function OCau({
  ten,
  nhan,
  value,
  onChange,
  goiY = [],
  mau,
  placeholder,
  mep,
  loi,
  cu,
}: {
  /** `aria-label` của ô. */
  ten: string
  /** Chữ nhãn ngắn trên ô. */
  nhan: string
  value: string
  onChange: (v: string) => void
  goiY?: { t: string; nguon: string }[]
  /** Câu của mẫu đơn — khác câu này thì có nút trả về. */
  mau?: string
  placeholder?: string
  /** Ô sát mép phải: nở về bên trái. */
  mep?: boolean
  /** Câu báo lỗi thay cho phần phụ bên phải nhãn. */
  loi?: string
  /** Câu của bản đang chạy khi ô này đã sửa (sửa đơn đã duyệt) — ô nền vàng, câu cũ gạch ngang. */
  cu?: string
}) {
  const [mo, setMo] = useState(false)
  const khung = useRef<HTMLDivElement>(null)
  const o = useRef<HTMLTextAreaElement>(null)
  const dong = value.trim() ? value.trim().split('\n').length : 0
  const nut = () => [...(khung.current?.querySelectorAll<HTMLButtonElement>('.ddm-goi button') ?? [])] // prettier-ignore
  const lay = (t: string) => {
    onChange(t)
    o.current?.focus()
  }
  // prettier-ignore
  const lop = ['ddm-o', 'ddm-cau', mo && 'mo', mep && 'mep', loi && 'thieu', cu != null && 'doi'].filter(Boolean).join(' ')
  const khacMau = mau != null && value.trim() !== mau.trim()
  return (
    <div
      ref={khung}
      className={lop}
      onFocus={() => setMo(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setMo(false)}
      onKeyDown={(e) => {
        // Phím của ô này không lọt ra màn (màn soạn dùng Esc làm Huỷ, Enter đi ô kế ở lưới).
        if (e.key === 'Enter') e.stopPropagation()
        else if (e.key === 'Escape') {
          e.stopPropagation()
          ;(document.activeElement as HTMLElement | null)?.blur()
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          const ds = nut()
          const i = ds.indexOf(document.activeElement as HTMLButtonElement)
          const cuoi = o.current && o.current.selectionStart === o.current.value.length
          if (i < 0 && (e.key === 'ArrowUp' || !cuoi)) return
          e.preventDefault()
          const j = i + (e.key === 'ArrowDown' ? 1 : -1)
          if (j < 0) o.current?.focus()
          else ds[Math.min(j, ds.length - 1)]?.focus()
        }
      }}
    >
      <div className="ddm-no">
        <div className="ddm-nhan">
          <span>{nhan}</span>
          {cu != null && !loi && <s title={cu}>{cu || 'trống'}</s>}
          {loi ? (
            <span className="ddm-phai tre">{loi}</span>
          ) : khacMau ? (
            <button
              type="button"
              tabIndex={-1}
              className="ddm-tra"
              title={mau ? `Trả về câu của mẫu: ${mau}` : 'Xoá câu này (mẫu để trống)'}
              aria-label={`${ten}: trả về câu của mẫu`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onChange(mau)}
            >
              ↺
            </button>
          ) : null}
          {!loi && !mo && dong > 1 && <span className="ddm-phai">{dong} dòng</span>}
        </div>
        <textarea
          ref={o}
          aria-label={ten}
          rows={1}
          spellCheck={false}
          value={value}
          title={mo ? undefined : value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
        {mo && goiY.length > 0 && (
          <div className="ddm-goi" role="group" aria-label={`Câu đã dùng: ${ten}`}>
            {goiY.map((g) => (
              <button
                key={g.t}
                title={g.t}
                type="button"
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => lay(g.t)}
              >
                <span>{g.t}</span>
                <span>{g.nguon}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
