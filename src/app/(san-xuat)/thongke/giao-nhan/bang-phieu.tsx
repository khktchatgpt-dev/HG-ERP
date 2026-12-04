'use client'

import Link from 'next/link'
import { soNgay } from '@/lib/pgt-list'
import { cx, dmy, fmt, theoDv, type Row } from './giao-nhan.shared'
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
              <td
                colSpan={cot}
                className="mut"
                style={{ height: 60, textAlign: 'center' }}
              >
                {tab === 'cho_nhan'
                  ? `Không có phiếu nào chờ ${d.team?.name ?? 'tổ nào'} nhận — tổ giao chưa lập phiếu, hoặc đổi tổ ở thanh lọc`
                  : tab === 'nhan_tre'
                    ? 'Không phiếu nào chờ nhận quá 1 ngày — tổ nhận đang theo kịp'
                    : tab === 'co_chenh'
                      ? 'Không phiếu nào nhận lệch số giao trong kỳ này'
                      : 'Không có phiếu trong kỳ / bộ lọc này — nới kỳ "Từ" hoặc chọn "mọi tổ"'}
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

function trangThai(d: GiaoNhanCtx, r: Row): { txt: string; tone?: string } {
  if (r.status === 'da_huy') return { txt: 'Đã huỷ', tone: 'mut' }
  if (r.reverses_doc_no) return { txt: `Đảo ${r.reverses_doc_no}`, tone: 'mut' }
  if (r.status === 'da_giao') {
    const n = soNgay(r.entry_date, d.p.today)
    return {
      txt: `Chờ ${d.teamName(r.to_team_id)} nhận${n > 1 ? ` · trễ ${n} ngày` : ''}`,
      tone: n > 1 ? 'stop' : 'warn',
    }
  }
  if (r.reversed_by_no) return { txt: `Đã đảo bởi ${r.reversed_by_no}`, tone: 'mut' }
  if (r.chenh_dong > 0) {
    const am = r.chenh.some(([, q]) => q < 0)
    const s = r.chenh.map(([u, q]) => `${fmt(Math.abs(q))} ${u}`).join(' · ')
    return { txt: `Nhận ${am ? 'thiếu' : 'dư'} ${s}`, tone: am ? 'stop' : 'warn' }
  }
  return { txt: 'Đã nhận' }
}

function Hang({ d, r }: { d: GiaoNhanCtx; r: Row }) {
  const st = trangThai(d, r)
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
