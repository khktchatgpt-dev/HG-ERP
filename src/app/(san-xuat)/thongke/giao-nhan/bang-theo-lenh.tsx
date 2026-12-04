'use client'

import Link from 'next/link'
import type { TheoLenhHang, TheoLenhPhieu, Vuong } from '@/lib/pgt-theo-lenh'
import { cx, dmy, fmt, theoDv } from './giao-nhan.shared'
import type { GiaoNhanCtx } from './useGiaoNhan'

/**
 * TAB "THEO LỆNH" — vẽ lại 04/12/2026 (bản vẽ
 * https://claude.ai/artifact/97Zyer67kqdS7MdXHLxVyR màn 1, duyệt Q1–Q5) thay ma
 * trận ô "nhìn vào chả biết gì về phiếu cả". Một hàng một lệnh đang chạy, nói
 * bằng CHỮ: vướng gì (MỘT câu nặng nhất — nhận lệch › chờ nhận trễ › tồn nằm
 * lâu), phiếu gần nhất, còn chưa giao. Số từ `dsTheoLenh` (lib, có test).
 */
export function BangTheoLenh({ d }: { d: GiaoNhanCtx }) {
  const rows = d.tlRows
  const vuong = d.chipN.vuong
  return (
    <div className="sx-grid">
      <table className="sx-tb sx-ds sx-tl">
        <colgroup>
          <col style={{ width: 140 }} />
          <col style={{ width: 100 }} />
          <col style={{ width: 86 }} />
          <col style={{ width: 54 }} />
          <col style={{ width: 86 }} />
          <col />
          <col style={{ width: 176 }} />
          <col style={{ width: 170 }} />
          <col style={{ width: 52 }} />
        </colgroup>
        <thead>
          <tr>
            <th>Lệnh</th>
            <th>Khách</th>
            <th className="r">Hạn xuất</th>
            <th className="r">Phiếu</th>
            <th className="r">Chờ nhận</th>
            <th>Vướng gì</th>
            <th>Phiếu gần nhất</th>
            <th>Còn chưa giao</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={9} className="mut" style={{ height: 60, textAlign: 'center' }}>
                {d.chipTL === 'vuong' ? (
                  <>
                    Không lệnh nào đang vướng — không phiếu nhận lệch, không phiếu chờ
                    nhận quá 1 ngày, không tồn nằm quá 2 ngày.{' '}
                    <button
                      type="button"
                      className="lnk"
                      onClick={() => d.setChipTL('tat_ca')}
                    >
                      Xem tất cả lệnh
                    </button>
                  </>
                ) : d.tim.trim() ? (
                  <>
                    Không lệnh nào khớp “{d.tim.trim()}” — ô tìm soi mã lệnh và tên khách
                  </>
                ) : (
                  'Chip đang chọn đếm 0 lệnh nên bảng trống đúng, không phải hỏng'
                )}
              </td>
            </tr>
          )}
          {rows.map((r) => (
            <Hang key={r.lsx.id} d={d} r={r} />
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={9}>
              <b>{vuong}</b> lệnh đang vướng / {d.tlAll.length} lệnh đang chạy
              <span className="mut" style={{ fontWeight: 400 }}>
                {' '}
                · mỗi lệnh nói một câu nặng nhất: nhận lệch › chờ nhận quá 1 ngày › tồn
                nằm quá 2 ngày · nhận lệch tính trong kỳ đang xem
              </span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

function Hang({ d, r }: { d: GiaoNhanCtx; r: TheoLenhHang }) {
  const qua = r.lsx.ship_date != null && r.lsx.ship_date < d.p.today
  // B2: mã lệnh, Xem › và cả hàng mở trang giao nhận của lệnh.
  const href = `/thongke/giao-nhan/lenh/${r.lsx.id}`
  return (
    <tr className="d" onClick={() => d.moLenh(r.lsx.id)}>
      <td className="ma">
        <Link className="lnk" href={href} onClick={(e) => e.stopPropagation()}>
          {r.lsx.code}
        </Link>
      </td>
      <td className="el" title={r.lsx.customer_name}>
        {r.lsx.customer_name}
      </td>
      <td className={cx('r num', qua && 'stop')}>
        {r.lsx.ship_date ? dmy(r.lsx.ship_date).slice(0, 5) : '—'}
      </td>
      <td className={cx('r num', r.phieu === 0 && 'mut')}>{fmt(r.phieu)}</td>
      <td className={cx('r num', r.cho_nhan === 0 && 'mut')}>{fmt(r.cho_nhan)}</td>
      <td
        className={cx(
          'vg',
          r.vuong?.kind === 'chenh' ? 'o-stop' : r.vuong ? 'o-warn' : null,
        )}
      >
        {r.vuong ? (
          <CauVuong d={d} v={r.vuong} />
        ) : r.phieu === 0 ? (
          <span className="mut">chưa giao phiếu nào</span>
        ) : (
          <span className="mut">chạy đều</span>
        )}
      </td>
      <td className="vg">{r.gan_nhat ? <GanNhat d={d} p={r.gan_nhat} /> : '—'}</td>
      <td className="vg">
        {r.ton.length === 0 ? (
          <span className="mut">—</span>
        ) : (
          <>
            {d.stageLabel(r.ton[0].stage)} <b>{theoDv(r.ton[0].ton)}</b>
            {r.ton.length > 1 && (
              <span
                className="mut"
                title={r.ton
                  .slice(1)
                  .map((t) => `${d.stageLabel(t.stage)} ${theoDv(t.ton)}`)
                  .join('\n')}
              >
                {' '}
                + {r.ton.length - 1} chặng
              </span>
            )}
          </>
        )}
      </td>
      <td className="r">
        <Link className="lnk" href={href} onClick={(e) => e.stopPropagation()}>
          Xem ›
        </Link>
      </td>
    </tr>
  )
}

const tuDen = (d: GiaoNhanCtx, p: TheoLenhPhieu) =>
  `${d.stageLabel(p.from_stage)} → ${d.stageLabel(p.to_stage)}`

/** Chênh có dấu: âm = thiếu, dương = dư. */
const lech = (xs: [string, number][]) =>
  xs.map(([u, q]) => `${q < 0 ? 'thiếu' : 'dư'} ${fmt(Math.abs(q))} ${u}`).join(' · ')

function CauVuong({ d, v }: { d: GiaoNhanCtx; v: Vuong }) {
  if (v.kind === 'ton')
    return (
      <>
        {d.stageLabel(v.stage)} xong <b>{theoDv(v.ton)}</b> chưa giao —{' '}
        {v.da_giao ? `giao lần cuối ${v.ngay} ngày trước` : `nằm ${v.ngay} ngày`}
      </>
    )
  const p = v.phieu
  const so = (
    <Link className="lnk ma" href={`/thongke/giao-nhan/${encodeURIComponent(p.doc_no)}`}>
      {p.doc_no}
    </Link>
  )
  if (v.kind === 'chenh')
    return (
      <>
        {so} {tuDen(d, p)} nhận lệch{' '}
        <b>{p.chenh.length ? lech(p.chenh) : `${p.chenh_dong} dòng`}</b>
      </>
    )
  return (
    <>
      {so} chờ {d.teamName(p.to_team_id)} nhận <b>{v.ngay} ngày</b>
    </>
  )
}

function GanNhat({ d, p }: { d: GiaoNhanCtx; p: TheoLenhPhieu }) {
  const tt =
    p.status === 'da_giao' ? 'chờ nhận' : p.chenh_dong > 0 ? 'nhận lệch' : 'đã nhận'
  return (
    <>
      <Link
        className="lnk ma"
        href={`/thongke/giao-nhan/${encodeURIComponent(p.doc_no)}`}
      >
        {p.doc_no}
      </Link>{' '}
      <span className="mut">
        · {dmy(p.entry_date).slice(0, 5)} · {tuDen(d, p)} · {tt}
      </span>
    </>
  )
}
