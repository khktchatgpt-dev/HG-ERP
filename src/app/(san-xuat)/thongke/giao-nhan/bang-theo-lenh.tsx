'use client'

import Link from 'next/link'
import type { TheoLenhO } from '@/lib/pgt-theo-lenh'
import { cx, dmy, fmt, theoDv } from './giao-nhan.shared'
import type { GiaoNhanCtx } from './useGiaoNhan'

/**
 * TAB "THEO LỆNH" (B3, bản vẽ https://claude.ai/artifact/KjjNMh9pwVjAxHbD72gsPP
 * màn 3, duyệt Q1–Q6 03/12/2026): quản lý nhìn chỗ kẹt. Một hàng một lệnh đang
 * chạy, một cột một công đoạn GIAO. Ô = tồn chưa giao · phiếu chờ nhận · phiếu
 * chênh — số từ `theoLenh` gom CHÍNH hàng hai tab kia. Bấm phần nào của ô thì
 * sang tab đó, lọc đúng lệnh + công đoạn. Lệnh kẹt (ô vàng / đỏ) xếp lên đầu.
 */
export function BangTheoLenh({ d }: { d: GiaoNhanCtx }) {
  const { cols, rows } = d.ma
  const ket = rows.filter((r) => r.ket > 0).length
  return (
    <div className="sx-grid">
      <table className="sx-tb sx-ds sx-tl" style={{ minWidth: 300 + cols.length * 130 }}>
        <colgroup>
          <col style={{ width: 170 }} />
          <col style={{ width: 84 }} />
          {cols.map((c) => (
            <col key={c} style={{ width: 130 }} />
          ))}
          <col />
        </colgroup>
        <thead>
          <tr>
            <th>Lệnh</th>
            <th className="r">Hạn xuất</th>
            {cols.map((c) => (
              <th key={c} title={`Hàng ${d.stageLabel(c)} làm xong → tổ kế tiếp`}>
                {d.stageLabel(c)} →
              </th>
            ))}
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td
                colSpan={cols.length + 3}
                className="mut"
                style={{ height: 60, textAlign: 'center' }}
              >
                Không lệnh đang chạy nào còn hàng chưa giao hay phiếu chờ nhận — ghi sổ
                xong thì lệnh hiện ở đây
              </td>
            </tr>
          )}
          {rows.map((r) => {
            const qua = r.lsx.ship_date != null && r.lsx.ship_date < d.p.today
            return (
              <tr key={r.lsx.id} className="d">
                <td className="ma" title={`${r.lsx.code} · ${r.lsx.customer_name}`}>
                  <Link className="lnk" href={`/thongke/lsx/${r.lsx.id}`}>
                    {r.lsx.code}
                  </Link>
                </td>
                <td className={cx('r num', qua && 'stop')}>
                  {r.lsx.ship_date ? dmy(r.lsx.ship_date).slice(0, 5) : '—'}
                </td>
                {cols.map((c) => (
                  <O key={c} d={d} lsxId={r.lsx.id} stage={c} o={r.o[c]} />
                ))}
                <td></td>
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={cols.length + 3}>
              {rows.length} lệnh · <b>{ket}</b> lệnh có ô vàng / đỏ
              <span className="mut" style={{ fontWeight: 400 }}>
                {' '}
                · vàng = tồn chưa giao quá 2 ngày hoặc phiếu chờ nhận quá 1 ngày · đỏ =
                phiếu nhận lệch (trong kỳ đang xem) · — = lệnh chưa tới / không qua công
                đoạn
              </span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

function O({
  d,
  lsxId,
  stage,
  o,
}: {
  d: GiaoNhanCtx
  lsxId: string
  stage: string
  o: TheoLenhO | undefined
}) {
  if (!o) return <td className="mut">—</td>
  if (o.xong)
    return (
      <td className="done" title="Đã giao hết, tổ nhận đủ">
        ✓
      </td>
    )
  const tone = o.chenh ? 'o-stop' : o.lau || o.tre ? 'o-warn' : undefined
  return (
    <td className={cx('o', tone)}>
      {o.ton && (
        <button
          type="button"
          className="lnk"
          onClick={() => d.moO(lsxId, stage, 'cho_giao')}
          title={o.lau ? 'Tồn nằm quá 2 ngày — bấm để lập phiếu' : 'Bấm để lập phiếu'}
        >
          tồn <b>{theoDv(o.ton)}</b>
        </button>
      )}
      {o.cho > 0 && (
        <button
          type="button"
          className="lnk"
          onClick={() => d.moO(lsxId, stage, o.tre ? 'nhan_tre' : 'cho_nhan')}
        >
          chờ nhận <b>{fmt(o.cho)}</b> phiếu{o.tre ? ` · ${fmt(o.tre)} trễ` : ''}
        </button>
      )}
      {o.chenh > 0 && (
        <button
          type="button"
          className="lnk"
          onClick={() => d.moO(lsxId, stage, 'co_chenh')}
        >
          chênh <b>{fmt(o.chenh)}</b> phiếu
        </button>
      )}
    </td>
  )
}
