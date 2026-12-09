'use client'

import { Fragment, useEffect, useRef, useState } from 'react'
import type { SlnHang, SlnNhom } from '@/lib/so-lenh-ngay'
import type { SoCongDoanLenhPayload } from '@/modules/dept/production/so-cong-doan-lenh.service'
import { cx, fmt } from '../../dinh-dang'

/**
 * LƯỚI THÁNG của một lệnh — như tờ Excel có "cố định cột": cột trái (dòng · Cần ·
 * Đã làm · Còn · [Phôi đủ]) dính khi cuộn ngang, đầu cột ngày dính khi cuộn dọc,
 * chân tờ dính đáy. Bấm ô ngày → ngăn sửa (artboard C).
 */
export type OChon = { row_id: string; stage: string; ngay: string; ten: string }

const W = { c1: 230, so: 64, du: 76, ngay: 40, tong: 64 }
const THU = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
const thuOf = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay()

export function LuoiLenh({
  p,
  nhom,
  dem,
  soHang,
  coDu,
  chon,
  moO,
  mo,
}: {
  p: SoCongDoanLenhPayload
  nhom: SlnNhom[]
  dem: Record<string, number>
  soHang: number
  /** Bày cột "Phôi đủ cho" (tab công đoạn bậc cụm). */
  coDu: boolean
  chon: OChon | null
  moO: (o: OChon) => void
  mo: boolean
}) {
  const khung = useRef<HTMLDivElement>(null)
  const [gap, setGap] = useState<Set<string>>(() => new Set())
  const rong = W.c1 + W.so * 3 + (coDu ? W.du : 0) + p.ngay.length * W.ngay + W.tong

  // Mở ra cuộn sẵn tới hôm nay / ngày ghi cuối của tháng.
  useEffect(() => {
    const el = khung.current
    const th =
      el?.querySelector<HTMLElement>('th.hn') ?? el?.querySelector<HTMLElement>('th.cuoi')
    if (!el || !th) return
    el.scrollLeft = Math.max(0, th.offsetLeft - el.clientWidth + W.ngay * 4)
  }, [])

  const cuoi = p.ngay.filter((d) => dem[d] > 0).at(-1)
  const lopNgay = (iso: string) =>
    cx('d', thuOf(iso) === 0 && 'cn', iso === p.today && 'hn')

  return (
    <div className="sx-grid" ref={khung} style={mo ? { opacity: 0.55 } : undefined}>
      <table className={cx('sx-tb sx-scd sx-scl', coDu && 'du')} style={{ width: rong }}>
        <colgroup>
          <col style={{ width: W.c1 }} />
          <col style={{ width: W.so }} />
          <col style={{ width: W.so }} />
          <col style={{ width: W.so }} />
          {coDu && <col style={{ width: W.du }} />}
          {p.ngay.map((iso) => (
            <col key={iso} style={{ width: W.ngay }} />
          ))}
          <col style={{ width: W.tong }} />
        </colgroup>
        <thead>
          <tr>
            <th className="f c1">Sản phẩm · cụm · chi tiết</th>
            <th className="f c2 r" title="Cần — ô Hồ sơ lệnh">
              Cần
            </th>
            <th className="f c3 r" title="Đã làm lũy kế chính thức — ô Hồ sơ lệnh">
              Đã làm
            </th>
            <th className="f c4 r">Còn</th>
            {coDu && (
              <th
                className="f c5 r"
                title="Phôi của chi tiết trong cụm đủ cho bao nhiêu cụm (chi tiết ít nhất)"
              >
                Phôi đủ
              </th>
            )}
            {p.ngay.map((iso) => (
              <th
                key={iso}
                className={cx(
                  'dh',
                  thuOf(iso) === 0 && 'cn',
                  iso === p.today && 'hn',
                  iso === cuoi && 'cuoi',
                )}
                title={`${THU[thuOf(iso)]} ${iso.slice(8)}/${iso.slice(5, 7)}`}
              >
                {Number(iso.slice(8))}
                <span>{THU[thuOf(iso)]}</span>
              </th>
            ))}
            <th className="r">Σ tháng</th>
          </tr>
        </thead>
        <tbody>
          {nhom.map((n) => {
            const mo = !gap.has(n.line_id)
            return (
              <Fragment key={n.line_id}>
                <tr className="mh">
                  <td
                    className="f c1"
                    title={`${n.code} · ${n.name}${n.dots > 1 ? ` · gộp ${n.dots} đợt giao` : ''}`}
                  >
                    <button
                      type="button"
                      className="tg"
                      onClick={() =>
                        setGap((s) => {
                          const x = new Set(s)
                          if (x.has(n.line_id)) x.delete(n.line_id)
                          else x.add(n.line_id)
                          return x
                        })
                      }
                      aria-expanded={mo}
                      aria-label={`${mo ? 'Gập' : 'Mở'} ${n.code}`}
                    >
                      {mo ? '▾' : '▸'}
                    </button>
                    <span className="ma">{n.code}</span>
                    <span className="mut"> {n.name}</span>
                  </td>
                  <td className="f c2 r mut">{fmt(n.qty)}</td>
                  <td className="f c3 mut">{n.unit}</td>
                  <td className="f c4" />
                  {coDu && <td className="f c5" />}
                  <td colSpan={p.ngay.length + 1} />
                </tr>
                {mo &&
                  n.hang.map((h) => (
                    <Hang
                      key={h.key}
                      p={p}
                      h={h}
                      coDu={coDu}
                      lopNgay={lopNgay}
                      chon={chon}
                      moO={moO}
                    />
                  ))}
              </Fragment>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <td className="f c1">{fmt(soHang)} dòng</td>
            <td className="f c2" />
            <td className="f c3" />
            <td className="f c4" />
            {coDu && <td className="f c5" />}
            {p.ngay.map((iso) => (
              <td key={iso} className={cx(lopNgay(iso), 'mut')}>
                {dem[iso] || ''}
              </td>
            ))}
            <td
              className="r mut"
              title="Số dòng có ghi mỗi ngày — không cộng số lượng khác dòng"
            >
              dòng/ngày
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

function Hang({
  p,
  h,
  coDu,
  lopNgay,
  chon,
  moO,
}: {
  p: SoCongDoanLenhPayload
  h: SlnHang
  coDu: boolean
  lopNgay: (iso: string) => string
  chon: OChon | null
  moO: (o: OChon) => void
}) {
  if (h.cap === 'nhom')
    return (
      <tr className="nh">
        <td className="f c1" title={h.ten}>
          {h.ten}
          {h.phu && <span className="mut"> · {h.phu}</span>}
        </td>
        <td className="f c2 r num mut">{fmt(h.can)}</td>
        <td className="f c3" />
        <td className="f c4" />
        {coDu && <td className="f c5" />}
        <td colSpan={p.ngay.length + 1} />
      </tr>
    )
  const con = h.can - h.da
  return (
    <tr className={cx('r', h.thut === 1 && 'con', h.canh && 'canh')}>
      <td className="f c1" title={h.ten}>
        {h.ten}
        {h.phu && <span className="mut"> · {h.phu}</span>}
      </td>
      <td className="f c2 r num">{fmt(h.can)}</td>
      <td className="f c3 r num">{fmt(h.da)}</td>
      <td
        className={cx('f c4 r num', con === 0 ? 'ok' : con > 0 ? 'warn' : 'stop')}
        title={con < 0 ? `Đã làm vượt cần ${fmt(-con)}` : undefined}
      >
        {con === 0 ? 'đủ' : con > 0 ? fmt(con) : `+${fmt(-con)}`}
      </td>
      {coDu && (
        <td
          className={cx('f c5 r num', h.canh && 'warn')}
          title={
            h.du == null
              ? undefined
              : h.cap === 'cum'
                ? h.canh
                  ? `Đã làm ${fmt(h.da)} cụm nhưng phôi chỉ đủ ${fmt(h.du)} — phôi chưa ghi đủ hoặc ghi nhầm`
                  : `Phôi đủ cho ${fmt(h.du)} cụm`
                : h.canh
                  ? 'Chi tiết ít phôi nhất của cụm'
                  : `Đủ cho ${fmt(h.du)} cụm`
          }
        >
          {h.du == null ? '' : `${fmt(h.du)}${h.canh ? ' △' : ''}`}
        </td>
      )}
      {p.ngay.map((iso) => {
        const v = h.ngay[iso]
        const dang =
          chon && chon.row_id === h.row_id && chon.stage === h.stage && chon.ngay === iso
        return (
          <td key={iso} className={cx(lopNgay(iso), 'cl', dang && 'sel')}>
            <button
              type="button"
              onClick={() =>
                moO({ row_id: h.row_id, stage: h.stage, ngay: iso, ten: h.ten })
              }
              aria-label={`${h.ten} ngày ${iso.slice(8)}/${iso.slice(5, 7)}: ${v ? fmt(v) : 'chưa ghi'} — xem / sửa`}
            >
              {v ? fmt(v) : ''}
            </button>
          </td>
        )
      })}
      <td className="r num tong">{h.sum ? fmt(h.sum) : ''}</td>
    </tr>
  )
}
