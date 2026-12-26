'use client'

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { api, apiErrorText } from '@/lib/api'
import { xepTraMa, type TraMaKq } from '@/lib/bang-ke-mua-sua'
import { soVtl } from '@/lib/vat-tu-theo-lenh'
import { lop } from '../../vtl.shared'

/**
 * Ô TRA MÃ của ngăn sửa (bản vẽ 4, duyệt 23/12/2026): gõ mã hoặc tên, bảng xổ ra các
 * mã trong danh mục vật tư kèm tồn kho và số đã đặt cho lệnh — đủ để người rà chọn
 * đúng mã mà không phải mở Danh mục. ↑ ↓ chọn, Enter gắn, Esc đóng.
 *
 * Bảng xổ đặt `position: fixed` theo ô nhập: ngăn sửa nằm sát đáy màn và tự cuộn, bảng
 * `absolute` sẽ bị cắt. Thiếu chỗ phía dưới thì lật lên trên.
 *
 * Dùng lại ở dải Gắn mã của màn Vật tư (bản rà 8 bước 2) — ở đó ô nhập nằm giữa màn nên
 * bảng xổ căn mép TRÁI ô nhập (`can="trai"`); ngăn sửa nằm sát phải nên căn mép phải.
 */

const TRE = 250
const TOI_DA = 12
const RONG = 548

type KetQua = { q: string; kq: TraMaKq[]; loi: string | null }

