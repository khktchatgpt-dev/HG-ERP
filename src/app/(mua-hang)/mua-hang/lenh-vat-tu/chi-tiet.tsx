'use client'

import {
  dmVtl,
  soVtl,
  tenGonVtl,
  type VtlDong,
  type VtlVatTu,
} from '@/lib/vat-tu-theo-lenh'
import { dvtGon, lop } from './vtl.shared'

/**
 * Bảng PHÉP TÍNH của một vật tư: cần (từng sản phẩm × định mức) → đổi ra đơn vị mua →
 * đã đặt → đã về → còn thiếu. Trang Bảng kê mua dùng lại với `chiCan`: dừng ở số cần —
 * đặt và về là chuyện của trang Theo dõi.
 */
export function PhepTinh({
  v,
  dong,
  tienTo,
  chiCan,
}: {
  v: VtlVatTu
  dong?: VtlDong | null
  tienTo: string
  /** Chỉ bày tới "Cần cả lệnh" — bỏ các hàng đã đặt, đã về, còn thiếu. */
  chiCan?: boolean
}) {
  const dv = dvtGon(v)
  const soNhap = v.don.filter((d) => d.nhap).length
  const motDong = v.phepTinh.length === 1 && v.quyDoi == null
  // Phần "còn thiếu" đã có đơn đang chờ về: đặt (tối đa bằng cần) trừ đã về.
  const datTinh = v.can == null ? 0 : Math.min(v.dat, v.can)
  const choVe = Math.max(datTinh - v.ve, 0)
  return (
    <>
      <table className="kv">
        <tbody>
          {motDong ? (
            <tr>
              <td>Cần</td>
              <td className="l m">
                {soVtl(v.phepTinh[0].sl)} ×{' '}
                {v.phepTinh[0].dm == null ? '?' : dmVtl(v.phepTinh[0].dm)}
              </td>
              <td className="n m">{v.can == null ? 'không so' : soVtl(v.can)}</td>
            </tr>
          ) : (
            <>
              {v.phepTinh.map((p) => (
                <tr key={p.need_id} className={lop(p.need_id === dong?.id && 'dang')}>
                  <td title={p.sp_ten}>
                    <span className="sp">{tenGonVtl(p.sp_ten, tienTo)}</span>
                  </td>
                  <td className="l m">
                    {soVtl(p.sl)} × {p.dm == null ? '?' : dmVtl(p.dm)}
                  </td>
                  <td className="n m">{soVtl(p.can)}</td>
                </tr>
              ))}
              {/* Tổng trước khi đổi đứng một hàng riêng: gộp vào hàng "Đổi ra" thì
                        phép tính dài quá cột, đè sang cột Đơn mua (soi màn 23/12). */}
              {v.can != null && v.quyDoi != null && v.phepTinh.length > 1 && (
                <tr>
                  <td>Cộng</td>
                  <td className="l">{v.soSp} sản phẩm</td>
                  <td className="n m">{soVtl(v.tongGoc)}</td>
                </tr>
              )}
              {v.can != null && v.quyDoi != null && (
                <tr>
                  <td>Đổi ra {dv}</td>
                  <td className="l m">÷ {soVtl(v.quyDoi)}, tròn lên</td>
                  <td className="n m">{soVtl(v.can)}</td>
                </tr>
              )}
              <tr className="tong">
                <td>Cần cả lệnh</td>
                <td className="l">
                  {v.soSp} sản phẩm{v.can != null && dv ? ` · ${dv}` : ''}
                </td>
                <td className="n m">{v.can == null ? 'không so' : soVtl(v.can)}</td>
              </tr>
            </>
          )}
          {!chiCan && (
            <tr>
              <td>Đã đặt</td>
              <td className="l">{v.lanDat} đơn</td>
              <td className="n m">{soVtl(v.dat)}</td>
            </tr>
          )}
          {!chiCan && v.nhap > 0 && (
            <tr>
              <td>Đơn nháp</td>
              <td className="l">{soNhap} đơn · chưa tính</td>
              <td className="n m">{soVtl(v.nhap)}</td>
            </tr>
          )}
          {!chiCan && (
            <tr>
              <td>Đã về</td>
              <td className="l">{v.lanVe.length} lần</td>
              <td className="n m">{soVtl(v.ve)}</td>
            </tr>
          )}
          {!chiCan && v.can != null && v.thieu != null && (
            <>
              <tr className="tong">
                <td>Còn thiếu</td>
                <td className="l m">
                  {soVtl(v.can)} − {soVtl(v.ve)}
                </td>
                <td className="n m">{soVtl(v.thieu)}</td>
              </tr>
              {choVe > 0 && (
                <tr>
                  <td className="thut">· chờ về</td>
                  <td className="l m">
                    {soVtl(datTinh)} − {soVtl(v.ve)}
                  </td>
                  <td className="n m">{soVtl(choVe)}</td>
                </tr>
              )}
              {(v.con ?? 0) > 0 && (
                <tr>
                  <td className="thut">· còn phải đặt</td>
                  <td className="l m">
                    {soVtl(v.can)} − {soVtl(v.dat)}
                  </td>
                  <td className="n m thieu">{soVtl(v.con)}</td>
                </tr>
              )}
            </>
          )}
        </tbody>
      </table>
      {v.khongSo && <div className="ghi2">Không so cần – đặt: {v.khongSo}.</div>}
    </>
  )
}
