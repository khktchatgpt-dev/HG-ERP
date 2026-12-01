'use client'

import Link from 'next/link'
import { isoToVn } from '@/lib/date-vn'
import type { KdDonLenh, KdPhieuLenh } from '@/lib/kho-don-theo-lenh'
import { Rong } from '../../_erp/khung'
import { donHref } from '../don-hang.shared'

/**
 * Tab PHIẾU NHẬP của trang một đơn hàng — mọi phiếu nhập của các đơn mua thuộc
 * đơn hàng, mới nhất trước (`phieuCuaLenh`). Một phiếu chở hàng cho nhiều đơn mua
 * thì một dòng, liệt kê các đơn. Phiếu đã đảo không có ở đây.
 */
export function PhieuNhapTab({
  lsxId,
  phieu,
  rows,
  xemDonCho,
}: {
  lsxId: string
  phieu: KdPhieuLenh[]
  rows: KdDonLenh[]
  xemDonCho: () => void
}) {
  if (phieu.length === 0)
    return (
      <Rong
        tieuDe="Chưa ghi phiếu nhập nào cho đơn hàng này"
        lyDo="Chưa đơn mua nào của đơn hàng có hàng về kho."
        tiep={
          <button type="button" className="kh-btn" onClick={xemDonCho}>
            Xem đơn mua đang chờ hàng
          </button>
        }
      />
    )
  const poTheoMa = new Map(rows.map((r) => [r.po_code, r.po_id]))
  return (
    <div className="kh-grid">
      <table className="kh-tb" aria-label="Phiếu nhập của đơn hàng">
        <colgroup>
          <col style={{ width: 170 }} />
          <col style={{ width: 110 }} />
          <col />
        </colgroup>
        <thead>
          <tr>
            <th>Phiếu</th>
            <th className="r">Ngày</th>
            <th>Đơn mua</th>
          </tr>
        </thead>
        <tbody>
          {phieu.map((p) => (
            <tr key={p.doc_id}>
              <td>
                <Link href={`/warehouse/phieu/${p.doc_id}`} className="kh-ma kd-pnk-lnk">
                  {p.code}
                </Link>
              </td>
              <td className="r kh-num">{isoToVn(p.date)}</td>
              <td className="kd-dons">
                {p.dons.map((code) => {
                  const id = poTheoMa.get(code)
                  return id ? (
                    <Link key={code} href={donHref(id, lsxId)} className="kh-ma kd-lnk">
                      {code}
                    </Link>
                  ) : (
                    <span key={code} className="kh-ma">
                      {code}
                    </span>
                  )
                })}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3}>
              {phieu.length} phiếu nhập · mới nhất trước · không gồm phiếu đã đảo
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
