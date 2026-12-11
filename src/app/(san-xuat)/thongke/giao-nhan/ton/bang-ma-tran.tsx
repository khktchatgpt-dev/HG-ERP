'use client'

import type { MouseEvent, ReactNode } from 'react'
import { chanCot, tiLe, type CotTon, type HangTon } from '@/lib/ton-btp'
import { cx, fmt } from '../giao-nhan.shared'
import type { TonBtpCtx } from './useTonBtp'

/** Một cột đứng trước các cột công đoạn (Lệnh · Khách · Hạn xuất… / Mã SP · Tên · SL đơn). */
export type CotDau = {
  key: string
  th: ReactNode
  /** Bề rộng cố định (px); bỏ trống = cột co giãn (tên SP). */
  w?: number
  /** Số — căn phải, mono. */
  r?: boolean
  td: (h: HangTon) => ReactNode
  cls?: (h: HangTon) => string | false | undefined
  title?: (h: HangTon) => string | undefined
  /** Ô chân của cột (cột đầu: "n lệnh"). */
  chan?: ReactNode
}

/**
 * Ma trận tầng 1 (lệnh × công đoạn) và tầng 2 (mã SP × công đoạn), bản vẽ v2
 * 69sM3sD119keYVSkNBLa7e (duyệt Q1–Q5 10/12/2026). Mỗi cột công đoạn một đơn vị
 * (ghi dưới tên), chân cột cộng dọc — KHÔNG cộng ngang. Ô số có vạch dữ liệu mảnh
 * (Q2: tỉ lệ so với ô lớn nhất CÙNG cột — `dinh`). Bấm ô → tầng dưới tô cột đó;
 * bấm chỗ khác trên hàng → tầng dưới không tô. Không cột chữ "Mở ›": cả hàng bấm
 * được, cuối hàng một "›" mờ.
 */
export function BangMaTran({
  d,
  hangs,
  cols,
  dau,
  dinh,
  hrefHang,
  hrefO,
  rong,
  gap,
}: {
  d: TonBtpCtx
  hangs: HangTon[]
  cols: CotTon[]
  dau: CotDau[]
  /** Ô lớn nhất từng cột (`dinhCot`) — mẫu số của vạch. */
  dinh: Record<string, number>
  hrefHang: (h: HangTon) => string
  hrefO: (h: HangTon, c: CotTon) => string
  /** Câu khi không còn hàng nào (lý do + việc tiếp). */
  rong: ReactNode
  /** Hàng gập cuối bảng (tầng 1: lệnh hết hàng). */
  gap?: ReactNode
}) {
  const di = (href: string) => (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    d.di(href)
  }
  const chan = chanCot(hangs)
  const nCot = dau.length + cols.length + 1
  const coDinh = dau.reduce((a, c) => a + (c.w ?? 220), 0)

  return (
    <table
      className="sx-tb sx-ds tb3"
      style={{ minWidth: coDinh + 104 * cols.length + 28 }}
    >
      <colgroup>
        {dau.map((c) => (
          <col key={c.key} style={c.w ? { width: c.w } : undefined} />
        ))}
        {cols.map((c) => (
          <col key={c.key} />
        ))}
        <col style={{ width: 28 }} />
      </colgroup>
      <thead>
        <tr>
          {dau.map((c) => (
            <th key={c.key} className={c.r ? 'r' : undefined}>
              {c.th}
            </th>
          ))}
          {cols.map((c) => (
            <th key={c.key} className={cx('r', c.stage === d.cd && 'col')}>
              {d.nhanCd(c.stage)}
              <small>{c.unit}</small>
            </th>
          ))}
          <th aria-hidden></th>
        </tr>
      </thead>
      <tbody>
        {hangs.length === 0 && (
          <tr>
            <td
              colSpan={nCot}
              className="mut"
              style={{ height: 60, textAlign: 'center' }}
            >
              {rong}
            </td>
          </tr>
        )}
        {hangs.map((h) => (
          <tr
            key={h.key}
            className="d"
            tabIndex={0}
            onClick={() => d.di(hrefHang(h))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') d.di(hrefHang(h))
            }}
          >
            {dau.map((c) => (
              <td
                key={c.key}
                className={cx(c.r && 'r num', c.cls?.(h))}
                title={c.title?.(h)}
              >
                {c.td(h)}
              </td>
            ))}
            {cols.map((c) => {
              const o = h.o[c.key]
              const col = c.stage === d.cd && 'col'
              if (!o)
                return (
                  <td key={c.key} className={cx('z', col)}>
                    —
                  </td>
                )
              const pct = tiLe(o.qty, dinh[c.key])
              return (
                <td
                  key={c.key}
                  className={cx('o', o.am && 'stop', col)}
                  title={o.am ? 'Có dòng giao quá số làm xong — mở để xem' : undefined}
                >
                  <a href={hrefO(h, c)} onClick={di(hrefO(h, c))}>
                    <span>{fmt(o.qty)}</span>
                    <i aria-hidden>
                      <b style={{ width: `${pct}%` }} />
                    </i>
                  </a>
                </td>
              )
            })}
            <td className="chev" aria-hidden>
              ›
            </td>
          </tr>
        ))}
        {gap}
      </tbody>
      {hangs.length > 0 && (
        <tfoot>
          <tr>
            {dau.map((c) => (
              <td key={c.key} className={c.r ? 'r num' : undefined}>
                {c.chan}
              </td>
            ))}
            {cols.map((c) => (
              <td key={c.key} className="r num">
                {chan[c.key] === undefined ? '—' : fmt(chan[c.key])}
              </td>
            ))}
            <td></td>
          </tr>
        </tfoot>
      )}
    </table>
  )
}
