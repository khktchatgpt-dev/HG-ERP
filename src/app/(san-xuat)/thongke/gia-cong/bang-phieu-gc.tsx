'use client'

import Link from 'next/link'
import { useRouterBao } from '@/lib/tai-trang'
import {
  KIEU_CHUYEN,
  LOAI_PHIEU,
  dmy,
  fmt,
  phieuHref,
  type SoPayload,
} from './gia-cong.shared'

/** Tab "Phiếu đã ghi" — một phiếu một hàng, bấm hàng mở trang phiếu PGC. */
export function BangPhieuGc({ data }: { data: SoPayload }) {
  const router = useRouterBao()
  return (
    <div className="sx-grid">
      <table className="sx-tb" style={{ minWidth: 960 }}>
        <colgroup>
          <col style={{ width: 124 }} />
          <col style={{ width: 84 }} />
          <col style={{ width: 150 }} />
          <col style={{ width: 200 }} />
          <col />
          <col style={{ width: 50 }} />
          <col style={{ width: 84 }} />
          <col style={{ width: 70 }} />
          <col style={{ width: 120 }} />
        </colgroup>
        <thead>
          <tr>
            <th>Số phiếu</th>
            <th>Ngày</th>
            <th>Loại</th>
            <th>Điểm</th>
            <th>Nội dung</th>
            <th className="r">Dòng</th>
            <th className="r">Số</th>
            <th className="r">Lỗi về</th>
            <th>Người ghi</th>
          </tr>
        </thead>
        <tbody>
          {data.phieu.length === 0 && (
            <tr>
              <td colSpan={9} className="mut o-rong">
                <b>Chưa có phiếu gia công nào trong 92 ngày.</b> Bấm &ldquo;Ghi nhận
                về&rdquo; hoặc &ldquo;Giao đi&rdquo; ở góc phải để ghi phiếu đầu.
              </td>
            </tr>
          )}
          {data.phieu.map((p) => (
            <tr
              key={p.id}
              className="d"
              style={{ cursor: 'pointer' }}
              onClick={() => router.push(phieuHref(p.doc_no))}
            >
              <td>
                <Link
                  className="lnk ma"
                  href={phieuHref(p.doc_no)}
                  onClick={(e) => e.stopPropagation()}
                >
                  {p.doc_no}
                </Link>
              </td>
              <td className="num">{dmy(p.entry_date)}</td>
              <td>
                {LOAI_PHIEU[p.kind]}
                {p.move_kind && (
                  <span className="mut"> · {KIEU_CHUYEN[p.move_kind]}</span>
                )}
              </td>
              <td title={p.to_supplier_name ?? undefined}>
                {p.supplier_name}
                {p.to_supplier_name && <> → {p.to_supplier_name}</>}
              </td>
              <td title={p.noi_dung}>
                <span className="mut">{p.lenh.join(', ')}</span> · {p.noi_dung}
              </td>
              <td className="r num">{p.so_dong}</td>
              <td className="r num">{fmt(p.tong)}</td>
              <td className="r num">
                {p.loi_ve ? fmt(p.loi_ve) : <span className="empty">—</span>}
              </td>
              <td>{p.created_by_name ?? ''}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={9}>
              {data.phieu.length} phiếu{' '}
              <span className="mut">
                · cột Số = giao (phiếu giao), đạt (phiếu nhận), B ký nhận (chuyển) — không
                cộng dọc
              </span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
