'use client'

import Link from 'next/link'
import { cx, dmy, fmt, theoDv, trangThaiPhieu, type Row } from './giao-nhan.shared'
import type { GiaoNhanCtx } from './useGiaoNhan'

/**
 * Lưới danh sách phiếu (B3): MỘT phiếu MỘT hàng, dính đầu / chân. Bấm hàng mở
 * trang phiếu. Cột Giao / Nhận là tổng THEO ĐƠN VỊ; chân bảng cũng vậy — chi
 * tiết và cụm không cộng dọc.
 */
export function BangPhieu({ d }: { d: GiaoNhanCtx }) {
  const { rows, tab } = d
  const ck = d.coChon && d.chonDuoc.length > 0
  const cot = ck ? 12 : 11
  const giao = new Map<string, number>()
  const nhan = new Map<string, number>()
  let dong = 0
  for (const r of rows) {
    dong += r.n
    for (const [u, q] of r.giao) giao.set(u, (giao.get(u) ?? 0) + q)
    for (const [u, q] of r.nhan ?? []) nhan.set(u, (nhan.get(u) ?? 0) + q)
  }

  return (
    <div className="sx-grid">
      <table className="sx-tb sx-ds" style={{ minWidth: 1000 }}>
        <colgroup>
          {ck && <col style={{ width: 30 }} />}
          <col style={{ width: 112 }} />
          <col style={{ width: 58 }} />
          <col style={{ width: 120 }} />
          <col style={{ width: 150 }} />
          <col />
          <col style={{ width: 52 }} />
          <col style={{ width: 88 }} />
          <col style={{ width: 88 }} />
          <col style={{ width: 132 }} />
          <col style={{ width: 86 }} />
          <col style={{ width: 52 }} />
        </colgroup>
        <thead>
          <tr>
            {ck && (
              <th>
                <input
                  type="checkbox"
                  aria-label="Chọn mọi phiếu nhận được"
                  checked={d.daChon.length === d.chonDuoc.length}
                  onChange={(e) => d.chonHet(e.target.checked)}
                />
              </th>
            )}
            <th>Số phiếu</th>
            <th>Ngày</th>
            <th>Lệnh</th>
            <th>Từ → đến</th>
            <th>Nội dung</th>
            <th className="r">Dòng</th>
            <th className="r">Giao</th>
            <th className="r">Nhận</th>
            <th>Trạng thái</th>
            <th>Người lập</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={cot} className="mut o-rong">
                {tab === 'cho_nhan' || tab === 'da_giao' ? (
                  <>
                    <b>
                      Không có phiếu nào chờ{' '}
                      {tab === 'cho_nhan' ? (d.team?.name ?? 'tổ') : 'tổ khác'} nhận.
                    </b>{' '}
                    Phiếu lập với “Nhận luôn” (mặc định) đi thẳng sang Đã nhận. Muốn giao
                    hàng: sang tab{' '}
                    <button
                      type="button"
                      className="lnk"
                      onClick={() => d.setTab('cho_giao')}
                    >
                      Chờ giao ({fmt(d.counts.cho_giao)})
                    </button>{' '}
                    và bấm một hàng.
                  </>
                ) : tab === 'nhan_tre' ? (
                  <>
                    <b>Không phiếu nào chờ nhận quá 1 ngày</b> — tổ nhận đang theo kịp.
                  </>
                ) : tab === 'co_chenh' ? (
                  <>
                    <b>Không phiếu nào nhận lệch số giao trong kỳ này.</b> Nới kỳ “Từ” để
                    xem xa hơn.
                  </>
                ) : (
                  <>
                    <b>Không có phiếu trong kỳ / bộ lọc này.</b> Nới kỳ “Từ” hoặc chọn
                    “mọi tổ”.
                  </>
                )}
              </td>
            </tr>
          )}
          {rows.map((r) => (
            <Hang key={r.id} d={d} r={r} />
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={ck ? 6 : 5}>
              {rows.length} phiếu
              <span className="mut" style={{ fontWeight: 400 }}>
                {' '}
                · tổng không cộng dọc khác đơn vị (chi tiết / cụm)
              </span>
            </td>
            <td className="r num">{fmt(dong)}</td>
            <td className="r num">{theoDv([...giao])}</td>
            <td className="r num">{theoDv([...nhan])}</td>
            <td colSpan={3}></td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

function Hang({ d, r }: { d: GiaoNhanCtx; r: Row }) {
  const st = trangThaiPhieu(r, d.p.today, d.teamName)
  const nhanDuoc = d.nhanDuoc(r)
  const ck = d.coChon && d.chonDuoc.length > 0
  const href = `/thongke/giao-nhan/${encodeURIComponent(r.doc_no)}`
  return (
    <tr className="d" onClick={() => d.moPhieu(r)} style={{ cursor: 'pointer' }}>
      {ck && (
        <td onClick={(e) => e.stopPropagation()}>
          {nhanDuoc && (
            <input
              type="checkbox"
              aria-label={`Chọn ${r.doc_no}`}
              checked={d.chon.has(r.id)}
              onChange={() => d.boChon(r.id)}
            />
          )}
        </td>
      )}
      <td className="ma">
        <Link className="lnk" href={href} onClick={(e) => e.stopPropagation()}>
          {r.doc_no}
        </Link>
      </td>
      <td className="num">{dmy(r.entry_date).slice(0, 5)}</td>
      <td title={r.customer_name}>
        <span className={cx('ma', r.lsx_closed && 'mut')}>{r.lsx_code}</span>
        {r.lsx_closed && <span className="pill m">xong</span>}
      </td>
      <td title={`${d.stageLabel(r.from_stage)} → ${d.stageLabel(r.to_stage)}`}>
        {d.teamName(r.from_team_id)} → {d.teamName(r.to_team_id)}
      </td>
      <td title={r.noi_dung}>{r.noi_dung}</td>
      <td className="r num">{r.n}</td>
      <td className="r num">{theoDv(r.giao)}</td>
      <td className="r num">
        {r.nhan ? theoDv(r.nhan) : <span className="empty">—</span>}
      </td>
      <td className={st.tone} title={st.txt}>
        {st.txt}
      </td>
      <td>{r.created_by_name ?? ''}</td>
      <td>
        <Link className="lnk" href={href} onClick={(e) => e.stopPropagation()}>
          {nhanDuoc ? 'Nhận ›' : 'Xem ›'}
        </Link>
      </td>
    </tr>
  )
}
