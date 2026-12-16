'use client'

import Link from 'next/link'
import { nhanHan, tachLenh, tiLe } from '@/lib/ton-btp'
import { cx, dmy, fmt, theoDv, type ChoGiao } from './giao-nhan.shared'
import type { GiaoNhanCtx } from './useGiaoNhan'

/**
 * TAB "CHỜ GIAO" — mỗi hàng một lệnh × một công đoạn còn hàng làm xong chưa giao.
 * Mục + tồn là CÙNG nguồn lưới Lập phiếu (`tinhNguon`). Xếp: hạn xuất sớm (trễ)
 * trước, rồi ghi sổ cũ trước (server, `xepChoGiao`).
 *
 * Dáng v2 (bản vẽ RZL2DquFyMYXtRPM1VtKEX, Q4 duyệt 10/12/2026): cả hàng bấm được
 * (mở Lập phiếu điền sẵn lệnh + tổ), Lệnh mã ngắn + Khách đuôi mã, Hạn kèm "trễ /
 * còn n ngày", Chờ giao có vạch dữ liệu, ĐV một cột riêng — không cộng cái với cụm.
 */
export function BangChoGiao({ d }: { d: GiaoNhanCtx }) {
  const rows = d.choGiao
  // Vạch Chờ giao so trong cùng đơn vị (cái so cái, cụm so cụm).
  const dinh = new Map<string, number>()
  let muc = 0
  for (const r of rows) {
    muc += r.muc
    for (const [u, q] of r.ton) dinh.set(u, Math.max(dinh.get(u) ?? 0, q))
  }
  const tong = new Map<string, number>()
  for (const r of rows) for (const [u, q] of r.ton) tong.set(u, (tong.get(u) ?? 0) + q)
  return (
    <div className="sx-grid">
      <table className="sx-tb sx-cg" style={{ minWidth: 1100 }}>
        <colgroup>
          <col style={{ width: 86 }} />
          <col style={{ width: 80 }} />
          <col style={{ width: 178 }} />
          <col />
          <col style={{ width: 62 }} />
          <col style={{ width: 150 }} />
          <col style={{ width: 52 }} />
          <col style={{ width: 116 }} />
          <col style={{ width: 116 }} />
          <col style={{ width: 28 }} />
        </colgroup>
        <thead>
          <tr>
            <th>Lệnh</th>
            <th>Khách</th>
            <th>Hạn xuất</th>
            <th>Từ → Đến (kế tiếp)</th>
            <th className="r" title="Chi tiết / cụm còn tồn, gộp mọi đợt">
              Mục
            </th>
            <th className="r">Chờ giao</th>
            <th>ĐV</th>
            <th className="r" title="Ngày ghi sổ chính thức gần nhất ở công đoạn này">
              Ghi sổ cuối
            </th>
            <th className="r" title="Phiếu giao gần nhất đi từ công đoạn này">
              Giao cuối
            </th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={10} className="mut o-rong">
                {d.team ? (
                  <>
                    <b>{d.team.name} không còn hàng làm xong chưa giao.</b> Ghi sổ xong
                    thì hàng hiện ở đây — hoặc chọn “mọi tổ”.
                  </>
                ) : (
                  <>
                    <b>Không lệnh nào còn hàng làm xong chưa giao.</b> Ghi sổ xong thì
                    hàng hiện ở đây.
                  </>
                )}
              </td>
            </tr>
          )}
          {rows.map((r) => (
            <Hang key={`${r.lsx_id}|${r.stage}`} d={d} r={r} dinh={dinh} />
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4}>
              {fmt(rows.length)} cặp
              <span className="mut" style={{ fontWeight: 400 }}>
                {' '}
                · lệnh trễ hạn lên đầu · lệnh đang chạy, không theo kỳ
              </span>
            </td>
            <td className="r num">{fmt(muc)}</td>
            <td className="r num" colSpan={2}>
              {theoDv([...tong])}
            </td>
            <td colSpan={3} className="mut" style={{ fontWeight: 400 }}>
              cái ≠ cụm — không cộng
            </td>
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

function Hang({ d, r, dinh }: { d: GiaoNhanCtx; r: ChoGiao; dinh: Map<string, number> }) {
  const today = d.p.today
  // Q2 (03/12): tồn nằm quá 2 ngày kể từ mốc gần nhất (giao, hoặc ghi sổ khi chưa giao).
  const moc = r.giao_cuoi ?? r.ghi_cuoi
  const lau = moc != null && cach(moc, today) > 2
  const han = nhanHan(r.ship_date, today)
  const t = tachLenh(r.lsx_code, r.customer_name)
  const mo = () => d.moLapPhieu(r)
  const ton = r.ton.length ? r.ton : [['', 0] as [string, number]]
  return (
    <>
      {ton.map(([u, q], i) => (
        <tr
          key={u || i}
          className={cx('d', i > 0 && 'tiep')}
          tabIndex={i === 0 ? 0 : -1}
          onClick={mo}
          onKeyDown={(e) => e.key === 'Enter' && mo()}
          title="Lập phiếu giao — điền sẵn lệnh và tổ"
        >
          {i === 0 ? (
            <>
              <td className="ma" title={r.lsx_code}>
                <Link
                  className="lnk"
                  href={`/thongke/giao-nhan/lenh/${r.lsx_id}`}
                  title="Giao nhận của lệnh"
                  onClick={(e) => e.stopPropagation()}
                >
                  {t.ma}
                </Link>
              </td>
              <td title={r.customer_name}>{t.khach}</td>
              <td className="han">
                {r.ship_date ? (
                  <>
                    <span className="num">{dmy(r.ship_date)}</span>{' '}
                    <small className={han?.tre ? 'stop' : 'mut'}>{han?.chu}</small>
                  </>
                ) : (
                  <span className="mut">—</span>
                )}
              </td>
              <td>
                {d.toCua(r.stage)}
                <span className="mut"> → </span>
                {r.next_stage ? (
                  d.toCua(r.next_stage)
                ) : (
                  <span className="mut">hết lộ trình</span>
                )}
              </td>
              <td className="r num">{fmt(r.muc)}</td>
            </>
          ) : (
            <td colSpan={5} />
          )}
          <td className="r num vach">
            <span>{fmt(q)}</span>
            <i aria-hidden>
              <b style={{ width: `${tiLe(q, dinh.get(u))}%` }} />
            </i>
          </td>
          <td className="mut">{u}</td>
          {i === 0 ? (
            <>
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
              <td className="chev">›</td>
            </>
          ) : (
            <td colSpan={3} />
          )}
        </tr>
      ))}
    </>
  )
}