export function OTraMa({
  goiY,
  dat,
  daGan,
  onChon,
  can = 'phai',
}: {
  /** Mã máy gợi ý cho dòng — xếp đầu bảng. */
  goiY: ReadonlySet<string>
  /** Đã đặt cho lệnh theo id mã — xếp sau mã gợi ý, bày ở cột "Đặt cho lệnh". */
  dat: Record<string, number>
  /** Mã dòng đang có — bày "đã gắn", không chọn lại được. */
  daGan: ReadonlySet<string>
  onChon: (m: TraMaKq) => void
  /** Bảng xổ căn theo mép nào của ô nhập. Mặc định mép phải (ngăn sửa sát phải màn). */
  can?: 'phai' | 'trai'
}) {
  const [q, setQ] = useState('')
  const [mo, setMo] = useState(false)
  const [kq, setKq] = useState<KetQua | null>(null)
  const [tro, setTro] = useState(0)
  const [vi, setVi] = useState<React.CSSProperties | null>(null)
  const o = useRef<HTMLInputElement>(null)
  const id = useId()
  const tu = q.trim()
  const du = tu.length >= 2
  const hien = mo && du

  // Tra sau khi ngừng gõ; lượt cũ về muộn thì bỏ.
  useEffect(() => {
    if (!du) return
    let bo = false
    const t = setTimeout(async () => {
      try {
        const r = await api<{ ma: TraMaKq[] }>(
          `/api/dept/supply/bang-ke-mua/tra-ma?q=${encodeURIComponent(tu)}`,
        )
        if (bo) return
        setKq({ q: tu, kq: r.ma, loi: null })
        setTro(0)
      } catch (e) {
        if (!bo)
          setKq({ q: tu, kq: [], loi: apiErrorText(e, 'Không tra được, thử lại.') })
      }
    }, TRE)
    return () => {
      bo = true
      clearTimeout(t)
    }
  }, [tu, du])

  // Chỗ của bảng xổ: dưới ô nhập, căn theo `can`; thiếu chỗ thì lật lên trên.
  useLayoutEffect(() => {
    if (!hien) return
    const dat = () => {
      const r = o.current?.getBoundingClientRect()
      if (!r) return
      const rong = Math.min(RONG, window.innerWidth - 16)
      const goc = can === 'trai' ? r.left : r.right - rong
      const left = Math.max(8, Math.min(goc, window.innerWidth - rong - 8))
      const duoi = window.innerHeight - r.bottom
      setVi(
        duoi < 240 && r.top > duoi
          ? {
              left,
              width: rong,
              bottom: window.innerHeight - r.top + 1,
              maxHeight: r.top - 8,
            }
          : { left, width: rong, top: r.bottom + 1, maxHeight: duoi - 8 },
      )
    }
    dat()
    window.addEventListener('resize', dat)
    window.addEventListener('scroll', dat, true)
    return () => {
      window.removeEventListener('resize', dat)
      window.removeEventListener('scroll', dat, true)
    }
  }, [hien, can])

  /** Đang chờ kết quả của chữ vừa gõ — bảng còn bày kết quả cũ, Enter tạm không gắn. */
  const dangTim = du && kq?.q !== tu
  const ds = kq ? xepTraMa(kq.kq, goiY, dat) : []
  const troId = hien && ds[tro] ? `${id}-${tro}` : undefined

  const chon = (m: TraMaKq) => {
    if (daGan.has(m.id)) return
    onChon(m)
    setQ('')
    setKq(null)
    setMo(false)
    o.current?.focus()
  }
  const phim = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      if (hien) {
        e.stopPropagation()
        setMo(false)
      }
      return
    }
    if (!hien) {
      if (e.key === 'ArrowDown' && du) setMo(true)
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setTro((i) => Math.min(i + 1, ds.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setTro((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (!dangTim && ds[tro]) chon(ds[tro])
    }
  }

  const chan = dangTim
    ? 'Đang tìm…'
    : kq?.loi
      ? ''
      : ds.length >= TOI_DA
        ? `${TOI_DA} mã đầu khớp “${tu}” · gõ thêm để thu hẹp`
        : `${ds.length} mã khớp “${tu}” · ↑ ↓ chọn · Enter gắn · Esc đóng`

  return (
    <div className="v-tw">
      <input
        ref={o}
        className={lop('o', hien && 'tro')}
        type="text"
        role="combobox"
        aria-expanded={hien}
        aria-controls={id}
        aria-autocomplete="list"
        aria-activedescendant={troId}
        aria-label="Tìm mã vật tư để gắn"
        placeholder="Tìm mã hoặc tên trong danh mục vật tư"
        autoComplete="off"
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setMo(true)
        }}
        onFocus={() => setMo(true)}
        onBlur={() => setMo(false)}
        onKeyDown={phim}
      />
      {hien && vi && (
        // Giữ con trỏ ở ô nhập khi bấm vào bảng — không thì ô mất focus, bảng đóng trước cú bấm.
        <div className="v-tra" style={vi} onMouseDown={(e) => e.preventDefault()}>
          <table role="presentation">
            <colgroup>
              <col style={{ width: 92 }} />
              <col />
              <col style={{ width: 48 }} />
              <col style={{ width: 86 }} />
              <col style={{ width: 92 }} />
            </colgroup>
            <thead aria-hidden>
              <tr>
                <th>Mã</th>
                <th>Tên trong danh mục</th>
                <th>ĐVT</th>
                <th className="n">Tồn kho</th>
                <th className="n">Đặt cho lệnh</th>
              </tr>
            </thead>
            <tbody id={id} role="listbox" aria-label="Mã vật tư khớp">
              {ds.map((m, i) => {
                const gan = daGan.has(m.id)
                const d = dat[m.id] ?? 0
                return (
                  <tr
                    key={m.id}
                    id={`${id}-${i}`}
                    role="option"
                    aria-selected={i === tro}
                    aria-disabled={gan || undefined}
                    className={lop(i === tro && 'tro', gan && 'gan')}
                    onMouseMove={() => setTro(i)}
                    onClick={() => chon(m)}
                  >
                    <td className="m">{(goiY.has(m.id) ? '≈ ' : '') + m.code}</td>
                    <td title={m.ten}>
                      {m.ten}
                      {gan ? (
                        <span className="nhap">đã gắn</span>
                      ) : (
                        goiY.has(m.id) && <span className="nhap">máy gợi ý</span>
                      )}
                    </td>
                    <td>{m.dvt}</td>
                    <td className={lop('n', 'm', m.ton === 0 && 'z')}>{soVtl(m.ton)}</td>
                    <td className={lop('n', 'm', d === 0 && 'z')}>
                      {d > 0 ? soVtl(d) : '—'}
                    </td>
                  </tr>
                )
              })}
              {ds.length === 0 && (
                <tr>
                  <td colSpan={5} className="trong">
                    {dangTim ? 'Đang tìm…' : (kq?.loi ?? `Không có mã nào khớp “${tu}”.`)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <div className="ch">
            <span className="gh">{ds.length > 0 ? chan : ''}</span>
            <a className="lk0" href="/mua-hang/vat-tu" target="_blank" rel="noreferrer">
              Chưa có mã? Thêm ở Danh mục vật tư ↗
            </a>
          </div>
        </div>
      )}
    </div>
  )
}
