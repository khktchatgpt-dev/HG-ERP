'use client'

import Link from 'next/link'
import { ngay as dmy } from './lenh.shared'
import type { TrangThaiLenhDoi } from '@/modules/dept/supply/lenh-doi.service'

/**
 * THAY ĐỔI — tóm tắt từ lần soát gần nhất; việc soát chi tiết (định mức, lệnh, đơn
 * hàng, ghi mốc "Đã soát") vẫn ở trang Soát thay đổi — không chép sang đây để khỏi
 * có hai chỗ ghi mốc.
 */
export function TabThayDoi({
  tt,
  lsxId,
}: {
  tt: TrangThaiLenhDoi | null
  lsxId: string
}) {
  const lk = (
    <Link className="lnk" href={`/mua-hang/soat/${lsxId}`}>
      Mở trang Soát thay đổi →
    </Link>
  )
  if (!tt)
    return (
      <div className="ln-gw">
        <p style={{ padding: '10px 14px', margin: 0 }}>
          Không đọc được tình trạng soát của lệnh này lúc này. {lk}
        </p>
      </div>
    )
  const dong: [string, number, string][] = [
    ['Vật tư đổi số cần', tt.soMa, 'định mức đổi làm số Cần của mã khác đi'],
    ['Thay đổi ở lệnh', tt.soThongTin, 'đầu lệnh, dòng lệnh'],
    ['Dòng định mức đổi', tt.soDongDm, 'Kỹ thuật sửa định mức'],
    ['Đơn hàng đổi', tt.soDon, tt.donDoi.join(', ')],
    ['Dòng đơn lệnh chưa sửa theo', tt.lechDon, 'đơn hàng đã đổi mà dòng lệnh còn cũ'],
  ]
  return (
    <div className="ln-gw">
      <p
        style={{ padding: '8px 14px', margin: 0 }}
        className={tt.choSoat ? 'st-w' : 'st-d'}
      >
        {tt.choSoat
          ? 'Lệnh có thay đổi từ lần soát cuối — cần soát lại với các đơn mua.'
          : 'Không có thay đổi nào chưa soát.'}{' '}
        <span className="mut">
          So với{' '}
          {tt.moc.k === 'soat'
            ? `lần soát ${dmy(tt.moc.luc)}${tt.moc.boi ? ` · ${tt.moc.boi}` : ''}`
            : `lúc ${tt.moc.laDuyet ? 'duyệt' : 'phát lệnh'} ${dmy(tt.moc.luc)}`}
        </span>
      </p>
      <table className="ln-g" style={{ minWidth: 600 }}>
        <thead>
          <tr>
            <th>Loại thay đổi</th>
            <th className="r" style={{ width: 90 }}>
              Số
            </th>
            <th>Ghi chú</th>
          </tr>
        </thead>
        <tbody>
          {dong.map(([ten, n, ghi]) => (
            <tr key={ten}>
              <td>{ten}</td>
              <td className={`r ${n > 0 ? 'st-w' : 'em'}`}>{n || '–'}</td>
              <td className="mut" title={ghi}>
                {n > 0 ? ghi : ''}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3}>
              {lk}
              {tt.nkCuoi && (
                <span className="sub">
                  {' '}
                  · sửa gần nhất {dmy(tt.nkCuoi.luc)}
                  {tt.nkCuoi.boi ? ` bởi ${tt.nkCuoi.boi}` : ''}
                </span>
              )}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
