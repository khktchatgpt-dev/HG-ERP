'use client'

import Link from 'next/link'
import { MEETING_LEVEL, MEETING_STOP_DAYS } from '@/lib/supply-meeting'
import { donSeTre, soNgayTreMoc } from '@/lib/lsx-don-tre'
import { isPoStatus, PO_STATUS_LABEL } from '@/lib/po-status'
import type { YeuCauCtx } from './useYeuCau'
import { conLai, lopMuc, mocCuaLenh, ngay, type YeuCauRow } from './yeu-cau.shared'

/** Số cột của lưới — dòng bung chiếm đủ bề ngang. */
const SO_COT = 14

const COT: { w?: number; label: string; r?: boolean; sr?: boolean }[] = [
  { w: 26, label: 'Mở các đơn của lệnh', sr: true },
  { w: 128, label: 'Lệnh' },
  { w: 132, label: 'Mức' },
  { w: 150, label: 'Khách · SP' },
  { w: 118, label: 'Mốc vật tư' },
  { w: 46, label: 'Đơn', r: true },
  { w: 62, label: 'Chưa gửi', r: true },
  { w: 62, label: 'Đang mở', r: true },
  { w: 84, label: 'Về kho', r: true },
  { w: 62, label: 'Quá hẹn', r: true },
  { w: 62, label: 'Sẽ trễ', r: true },
  { label: 'Vướng gì · việc tiếp' },
  { w: 78, label: 'Cầm bóng' },
  { w: 110, label: 'Đảm nhận' },
]

/**
 * Lưới lệnh sản xuất — đầu cột dính, chân tổng dính, mỗi lệnh MỘT hàng, bấm ▸ mở
 * các đơn mua của lệnh ngay dưới dòng (không sang trang khác).
 */
