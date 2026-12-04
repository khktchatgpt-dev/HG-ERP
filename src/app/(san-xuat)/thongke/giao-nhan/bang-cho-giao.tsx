'use client'

import Link from 'next/link'
import { cx, dmy, fmt, theoDv, type ChoGiao } from './giao-nhan.shared'
import type { GiaoNhanCtx } from './useGiaoNhan'

/**
 * TAB "CHỜ GIAO" (bản vẽ https://claude.ai/artifact/KjjNMh9pwVjAxHbD72gsPP màn 1,
 * duyệt Q1–Q6 03/12/2026): việc của Thống kê — mỗi hàng một lệnh × một công
 * đoạn còn hàng làm xong chưa giao. Mục + tồn là CÙNG nguồn lưới Lập phiếu
 * (`tinhNguon`), gộp theo mục như lưới; "Lập phiếu ›" mở sẵn lệnh + tổ.
 * Xếp: hạn xuất sớm trước, rồi ghi sổ cũ trước (server, `xepChoGiao`).
 */
export function BangChoGiao({ d }: { d: GiaoNhanCtx }) {
  const rows = d.choGiao
  const ton = new Map<string, number>()
  let muc = 0
  for (const r of rows) {
    muc += r.muc
    for (const [u, q] of r.ton) ton.set(u, (ton.get(u) ?? 0) + q)
  }
  return (
    <div className="sx-grid">
      <table className="sx-tb sx-ds" style={{ minWidth: 1000 }}>
        <colgroup>
          <col style={{ width: 150 }} />
          <col />
          <col style={{ width: 80 }} />
          <col style={{ width: 150 }} />
          <col style={{ width: 170 }} />
          <col style={{ width: 84 }} />
          <col style={{ width: 150 }} />
          <col style={{ width: 104 }} />
          <col style={{ width: 120 }} />
          <col style={{ width: 92 }} />
        </colgroup>
        <thead>
          <tr>
            <th>Lệnh</th>
            <th>Khách</th>
            <th className="r">Hạn xuất</th>
            <th>Từ</th>
            <th>Đến (kế tiếp)</th>
            <th className="r" title="Chi tiết / cụm còn tồn, gộp mọi đợt">
              Mục tồn
            </th>
            <th className="r">Tồn</th>
            <th className="r" title="Ngày ghi sổ chính thức gần nhất ở công đoạn này">
              Ghi sổ cuối
            </th>
            <th className="r" title="Phiếu giao gần nhất đi từ công đoạn này">
              Giao cuối
            </th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td
                colSpan={10}
                className="mut"
                style={{ height: 60, textAlign: 'center' }}
              >
                {d.team
                  ? `${d.team.name} không còn hàng làm xong chưa giao — ghi sổ xong thì dòng hiện ở đây, hoặc chọn "mọi tổ"`
                  : 'Không lệnh nào còn hàng làm xong chưa giao — ghi sổ xong thì dòng hiện ở đây'}
              </td>
            </tr>
          )}
          {rows.map((r) => (
            <Hang key={`${r.lsx_id}|${r.stage}`} d={d} r={r} />
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={5}>
              {rows.length} lệnh × công đoạn
              <span className="mut" style={{ fontWeight: 400 }}>
                {' '}
                · tồn không cộng dọc khác đơn vị · lệnh đang chạy, không theo kỳ
              </span>
            </td>
            <td className="r num">{fmt(muc)}</td>
            <td className="r num">{theoDv([...ton])}</td>
            <td colSpan={3}></td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

/** Số ngày giữa hai ngày ISO (b − a). */
const cach = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)

function luc(iso: string | null, today: string) {
  if (!iso) return null
  const n = cach(iso, today)
  return n <= 0 ? 'hôm nay' : n === 1 ? 'hôm qua' : `${n} ngày trước`
}

function Hang({ d, r }: { d: GiaoNhanCtx; r: ChoGiao }) {
  const today = d.p.today
  // Q2: tồn nằm quá 2 ngày kể từ mốc gần nhất (giao, hoặc ghi sổ khi chưa giao lần nào).
  const moc = r.giao_cuoi ?? r.ghi_cuoi
  const lau = moc != null && cach(moc, today) > 2
  const quaHan = r.ship_date != null && r.ship_date < today
  const href = d.lapPhieu(r)
  return (
    <tr className="d">
      <td className="ma" title={r.lsx_code}>
        <Link
          className="lnk"
          href={`/thongke/giao-nhan/lenh/${r.lsx_id}`}
          title="Giao nhận của lệnh"
        >
          {r.lsx_code}
        </Link>
      </td>
      <td title={r.customer_name}>{r.customer_name}</td>
      <td className={cx('r num', quaHan && 'stop')}>
        {r.ship_date ? dmy(r.ship_date).slice(0, 5) : '—'}
      </td>
      <td title={d.stageLabel(r.stage)}>{d.toCua(r.stage)}</td>
      <td title={d.stageLabel(r.next_stage)}>
        {r.next_stage ? d.toCua(r.next_stage) : <span className="mut">hết lộ trình</span>}
      </td>
      <td className="r num">{fmt(r.muc)}</td>
      <td className="r num">{theoDv(r.ton)}</td>
      <td className="r num">
        {luc(r.ghi_cuoi, today) ?? <span className="mut">chưa ghi</span>}
      </td>
      <td
        className={cx('r num', lau && 'warn')}
        title={lau ? 'Tồn nằm quá 2 ngày' : undefined}
      >
        {luc(r.giao_cuoi, today) ?? (
          <span className={lau ? undefined : 'mut'}>chưa giao</span>
        )}
      </td>
      <td>
        <Link className="lnk" href={href}>
          Lập phiếu ›
        </Link>
      </td>
    </tr>
  )
}
