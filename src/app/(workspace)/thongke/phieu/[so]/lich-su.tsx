'use client'

import { tenNgan } from '@/lib/phieu-da-ghi'
import { fmt } from '../../dinh-dang'
import type { PhieuCtx } from './usePhieu'

/** "07/12/2026 16:44" theo giờ VN — tự cộng 7 giờ, không đọc múi giờ của máy xem. */
const lucVn = (ts: string) => {
  const s = new Date(Date.parse(ts) + 7 * 3_600_000).toISOString()
  return `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} ${s.slice(11, 16)}`
}

/**
 * LỊCH SỬ SỬA — mỗi lượt "Lưu thay đổi" một hàng: lúc nào · ai · đổi gì (trước → sau) ·
 * lý do (nếu có ghi). Chữ "đổi gì" do máy chủ dựng từ số thật lúc lưu (0312), màn chỉ bày.
 */
export function LichSu({ d }: { d: PhieuCtx }) {
  const ls = d.p.lich_su ?? []
  const tao = `${d.doc.created_by_name ?? '—'} ghi phiếu ${lucVn(d.doc.created_at)}`
  return (
    <div className="sx-grid">
      <table className="sx-tb sx-tpl" style={{ minWidth: 820 }}>
        <colgroup>
          <col style={{ width: 132 }} />
          <col style={{ width: 150 }} />
          <col />
          <col style={{ width: 260 }} />
        </colgroup>
        <thead>
          <tr>
            <th>Lúc</th>
            <th>Người sửa</th>
            <th>Đã đổi</th>
            <th>Lý do</th>
          </tr>
        </thead>
        <tbody>
          {ls.length === 0 ? (
            <tr className="rong">
              <td colSpan={4}>
                Phiếu chưa sửa lần nào — {tao}. Sửa ô nào ở tab <b>Dòng</b> hay đầu phiếu
                rồi bấm Lưu thay đổi thì lượt sửa hiện ở đây.
              </td>
            </tr>
          ) : (
            ls.map((x) => (
              <tr key={x.id}>
                <td className="num">{lucVn(x.at)}</td>
                <td title={x.actor ?? undefined}>{tenNgan(x.actor)}</td>
                <td>
                  {x.changes.map((c, i) => (
                    <span key={i} className="doi">
                      {c.nhan}{' '}
                      <span className="num">
                        <s>{c.truoc}</s> → <b>{c.sau}</b>
                      </span>
                    </span>
                  ))}
                </td>
                <td>{x.reason || <span className="empty">—</span>}</td>
              </tr>
            ))
          )}
        </tbody>
        {ls.length > 0 && (
          <tfoot>
            <tr>
              <td colSpan={4}>
                {fmt(ls.length)} lượt sửa
                <span className="mut" style={{ fontWeight: 400 }}>
                  {' '}
                  · {tao}
                </span>
              </td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}