export function LuoiLenh({
  d,
  today,
  canEdit,
}: {
  d: YeuCauCtx
  today: string
  canEdit: boolean
}) {
  return (
    <div className="yc-gw">
      <table className="yc-g">
        <colgroup>
          {COT.map((c) => (
            <col key={c.label} style={c.w ? { width: c.w } : undefined} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {COT.map((c) => (
              <th key={c.label} className={c.r ? 'r' : undefined}>
                {c.sr ? <span className="sr">{c.label}</span> : c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {d.kept.length === 0 ? (
            <Rong d={d} />
          ) : (
            d.kept.map((r) => (
              <Lenh key={r.id} r={r} d={d} today={today} canEdit={canEdit} />
            ))
          )}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={5}>Cộng {d.kept.length} lệnh đang hiện</td>
            <td className="r">{d.tong.don || ''}</td>
            <td className="r">{d.tong.chuaGui || ''}</td>
            <td className="r">{d.tong.dangMo || ''}</td>
            <td className="r">
              {d.tong.linesTotal > 0 ? `${d.tong.linesDone}/${d.tong.linesTotal}` : ''}
            </td>
            <td className="r">{d.tong.quaHen || ''}</td>
            <td className="r">{d.tong.seTre || ''}</td>
            <td colSpan={3}>
              <span className="sub">
                mức rủi ro tính bằng đúng hàm của bảng họp và file Excel họp
              </span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

function Rong({ d }: { d: YeuCauCtx }) {
  const khongCoLenh = d.allRows.length === 0
  const khongCuaToi = !khongCoLenh && d.rows.length === 0
  return (
    <tr className="empty">
      <td colSpan={SO_COT}>
        {khongCoLenh
          ? 'Chưa có lệnh sản xuất nào đang chạy. Kế hoạch SX phát lệnh thì nó hiện ở đây.'
          : khongCuaToi
            ? `Bạn chưa có đơn mua nào trên ${d.allRows.length} lệnh đang chạy — lệnh của tôi tính theo đơn tôi phụ trách.`
            : `Không có lệnh nào ở khung nhìn “${d.nhanTab}”${d.q.trim() ? ` và từ khoá “${d.q.trim()}”` : ''}.`}
        {khongCuaToi && (
          <>
            {' · '}
            <button type="button" className="lnk" onClick={() => d.setScope('phong')}>
              Xem cả phòng ({d.allRows.length})
            </button>
          </>
        )}
        {d.coLoc && (
          <>
            {' · '}
            <button type="button" className="lnk" onClick={d.boLoc}>
              Bỏ lọc
            </button>
          </>
        )}
      </td>
    </tr>
  )
}

function Lenh({
  r,
  d,
  today,
  canEdit,
}: {
  r: YeuCauRow
  d: YeuCauCtx
  today: string
  canEdit: boolean
}) {
  const mo = d.mo.has(r.id)
  const moc = mocCuaLenh(r)
  const con = conLai(moc, today)
  const seTre = d.seTre.get(r.id) ?? 0
  const lineDone = r.pos.reduce((s, p) => s + p.lines_done, 0)
  const lineTotal = r.pos.reduce((s, p) => s + p.lines_total, 0)
  return (
    <>
      <tr
        className={`d${mo ? 'open' : ''}`}
        onClick={(e) => {
          // Bấm vào link / nút trong dòng thì để chúng tự xử lý.
          if ((e.target as HTMLElement).closest('a,button')) return
          d.latMo(r.id)
        }}
      >
        <td className="gut">
          <button
            type="button"
            aria-expanded={mo}
            aria-label={`${mo ? 'Gập' : 'Mở'} các đơn của lệnh ${r.code}`}
            onClick={() => d.latMo(r.id)}
          >
            <span aria-hidden="true">{mo ? '▾' : '▸'}</span>
          </button>
        </td>
        <td>
          <Link
            className="ma"
            href={`/mua-hang/yeu-cau/${r.id}/ho-so`}
            title={`Mở hồ sơ lệnh ${r.code}`}
          >
            {r.code}
          </Link>
        </td>
        <td className={lopMuc(r.level)}>{MEETING_LEVEL[r.level].label}</td>
        <td title={`${r.customer_name} · ${r.products} SP`}>
          {r.customer_name} <span className="mut">· {r.products} SP</span>
        </td>
        <td>
          {moc ? (
            <>
              <span className="mono">{ngay(moc)}</span>
              {con != null && con <= MEETING_STOP_DAYS && r.level !== 'ready' && (
                <span className="past"> {con < 0 ? `quá ${-con}n` : `còn ${con}n`}</span>
              )}
              {!r.materials_due_at && <span className="mut"> ngày xuất</span>}
            </>
          ) : (
            <span className="st-w">chưa có mốc</span>
          )}
        </td>
        <td className="r">{r.posTotal || <span className="em">–</span>}</td>
        <td className={`r ${r.posUnsent ? 'st-w' : ''}`}>
          {r.posUnsent || <span className="em">–</span>}
        </td>
        <td className="r">{r.posOpen || <span className="em">–</span>}</td>
        <td className="r">
          {lineTotal > 0 ? `${lineDone}/${lineTotal}` : <span className="em">–</span>}
        </td>
        <td className={`r ${r.posLate ? 'st-x' : ''}`}>
          {r.posLate || <span className="em">–</span>}
        </td>
        <td className={`r ${seTre ? 'st-w' : ''}`}>
          {seTre || <span className="em">–</span>}
        </td>
        <td className="mut" title={r.action ? `${r.reason} → ${r.action}` : r.reason}>
          {r.reason}
        </td>
        <td className="mut">{r.owner}</td>
        <td className="mut">
          {r.buyers.length > 0 ? (
            r.buyers.join(', ')
          ) : (
            <span className="st-w">chưa ai có đơn</span>
          )}
        </td>
      </tr>
      {mo && (
        <tr className="det">
          <td colSpan={SO_COT}>
            <div className="det-lk">
              <Link className="lnk" href={`/mua-hang/yeu-cau/${r.id}/ho-so`}>
                Hồ sơ lệnh
              </Link>
              <Link className="lnk" href={`/mua-hang/yeu-cau/${r.id}`}>
                Vật tư của lệnh
              </Link>
              {canEdit && (
                <Link className="lnk" href={`/mua-hang/don/moi?lsx=${r.id}`}>
                  + Đặt thêm
                </Link>
              )}
            </div>
            {r.pos.length === 0 ? (
              <p className="det-trong">
                Lệnh này chưa có đơn mua nào, nên chưa ai đang lo mua cho nó.
              </p>
            ) : (
              <table className="yc-det">
                <thead>
                  <tr>
                    <th>Đơn</th>
                    <th>Nhà cung cấp</th>
                    <th>Trạng thái</th>
                    <th>Hẹn về</th>
                    <th className="r">Về kho</th>
                    <th>Phụ trách</th>
                  </tr>
                </thead>
                <tbody>
                  {r.pos.map((p) => {
                    const lech = soNgayTreMoc(p.expected_at, moc)
                    const sauMoc = donSeTre(p, moc)
                    return (
                      <tr key={p.id}>
                        <td>
                          <Link className="ma" href={`/mua-hang/don/${p.id}`}>
                            {p.code}
                          </Link>
                          {p.shared && <span className="mut"> mượn</span>}
                        </td>
                        <td title={p.supplier}>{p.supplier}</td>
                        <td>
                          {isPoStatus(p.status) ? PO_STATUS_LABEL[p.status] : p.status}
                        </td>
                        <td className={p.late ? 'st-x' : sauMoc ? 'st-w' : undefined}>
                          {p.expected_at ? (
                            <>
                              <span className="mono">{ngay(p.expected_at)}</span>
                              {p.late && ' · quá hẹn'}
                              {sauMoc && ` · sau mốc VT ${lech}n`}
                            </>
                          ) : (
                            <span className="em">chưa có</span>
                          )}
                        </td>
                        <td className="r">
                          {p.lines_total > 0 ? `${p.lines_done}/${p.lines_total}` : '–'}
                        </td>
                        <td>{p.assignee ?? <span className="st-w">chưa giao</span>}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </td>
        </tr>
      )}
    </>
  )
}
