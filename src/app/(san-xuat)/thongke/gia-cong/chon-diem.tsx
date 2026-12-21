'use client'

import { useId, useMemo, useRef, useState } from 'react'
import { laCaNhan, tenDiemGon } from '@/lib/lam-ngoai'

export type DiemChon = {
  id: string
  /** Nhãn đang dùng (tên gọn NCC khai, không thì tên đầy đủ). */
  label: string
  /** Tên đầy đủ trong danh mục NCC — nhãn cá nhân / công ty đọc từ đây. */
  name?: string
}

type Nhom = { ten: string; ds: DiemChon[] }

const boDau = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()

/**
 * Ô CHỌN ĐIỂM GIA CÔNG có tìm (UX vòng 1 U3 — bản vẽ X4XzD4mFanXSSnZUo61DKR). Danh mục
 * điểm dài và tên công ty rất dài, ô `<select>` trần bày 413px và phải cuộn tìm: ô này
 * bày tên GỌN + nhãn cá nhân / công ty, gõ để lọc (không dấu cũng khớp), gom ba nhóm
 * "Điểm của lệnh này" / "Đang giữ hàng" (\`uuTien\`) → Công ty → Cá nhân. Bàn phím: ↑ ↓ Enter Esc.
 */
export function ChonDiem({
  value,
  onChange,
  diem,
  label,
  id,
  uuTien = [],
  tenUuTien = 'Điểm của lệnh này',
  boQua,
  warn,
  rong = '— chọn —',
}: {
  value: string
  onChange: (id: string) => void
  diem: DiemChon[]
  /** Tên ô cho trình đọc màn hình. */
  label: string
  id?: string
  /** id điểm đưa lên nhóm đầu "Điểm của lệnh này". */
  uuTien?: string[]
  /** Tên nhóm đầu (mặc định "Điểm của lệnh này"). */
  tenUuTien?: string
  /** id điểm không bày (điểm đến ≠ điểm đi). */
  boQua?: string
  warn?: boolean
  rong?: string
}) {
  const [mo, setMo] = useState(false)
  const [tim, setTim] = useState('')
  const [con, setCon] = useState(0)
  const uid = useId()
  const lb = `${uid}-lb`
  const goc = useRef<HTMLDivElement>(null)
  const chon = diem.find((d) => d.id === value)

  const nhom = useMemo<Nhom[]>(() => {
    const q = boDau(tim.trim())
    const ten = (d: DiemChon) => tenDiemGon(d.label)
    const khop = diem.filter(
      (d) => d.id !== boQua && (!q || boDau(`${d.label} ${d.name ?? ''}`).includes(q)),
    )
    const xep = (a: DiemChon, b: DiemChon) => ten(a).localeCompare(ten(b), 'vi')
    const ut = new Set(uuTien)
    const dau = khop.filter((d) => ut.has(d.id)).sort(xep)
    const con = khop.filter((d) => !ut.has(d.id))
    const caNhan = (d: DiemChon) => laCaNhan(d.name ?? d.label)
    return [
      { ten: tenUuTien, ds: dau },
      { ten: 'Công ty', ds: con.filter((d) => !caNhan(d)).sort(xep) },
      { ten: 'Cá nhân', ds: con.filter(caNhan).sort(xep) },
    ].filter((n) => n.ds.length)
  }, [diem, tim, uuTien, tenUuTien, boQua])
  const phang = nhom.flatMap((n) => n.ds)

  const dong = () => {
    setMo(false)
    setTim('')
  }
  const lay = (d: DiemChon) => {
    onChange(d.id)
    dong()
  }
  const phim = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!mo) return setMo(true)
      const n = phang.length
      if (n) setCon((c) => (c + (e.key === 'ArrowDown' ? 1 : n - 1)) % n)
    } else if (e.key === 'Enter' && mo) {
      e.preventDefault()
      if (phang[con]) lay(phang[con])
    } else if (e.key === 'Escape' && mo) {
      e.preventDefault()
      dong()
    }
  }

  let chiSo = -1
  return (
    <div
      ref={goc}
      className="gc-cd"
      onBlur={(e) => {
        if (!goc.current?.contains(e.relatedTarget as Node | null)) dong()
      }}
    >
      <input
        id={id}
        role="combobox"
        aria-label={label}
        aria-expanded={mo}
        aria-controls={lb}
        aria-autocomplete="list"
        aria-activedescendant={mo && phang[con] ? `${lb}-${phang[con].id}` : undefined}
        className={['gc-cd-in', warn && !value && 'warn'].filter(Boolean).join(' ')}
        value={mo ? tim : chon ? tenDiemGon(chon.label) : ''}
        placeholder={mo ? 'gõ để tìm…' : rong}
        title={chon ? (chon.name ?? chon.label) : undefined}
        onFocus={() => {
          setMo(true)
          setCon(0)
        }}
        onClick={() => setMo(true)}
        onChange={(e) => {
          setTim(e.target.value)
          setCon(0)
          setMo(true)
        }}
        onKeyDown={phim}
        autoComplete="off"
      />
      {chon && !mo && (
        <span className="gc-loai gc-cd-tag" aria-hidden>
          {laCaNhan(chon.name ?? chon.label) ? 'cá nhân' : 'công ty'}
        </span>
      )}
      {mo && (
        <div className="gc-cd-ds" id={lb} role="listbox" aria-label={label}>
          {phang.length === 0 && (
            <div className="gc-cd-rong">Không điểm nào khớp &ldquo;{tim}&rdquo;</div>
          )}
          {nhom.map((n) => (
            <div key={n.ten} role="group" aria-label={n.ten}>
              <div className="gc-cd-nh">{n.ten}</div>
              {n.ds.map((d) => {
                chiSo += 1
                const i = chiSo
                const full = d.name ?? d.label
                return (
                  <div
                    key={d.id}
                    id={`${lb}-${d.id}`}
                    role="option"
                    aria-selected={d.id === value}
                    className={['gc-cd-o', i === con && 'on', d.id === value && 'chon']
                      .filter(Boolean)
                      .join(' ')}
                    title={full}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setCon(i)}
                    onClick={() => lay(d)}
                  >
                    <b>{tenDiemGon(d.label)}</b>
                    {tenDiemGon(d.label) !== full && <span className="du">{full}</span>}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
