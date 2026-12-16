'use client'

import Link from 'next/link'
import { NHAN_LOAI } from '@/lib/pgt-nhan'
import { CACH_NHAN } from '../chenh/chenh.shared'
import { cx, fmt } from '../giao-nhan.shared'
import type { PhieuCtx } from './usePhieu'

/**
 * Tab CHÊNH của trang phiếu (B2, bản vẽ YGuhv8bp… khung 2): dòng chênh sinh
 * lúc nhận + đã xử lý ra sao. Xử lý ở hộp thư Xử lý chênh — tab này chỉ kể.
 */
export function BangChenh({ d }: { d: PhieuCtx }) {
  const { p } = d
  const ten = (tid: string) => d.muc.find((m) => m.parts.some((x) => x.id === tid))
  return (
    <div className="sx-grid">
      <table className="sx-tb sx-pg pg-nh">
        <colgroup>
          <col style={{ width: 64 }} />
          <col />
          <col style={{ width: 96 }} />
          <col style={{ width: 70 }} />
          <col style={{ width: 130 }} />
          <col style={{ width: 220 }} />
          <col style={{ width: 110 }} />
        </colgroup>
        <thead>
          <tr>
            <th>Loại</th>
            <th>Cụm · chi tiết</th>
            <th>Mã SP</th>
            <th className="r">SL</th>
            <th>Trạng thái</th>
            <th>Lý do xử lý</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {p.chenh.map((x) => {
            const m = ten(x.transfer_id)
            return (
              <tr key={x.id} className="d">
                <td className={cx(x.kind !== 'thua' && 'pg-chenh')}>
                  {NHAN_LOAI[x.kind]}
                </td>
                <td>{m?.name ?? '—'}</td>
                <td className="ma">{m?.product_code ?? ''}</td>
                <td className="r num">{fmt(x.qty)}</td>
                <td>
                  {x.status === 'mo' ? (
                    <span className="warn">
                      Đang mở{x.ref_doc_no && ` · bù ${x.ref_doc_no} chờ nhận`}
                    </span>
                  ) : (
                    <span>
                      {x.cach ? CACH_NHAN[x.cach] : 'Đã xử lý'}
                      {x.ref_doc_no && (
                        <>
                          {' · '}
                          <Link
                            className="lnk ma"
                            href={`/thongke/giao-nhan/${x.ref_doc_no}`}
                          >
                            {x.ref_doc_no}
                          </Link>
                        </>
                      )}
                    </span>
                  )}
                </td>
                <td className="mut" title={x.reason ?? undefined}>
                  {x.reason}
                </td>
                <td>
                  {x.status === 'mo' && (
                    <Link className="lnk" href={`/thongke/giao-nhan/chenh?id=${x.id}`}>
                      Xử lý ›
                    </Link>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
