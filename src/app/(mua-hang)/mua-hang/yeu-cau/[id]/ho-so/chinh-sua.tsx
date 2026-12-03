'use client'

import '../lenh.css'

export type DongDoi = { id: string; ma: string; ten: string; sl: number; dvt: string }

const ngay = (iso: string | null) =>
  iso ? iso.slice(0, 10).split('-').reverse().join('/') : ''

/**
 * TAB "CHỈNH SỬA & GHI CHÚ" của Hồ sơ lệnh (03/12/2026, phương án B của bản vẽ
 * https://claude.ai/artifact/2hU1UaAB2PoaGDtDhAvUyh, chủ dự án chọn). Đầu trang chỉ
 * còn dữ kiện; chữ Bán hàng viết (lý do bản chỉnh sửa, ghi chú lệnh) nằm ở đây, rộng
 * và có cấu trúc, kèm bảng các dòng được tô vàng trên phiếu ở bản này — chính là
 * `changed_in_rev === revision`, cùng điều kiện phiếu lệnh dùng để tô, nên hai chỗ
 * không thể nói khác nhau. Chữ của Bán hàng giữ NGUYÊN VĂN.
 */
export function ChinhSua({
  dau,
  soDong,
  tongSl,
  doi,
  onXemPhieu,
}: {
  dau: {
    issued_at: string | null
    revision: number
    revised_at: string | null
    revision_note: string | null
    note: string | null
  }
  soDong: number
  tongSl: number
  doi: DongDoi[]
  onXemPhieu: () => void
}) {
  const coBan = dau.revision > 0
  return (
    <div className="ln ln ln-tab">
      <div className="ln-hist">
        {coBan && (
          <>
            <div className="when">
              <b>Bản chỉnh sửa {dau.revision}</b>
              <span className="mono mut">{ngay(dau.revised_at) || '—'}</span>
              <span className="st-w">hiện hành</span>
            </div>
            <div className="what">
              <h3>Bán hàng ghi</h3>
              {dau.revision_note ? (
                <p>{dau.revision_note}</p>
              ) : (
                <p className="mut">Bản này không ghi lý do.</p>
              )}
              <div className="kv">
                <span>
                  Số dòng còn <b className="mono">{soDong}</b>
                </span>
                <span>
                  Tổng SL <b className="mono">{tongSl.toLocaleString('vi-VN')}</b>
                </span>
                <span>
                  Dòng đổi ở bản này <b className="mono">{doi.length}</b>
                </span>
              </div>
            </div>
          </>
        )}
        <div className="when">
          <b>{coBan ? 'Bản gốc' : 'Bản gốc · chưa chỉnh sửa'}</b>
          <span className="mono mut">{ngay(dau.issued_at) || '—'}</span>
        </div>
        <div className="what">
          <h3>Ghi chú lệnh</h3>
          {dau.note ? <p>{dau.note}</p> : <p className="mut">Lệnh không có ghi chú.</p>}
        </div>
      </div>

      {coBan && (
        <div className="ln-hist-bang">
          <h3>Dòng được tô vàng trên phiếu ở bản này</h3>
          {doi.length === 0 ? (
            <p className="mut">
              Không có dòng nào mang dấu “đổi ở bản {dau.revision}”. Dòng bị BỎ khỏi lệnh
              không còn trên phiếu nên không nằm ở đây — xem lý do bỏ ở phần Bán hàng ghi.
            </p>
          ) : (
            <table className="ln-t">
              <thead>
                <tr>
                  <th style={{ width: 160 }}>Mã SP</th>
                  <th>Tên sản phẩm</th>
                  <th className="r" style={{ width: 110 }}>
                    Số lượng
                  </th>
                  <th style={{ width: 70 }}>ĐVT</th>
                  <th style={{ width: 150 }} />
                </tr>
              </thead>
              <tbody>
                {doi.map((d) => (
                  <tr key={d.id} className="rev">
                    <td className="mono">{d.ma}</td>
                    <td title={d.ten}>{d.ten}</td>
                    <td className="r mono">{d.sl.toLocaleString('vi-VN')}</td>
                    <td className="mut">{d.dvt}</td>
                    <td>
                      <button type="button" className="lnk" onClick={onXemPhieu}>
                        Xem trên phiếu ›
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}
