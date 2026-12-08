'use client'

import Link from 'next/link'
import type { KeyboardEvent } from 'react'
import type { TpDongField, TpLine } from '@/lib/trang-phieu'
import { cx, fmt, fmtIn } from '../../dinh-dang'
import { oDong, type PhieuCtx } from './usePhieu'

/**
 * LƯỚI DÒNG của trang phiếu (bản vẽ WufCimq4… Artboard C). Cột: Mã hàng · Chi tiết ·
 * Phải làm · Đã làm · Đạt · Lỗi · Sửa lại · Kg · Lý do lỗi / ghi chú · Xoá. Ô vàng sửa
 * được; ô đã đổi nền trắng viền xanh; "Đã làm", Kg và chân tổng đổi theo ô đang gõ.
 * Không có cột "Người làm": đo 08/12/2026 — 0 / 3.597 dòng sổ có giá trị.
 */
/** Phiếu chỉ xem thì KHÔNG có cột Xoá — một tiêu đề cột rỗng là lỗi a11y. */
const soCot = (sua: boolean) => (sua ? 10 : 9)
const kg2 = (n: number) =>
  n.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const COT: TpDongField[] = ['qty', 'defect', 'rework', 'text']

export function LuoiDong({ d }: { d: PhieuCtx }) {
  const { lines, tong } = d
  const sua = d.suaDuoc

  /** Enter / ↓ / ↑ trong một ô: sang ô cùng cột của dòng dưới / trên — gõ như Excel. */
  const diPhim = (e: KeyboardEvent<HTMLTableSectionElement>) => {
    if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const el = e.target as HTMLElement
    const cot = el.dataset.c as TpDongField | undefined
    const dong = el.dataset.r
    if (!cot || dong == null || !COT.includes(cot)) return
    e.preventDefault()
    const buoc = e.key === 'ArrowUp' ? -1 : 1
    for (let i = Number(dong) + buoc; i >= 0 && i < lines.length; i += buoc) {
      const o = document.getElementById(
        oDong(lines[i].id, cot),
      ) as HTMLInputElement | null
      if (o && !o.disabled) {
        o.focus()
        o.select()
        return
      }
    }
  }

  return (
    <div className="sx-grid">
      <table className={cx('sx-tb sx-tp', sua && 'sx-dh')} style={{ minWidth: 1000 }}>
        <colgroup>
          <col style={{ width: 104 }} />
          <col />
          <col style={{ width: 84 }} />
          <col style={{ width: 76 }} />
          <col style={{ width: 84 }} />
          <col style={{ width: 60 }} />
          <col style={{ width: 74 }} />
          <col style={{ width: 78 }} />
          <col style={{ width: 186 }} />
          {sua && <col style={{ width: 62 }} />}
        </colgroup>
        <thead>
          <tr>
            <th>Mã hàng</th>
            <th>Chi tiết</th>
            <th
              className="r"
              title={`Cả lệnh phải làm ở công đoạn này, đếm theo ${d.doc.count_label}`}
            >
              Phải làm
            </th>
            <th className="r" title="Đã làm luỹ kế ở công đoạn này, gồm cả phiếu này">
              Đã làm
            </th>
            <th className="r">Đạt</th>
            <th className="r" title="Phế bỏ">
              Lỗi
            </th>
            <th className="r" title="Hỏng nhưng sửa lại được">
              Sửa lại
            </th>
            <th className="r">Kg</th>
            <th>Lý do lỗi · ghi chú</th>
            {sua && <th className="c">Xoá</th>}
          </tr>
        </thead>
        <tbody onKeyDown={sua ? diPhim : undefined}>
          {lines.length === 0 ? (
            <tr className="rong">
              <td colSpan={soCot(sua)}>
                Phiếu không còn dòng nào — một phiếu rỗng không mang số gì vào sổ.{' '}
                {sua && (
                  <>
                    <Link href={d.ghiThemHref} className="lnk">
                      {d.ghiThemRieng ? 'Ghi phiếu khác cùng ngày ›' : 'Ghi thêm dòng ›'}
                    </Link>{' '}
                    hoặc bấm <b>Xoá phiếu</b> ở đầu trang.
                  </>
                )}
              </td>
            </tr>
          ) : (
            lines.map((l, i) => <Dong key={l.id} d={d} l={l} i={i} />)
          )}
        </tbody>
        {lines.length > 0 && (
          <tfoot>
            <tr>
              <td colSpan={4}>
                {fmt(tong.n)} dòng
                {d.tenSp && (
                  <span className="mut" style={{ fontWeight: 400 }}>
                    {' '}
                    · {d.tenSp}
                  </span>
                )}
                {d.xoa.size > 0 && (
                  <span className="mut" style={{ fontWeight: 400 }}>
                    {' '}
                    · không gồm {fmt(d.xoa.size)} dòng sẽ xoá
                  </span>
                )}
              </td>
              <td className="r num">{fmt(tong.qty)}</td>
              <td className="r num">{fmt(tong.defect)}</td>
              <td className="r num">{fmt(tong.rework)}</td>
              <td className="r num">{tong.kg == null ? '—' : kg2(tong.kg)}</td>
              <td colSpan={sua ? 2 : 1}>
                {d.nangSuat != null ? (
                  <>
                    <span className="num">{fmtIn(d.nangSuat)}</span>
                    <span className="mut" style={{ fontWeight: 400 }}>
                      {' '}
                      kg / giờ công
                    </span>
                  </>
                ) : null}
              </td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}

function Dong({ d, l, i }: { d: PhieuCtx; l: TpLine; i: number }) {
  const xem = d.dongXem(l)
  const dr = d.drafts[l.id] ?? {}
  const xoa = d.xoa.has(l.id)
  const hoi = d.xoaCho === l.id
  const chan = d.chan?.lineId === l.id ? d.chan.id : null
  const lyDo = xem.s.mode === 'ly_do'

  const o = (
    k: TpDongField,
    goc: string,
    opt: { num?: boolean; ph?: string; label: string; max?: number; list?: string },
  ) => {
    if (!d.suaDuoc)
      return (
        <td className={opt.num ? 'r num' : undefined} title={opt.num ? undefined : goc}>
          {goc || (opt.num ? '' : <span className="empty">—</span>)}
        </td>
      )
    const id = oDong(l.id, k)
    return (
      <td className={cx('ed', d.daDoi(id) && 'chg', chan === id && 'err')}>
        <input
          id={id}
          data-c={k}
          data-r={i}
          className={cx('sx-cell', opt.num && 'num')}
          value={dr[k] ?? goc}
          placeholder={opt.ph}
          inputMode={opt.num ? 'decimal' : undefined}
          maxLength={opt.max}
          list={opt.list}
          autoComplete="off"
          aria-label={`${opt.label} · ${l.name}`}
          aria-invalid={chan === id || undefined}
          onChange={(e) => d.setO(l.id, k, e.target.value)}
          disabled={xoa || d.khoa}
        />
      </td>
    )
  }

  return (
    <tr className={cx('d', (xoa || hoi) && 'xoa')}>
      <td className="num" title={l.product_name ?? undefined}>
        {l.product_code ?? <span className="empty">—</span>}
      </td>
      <td title={l.cluster && l.cluster !== l.name ? `${l.cluster} · ${l.name}` : l.name}>
        {/* Dòng CỤM mang cluster = chính tên nó — khỏi lặp. */}
        {l.cluster && l.cluster !== l.name && <span className="mut">{l.cluster} · </span>}
        {l.name}
        {l.dot != null && <span className="mut"> · đợt {fmt(l.dot)} SP</span>}
      </td>
      <td className={cx('r num', l.needed == null && 'empty')}>
        {l.needed == null ? '—' : fmt(l.needed)}
      </td>
      <td
        className={cx('r num', xem.done == null && 'empty', xem.vuot && 'vuot')}
        title={xem.vuot ? xem.vuot.text : undefined}
      >
        {xem.done == null ? '—' : fmt(xem.done)}
      </td>
      {o('qty', fmtIn(l.qty), { num: true, label: 'Đạt' })}
      {o('defect', l.defect ? fmtIn(l.defect) : '', { num: true, label: 'Lỗi' })}
      {o('rework', l.rework ? fmtIn(l.rework) : '', { num: true, label: 'Sửa lại' })}
      <td className={cx('r num', xem.kg == null && 'empty')}>
        {xem.kg == null ? '—' : kg2(xem.kg)}
      </td>
      {o('text', xem.s.chuGoc, {
        label: lyDo ? 'Lý do lỗi' : 'Ghi chú',
        ph: lyDo ? 'lý do lỗi?' : '',
        max: 500,
        list: lyDo ? 'tp-ly-do' : undefined,
      })}
      {d.suaDuoc && (
        <td className="xo">
          <button
            type="button"
            className={cx('sx-xo', (hoi || xoa) && 'hoi')}
            onClick={() => d.xinXoa(l.id)}
            onBlur={hoi ? d.boXoaCho : undefined}
            disabled={d.khoa}
            aria-label={
              xoa
                ? `Bỏ xoá dòng ${l.name}`
                : hoi
                  ? `Bấm lần nữa để xoá dòng ${l.name}`
                  : `Xoá dòng ${l.name}`
            }
            title={
              xoa
                ? 'Bỏ đánh dấu xoá'
                : hoi
                  ? 'Bấm lần nữa để xoá — Lưu thay đổi mới xoá thật'
                  : 'Xoá dòng này'
            }
          >
            {xoa ? 'Bỏ xoá' : hoi ? 'Xoá?' : 'Xoá'}
          </button>
        </td>
      )}
    </tr>
  )
}
