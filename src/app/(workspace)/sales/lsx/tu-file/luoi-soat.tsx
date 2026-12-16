'use client'

import Link from 'next/link'
import { Fragment } from 'react'
import { SPEC_KEYS, type LineMatch, type SheetLine } from '@/lib/lsx-tu-file'
import { gomMuc, HangGoc, type Cot } from './hang-sp-goc'
import { fmtDmy, HOW_LABEL, inTab, quyCach, rowDomId, sumByUnit } from './tu-file.shared'
import type { TuFileCtx } from './useTuFile'

/**
 * LƯỚI SOÁT (khuôn F — lưới là nhân vật chính). Dựng lại 16/12/2026 theo bảng "Vẽ lại"
 * của bản vẽ JB3XxQpmdvofkGMSoeGMmq: `table-layout: fixed` vừa 1.000px không cuộn ngang;
 * năm quy cách gộp MỘT cột "Quy cách" (Q1); bỏ cột Ảnh — ảnh nằm trong ô Hồ sơ SP (tờ SP
 * nguyên chiếc, B1) hoặc trên hàng SP gốc (tờ chi tiết của bộ, B3). Gom dưới hàng PO →
 * đơn bán; đầu cột + chân tổng dính trong khung cuộn.
 */
export function LuoiSoat({ d }: { d: TuFileCtx }) {
  const p = d.p!
  const has = (f: string) => p.sheet.columns.some((c) => c.field === f)
  const hasSpec = SPEC_KEYS.some((k) => d.lines.some((l) => l.specs[k]))
  const hasCode = has('code')
  const hasDims = has('dims')
  const showHoSo = d.matches.some((m) => !m.parent)
  const visible = d.lines.filter((l) =>
    inTab(d.matchOf.get(l.row)!, d.tab, d.warnRows.has(l.row)),
  )
  /** Thứ tự cột: Hàng · Mã · Tên · Hồ sơ · KT · ĐVT · SL · Quy cách · Xuất. */
  const cols = [
    { k: 'hang', w: 56, h: 'Hàng' },
    hasCode && { k: 'ma', w: 116, h: 'Mã trên tờ' },
    { k: 'ten', h: 'Tên trên tờ' },
    showHoSo && { k: 'hoso', w: 280, h: 'Hồ sơ SP' },
    hasDims && { k: 'kt', w: 140, h: 'Kích thước' },
    { k: 'dvt', w: 52, h: 'ĐVT' },
    { k: 'sl', w: 62, h: 'SL', r: true },
    hasSpec && { k: 'qc', w: 180, h: 'Quy cách' },
    { k: 'xuat', w: 112, h: 'Xuất' },
  ].filter(Boolean) as Cot[]
  const n = cols.length
  const lead = Math.min(3, n)
  const ok = d.count('ok')
  const block = d.count('block')
  const review = d.count('review')

  return (
    <div className="lf-grid">
      <table className="lf-tb">
        <colgroup>
          {cols.map((c) => (
            <col key={c.k} style={c.w ? { width: c.w } : undefined} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c.k} scope="col" className={c.r ? 'r' : undefined}>
                {c.h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {p.sheet.groups.map((g, gi) => {
            const ls = visible.filter((l) => l.group === gi)
            if (!ls.length) return null
            const muc = gomMuc(ls, d.matchOf)
            const nGoc = muc.filter((x) => x.kind === 'goc').length
            return (
              <Fragment key={gi}>
                {(p.sheet.groups.length > 1 || g.po || g.title) && (
                  <tr className="po">
                    <td
                      colSpan={n}
                      title={[g.title, g.buyer].filter(Boolean).join(' · ')}
                    >
                      {g.po ? `PO ${g.po}` : 'Không ghi PO'}
                      {g.title && ` · ${g.title}`}
                      <span className="g">
                        {g.buyer && ` · ${g.buyer}`} → đơn bán{' '}
                        <span className="m">{d.orderCodes[gi]}</span>
                        {nGoc > 0 && ` · ${nGoc} SP gốc`} · {ls.length} dòng
                      </span>
                    </td>
                  </tr>
                )}
                {muc.map((x) => {
                  if (x.kind === 'line')
                    return <Dong key={x.l.row} d={d} l={x.l} cols={cols} />
                  return (
                    <Fragment key={`g${x.parent}`}>
                      <HangGoc d={d} gi={gi} parent={x.parent} ls={x.ls} cols={cols} />
                      {d.isOpen(gi, x.parent) &&
                        x.ls.map((l) => <Dong key={l.row} d={d} l={l} cols={cols} />)}
                    </Fragment>
                  )
                })}
              </Fragment>
            )
          })}
          {!visible.length && (
            <tr className="rong">
              <td colSpan={n}>
                Không có dòng nào ở tab này —{' '}
                <button type="button" className="lk" onClick={() => d.setTab('all')}>
                  xem tất cả {d.lines.length} dòng
                </button>
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={lead}>
              {d.lines.length} dòng
              {d.parentCount > 0 && ` · ${d.parentCount} SP gốc`} ·{' '}
              {p.sheet.groups.length} đơn bán
              <span style={{ fontWeight: 400 }}>
                {' · '}
                <span className="ok">{ok} khớp</span>
                {block > 0 && <span className="stop"> · {block} chưa khớp</span>}
                {review > 0 && <span className="warn"> · {review} cần xem</span>}
              </span>
            </td>
            <td colSpan={n - lead} className="m">
              {sumByUnit(d.lines)}{' '}
              <span
                className="g"
                style={{
                  fontFamily: 'Inter, sans-serif',
                  fontWeight: 400,
                  fontSize: 11.5,
                }}
              >
                khác ĐVT không cộng
              </span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

function Dong({ d, l, cols }: { d: TuFileCtx; l: SheetLine; cols: Cot[] }) {
  const m = d.matchOf.get(l.row)!
  const warn = d.warnRows.has(l.row)
  const cls = [
    m.parent && 'ct',
    m.status === 'none' || m.status === 'many'
      ? 'er'
      : m.status === 'review' || warn
        ? 'wn'
        : '',
  ]
    .filter(Boolean)
    .join(' ')
  const name = l.name_vi || l.name_foreign
  const qc = quyCach(l.specs)
  const cell = (k: string) => {
    switch (k) {
      case 'hang':
        return (
          <td key={k} className="m g">
            {l.row}
          </td>
        )
      case 'ma':
        return (
          <td key={k} className="m" title={l.code}>
            {l.code || '—'}
          </td>
        )
      case 'ten':
        return (
          <td
            key={k}
            className={m.parent ? 'ten' : undefined}
            title={[l.name_vi, l.name_foreign].filter(Boolean).join('\n')}
          >
            {name}
          </td>
        )
      case 'hoso':
        return (
          <td key={k}>
            {m.parent ? (
              <span className="g">chi tiết · gốc {m.parent}</span>
            ) : (
              <HoSo d={d} l={l} m={m} />
            )}
          </td>
        )
      case 'kt':
        return (
          <td key={k} className="m" title={l.dims}>
            {l.dims}
          </td>
        )
      case 'dvt':
        return (
          <td key={k} title={l.unit ? undefined : 'Tờ không ghi ĐVT — lấy ĐVT của hồ sơ'}>
            {l.unit || <span className="g">hồ sơ</span>}
          </td>
        )
      case 'sl':
        return (
          <td key={k} className="m r">
            {l.qty.toLocaleString('vi-VN')}
          </td>
        )
      case 'qc':
        return (
          <td key={k} title={qc.full || undefined}>
            {qc.short || <span className="g">—</span>}
          </td>
        )
      default:
        return (
          <td
            key={k}
            className={warn ? 'm warn' : 'm'}
            title={
              warn
                ? `Trước ngày nhận ${fmtDmy(d.received || null)} — tờ gõ nhầm năm?`
                : l.ship_text || undefined
            }
          >
            {l.ship_date ? (
              `${fmtDmy(l.ship_date)}${warn ? ' ⚠' : ''}`
            ) : l.ship_text ? (
              <span className="warn">{l.ship_text}</span>
            ) : (
              '—'
            )}
          </td>
        )
    }
  }
  return (
    <tr id={rowDomId(l.row)} className={cls || undefined}>
      {cols.map((c) => cell(c.k))}
    </tr>
  )
}

/** Ô Hồ sơ SP (tờ SP nguyên chiếc): ảnh + mã HG + cách khớp; chưa khớp thì ô chọn. */
function HoSo({ d, l, m }: { d: TuFileCtx; l: SheetLine; m: LineMatch }) {
  const p = d.p!
  const pr = m.product_id ? d.productOf.get(m.product_id) : null
  const sheetImg = p.image_rows.includes(l.row)
  const open = m.status === 'none' || m.status === 'many' || d.editRow === l.row
  if (open) {
    const cand = new Set(m.candidates)
    const own = p.products.filter((x) => x.own && !cand.has(x.id))
    const first = p.products.filter((x) => cand.has(x.id))
    const matched = m.status === 'ok' || m.status === 'review'
    return (
      <select
        aria-label={`Chọn hồ sơ SP cho hàng ${l.row}`}
        className={matched ? undefined : 'bad'}
        value={matched ? (m.product_id ?? '') : ''}
        onChange={(e) => e.target.value && d.choose(l.row, e.target.value)}
      >
        <option value="">
          {m.status === 'many'
            ? `${m.candidates.length} hồ sơ khớp — chọn…`
            : 'Chưa khớp — chọn hồ sơ…'}
        </option>
        {first.length > 0 && (
          <optgroup label="Khớp mã / tên">
            {first.map((x) => (
              <option key={x.id} value={x.id}>
                {x.code} · {x.name}
              </option>
            ))}
          </optgroup>
        )}
        <optgroup label={`Hồ sơ của ${p.customer?.code ?? 'khách'}`}>
          {own.map((x) => (
            <option key={x.id} value={x.id}>
              {x.code} · {x.name}
            </option>
          ))}
        </optgroup>
      </select>
    )
  }
  return (
    <span className="sp-cell">
      {pr?.image_src ? (
        // eslint-disable-next-line @next/next/no-img-element -- ảnh ký URL nội bộ, cỡ ô lưới
        <img src={pr.image_src} alt="" className="anh-s" />
      ) : sheetImg ? (
        <span
          className="g"
          style={{ fontSize: 10.5 }}
          title="Hồ sơ chưa có ảnh — lúc Tạo sẽ gắn ảnh nhúng trong tờ"
        >
          ảnh tờ
        </span>
      ) : null}
      <span className={m.status === 'review' ? 'warn' : 'ok'}>
        {m.status === 'review' ? '≈' : '✓'}
      </span>
      <Link href={`/thu-vien/${pr!.id}`} target="_blank" className="lnk">
        {pr!.code}
      </Link>
      <span
        className={m.status === 'review' ? 'warn nm' : 'g nm'}
        style={{ fontWeight: 400, fontSize: 12 }}
        title={pr!.name}
      >
        {m.status === 'review' ? `tên khác: ${pr!.name}` : m.how ? HOW_LABEL[m.how] : ''}
      </span>
      <button
        type="button"
        className="lk"
        style={{ marginLeft: 'auto', fontSize: 12 }}
        onClick={() => d.setEditRow(l.row)}
      >
        Đổi
      </button>
    </span>
  )
}
