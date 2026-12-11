'use client'

import { Fragment } from 'react'
import { amDong, soXem, tiLe } from '@/lib/ton-btp'
import { cx, fmt } from '../giao-nhan.shared'
import type { TonBtpCtx } from './useTonBtp'

/**
 * Tầng 3 · một mã SP: chi tiết / cụm gom theo công đoạn, mỗi nhóm có tổng con
 * (không có dòng tổng chung — cái ≠ cụm). Q4: tick dòng còn hàng rồi bấm
 * "Lập phiếu giao" một lần, thay nút "Giao ›" từng dòng.
 */
export function BangSp({ d }: { d: TonBtpCtx }) {
  const soCot = d.xem === 'ton' ? 'Tồn' : 'Chờ giao'
  const chonDuoc = (k: { cho_giao: number }) => k.cho_giao > 0.0005

  if (d.nhom.length === 0)
    return (
      <p className="mut" style={{ padding: 24, textAlign: 'center' }}>
        Mã SP này không còn hàng ở công đoạn nào —{' '}
        <a
          className="lnk"
          href={d.url({ lsx: d.lsxId })}
          onClick={(e) => {
            e.preventDefault()
            d.di(d.url({ lsx: d.lsxId }))
          }}
        >
          quay lại các mã SP của lệnh
        </a>
      </p>
    )

  return (
    <table className="sx-tb sx-ds tb3" style={{ minWidth: 960 }}>
      <colgroup>
        <col style={{ width: 34 }} />
        <col style={{ width: 170 }} />
        <col style={{ width: 230 }} />
        <col />
        <col style={{ width: 110 }} />
        <col style={{ width: 110 }} />
        <col style={{ width: 150 }} />
      </colgroup>
      <thead>
        <tr>
          <th></th>
          <th>Cụm</th>
          <th>Chi tiết / cụm</th>
          <th>Quy cách</th>
          <th className="r" title="Σ đạt chính thức ở công đoạn">
            Hoàn thành
          </th>
          <th className="r" title="Phiếu đã giao, tổ nhận chưa xác nhận">
            Đang giao đi
          </th>
          <th
            className="r"
            title={d.xem === 'ton' ? 'Chờ giao + đang giao đi' : 'Làm xong − đã giao đi'}
          >
            {soCot}
          </th>
        </tr>
      </thead>
      <tbody>
        {d.nhom.map((n) => {
          const dong = n.rows.filter(d.khopDong)
          const keys = dong.filter(chonDuoc).map((r) => r.key)
          const het = keys.length > 0 && keys.every((k) => d.chon.has(k))
          const mo = !d.gap.has(n.key) || d.tim.trim() !== ''
          // Q2: vạch Chờ giao so trong NHÓM (một công đoạn × một đơn vị).
          const dinh = Math.max(0, ...n.rows.map((r) => soXem(r, d.xem)))
          return (
            <Fragment key={n.key}>
              <tr className="grp">
                <td className="pg-tick">
                  <input
                    type="checkbox"
                    checked={het}
                    disabled={!keys.length}
                    onChange={() => d.latChon(keys)}
                    aria-label={`Chọn mọi dòng ${d.nhanCd(n.stage)}`}
                  />
                </td>
                <td colSpan={3}>
                  <button
                    type="button"
                    className="tb3-gap"
                    onClick={() => d.latGap(n.key)}
                    aria-expanded={mo}
                  >
                    {mo ? '▾' : '▸'} {d.nhanCd(n.stage)}
                  </button>
                  <span className="mut">
                    {' '}
                    · {n.rows.length} {n.unit === 'cái' ? 'chi tiết' : n.unit} · {n.unit}
                  </span>
                </td>
                <td className="r num">{fmt(n.done)}</td>
                <td className={cx('r num', n.dang_giao === 0 && 'mut')}>
                  {fmt(n.dang_giao)}
                </td>
                <td className="r num">{fmt(n.qty)}</td>
              </tr>
              {mo &&
                dong.map((r) => {
                  const am = amDong(r)
                  const duoc = chonDuoc(r)
                  return (
                    <tr
                      key={r.key}
                      className={cx('d', d.chon.has(r.key) && 'on', am && 'am')}
                      onClick={() => duoc && d.latChon([r.key])}
                    >
                      <td className="pg-tick">
                        <input
                          type="checkbox"
                          checked={d.chon.has(r.key)}
                          disabled={!duoc}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => d.latChon([r.key])}
                          aria-label={`Chọn ${r.name}`}
                        />
                      </td>
                      <td title={r.cum}>{r.cum}</td>
                      <td title={r.name}>
                        {r.kind === 'assembly' && r.name === r.cum ? (
                          <span className="mut">cả cụm</span>
                        ) : (
                          r.name
                        )}
                      </td>
                      <td className={cx('ma', !r.spec && 'mut')} title={r.spec ?? ''}>
                        {r.spec ?? '—'}
                      </td>
                      <td className="r num">{fmt(r.done)}</td>
                      <td className={cx('r num', r.dang_giao === 0 && 'mut')}>
                        {fmt(r.dang_giao)}
                      </td>
                      <td
                        className={cx('o', am && 'stop')}
                        title={
                          am
                            ? `Giao quá số làm xong ${fmt(-r.kha_dung)} ${r.unit} — soát phiếu đã giao của lệnh`
                            : undefined
                        }
                      >
                        <span>{am ? `−${fmt(-r.kha_dung)}` : fmt(soXem(r, d.xem))}</span>
                        <i aria-hidden>
                          <b style={{ width: `${tiLe(soXem(r, d.xem), dinh)}%` }} />
                        </i>
                      </td>
                    </tr>
                  )
                })}
            </Fragment>
          )
        })}
      </tbody>
    </table>
  )
}
