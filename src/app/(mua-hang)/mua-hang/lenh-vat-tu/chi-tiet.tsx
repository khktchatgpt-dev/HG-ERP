'use client'

import Link from 'next/link'
import { cauQuyDoi, gioGonVn } from '@/lib/bang-ke-mua-sua'
import {
  dmVtl,
  NGUON_HO_SO,
  ngayVtl,
  soVtl,
  tenGonVtl,
  type VtlDong,
  type VtlVatTu,
} from '@/lib/vat-tu-theo-lenh'
import { dvtGon, lop } from './vtl.shared'

/**
 * NGĂN CHI TIẾT của dòng đang chọn trên trang THEO DÕI — nằm DƯỚI lưới (bản vẽ 3,
 * duyệt 23/12/2026), dùng chung cho tờ sản phẩm và tờ Cả lệnh. Bốn cột: phép tính ra
 * từng số trên dòng · từng đơn mua · từng lần hàng về · dòng bảng kê mua đứng sau số
 * cần. Số nào trên lưới cũng dò lại được ở đây.
 *
 * Ngăn này CHỈ XEM (bản vẽ 5): sửa định mức, gắn mã, đánh dấu đã rà là việc của trang
 * Bảng kê mua — tờ sản phẩm gắn vào thanh của ngăn một lối sang đúng dòng đó (`thanh`).
 */
export function ChiTiet({
  v,
  dong,
  tienTo,
  onDong,
  thanh,
}: {
  v: VtlVatTu
  /** Dòng bảng kê đang chọn trên tờ sản phẩm — tô sản phẩm đó trong phép tính. */
  dong?: VtlDong | null
  /** Phần đầu chung của tên sản phẩm trong lệnh — bỏ đi cho gọn. */
  tienTo: string
  onDong: () => void
  /** Lối sang trang Bảng kê mua của dòng đang chọn, đứng trước nút Đóng. */
  thanh?: React.ReactNode
}) {
  const ncc = [...new Set(v.don.map((d) => d.ncc).filter(Boolean))]
  const quyCach = dong?.quyCach
  // Mã của RIÊNG dòng đang chọn (tờ sản phẩm) — không phải mã gom của cả vật tư.
  const maDong = dong?.ma.filter((m) => !m.goiY) ?? []
  const goiYDong = dong?.ma.filter((m) => m.goiY) ?? []
  const quyDoi = dong ? cauQuyDoi(dong) : []
  // Dòng dựng từ định mức hồ sơ sản phẩm: không có việc rà, không có bảng kê mua đứng sau.
  const laHs = dong ? dong.nguonLoai === NGUON_HO_SO : v.hoSo === v.soDong
  return (
    <>
      <div className="v-cth">
        {v.ma.length > 0 ? (
          <b className="m">{v.ma.map((m) => m.code).join(' + ')}</b>
        ) : v.goiY.length > 0 ? (
          <span className="m l">≈ {v.goiY.map((m) => m.code).join(', ')}</span>
        ) : null}
        <b className="ten" title={dong?.ten ?? v.ten}>
          {dong?.ten ?? v.ten}
        </b>
        <span className="l">
          {[quyCach, dong?.dvt ?? v.dvt].filter(Boolean).join(' · ')}
        </span>
        <span className="day" />
        {thanh}
        <button type="button" className="b bg" onClick={onDong}>
          Đóng ✕
        </button>
      </div>
      <div className="v-ctw">
        <div className="v-ct">
          <div>
            <div className="cap">Phép tính</div>
            <PhepTinh v={v} dong={dong} tienTo={tienTo} />
          </div>

          <div>
            <div className="cap">
              Đơn mua <span className="m">{v.don.length}</span>
            </div>
            {v.don.length === 0 ? (
              <div className="ghi2">
                {v.ma.length > 0
                  ? 'Lệnh này chưa có đơn nào đặt mã trên.'
                  : 'Dòng chưa gắn mã vật tư nên chưa dò được đơn.'}
              </div>
            ) : (
              <table className="mini">
                <thead>
                  <tr>
                    <th>Đơn</th>
                    <th>Ngày</th>
                    <th>Đặt</th>
                    <th>Đã về</th>
                    <th>Còn</th>
                  </tr>
                </thead>
                <tbody>
                  {v.don.map((d) => (
                    <tr key={d.po_id}>
                      <td>
                        <Link
                          className="m"
                          href={`/mua-hang/don/${d.po_id}`}
                          title={d.ncc ?? undefined}
                        >
                          {d.po_code}
                        </Link>
                        {d.nhap && <span className="nhap">nháp</span>}
                      </td>
                      <td className="m n">{ngayVtl(d.ngay)}</td>
                      <td className="n m">{soVtl(d.qty)}</td>
                      <td className="n m">{d.nhap ? '' : soVtl(d.ve)}</td>
                      <td className="n m">
                        {d.nhap ? '' : soVtl(Math.max(d.qty - d.ve, 0))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {ncc.length > 0 && <div className="ghi2">{ncc.join(' · ')}</div>}
            {v.tenDon.length > 0 && (
              <div className="ghi2 l">Tên trên đơn: {v.tenDon.join(' · ')}</div>
            )}
          </div>

          <div>
            <div className="cap">
              Hàng về <span className="m">{v.lanVe.length}</span> lần
            </div>
            {v.lanVe.length === 0 ? (
              <div className="ghi2">
                {v.ve > 0
                  ? 'Sổ kho không ghi ngày cho các lần về của các đơn trên.'
                  : 'Chưa có lần nhập kho nào theo các đơn trên.'}
              </div>
            ) : (
              <table className="mini">
                <thead>
                  <tr>
                    <th>Ngày</th>
                    <th>Số lượng</th>
                    <th>Luỹ kế</th>
                  </tr>
                </thead>
                <tbody>
                  {v.lanVe.map((x) => (
                    <tr key={x.ngay}>
                      <td className="m">{ngayVtl(x.ngay)}</td>
                      <td className="n m">{soVtl(x.qty)}</td>
                      <td className="n m">{soVtl(x.luyKe)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div>
            <div className="cap">{laHs ? 'Định mức hồ sơ' : 'Bảng kê mua'}</div>
            <table className="kv kv2">
              <tbody>
                <tr>
                  <td className="l2">Nguồn</td>
                  <td>{v.nguon.length > 0 ? v.nguon.join(' · ') : '—'}</td>
                </tr>
                <tr>
                  <td className="l2">Mã vật tư</td>
                  <td>
                    {dong ? (
                      <>
                        {maDong.length > 0 ? (
                          <span className="m">
                            {maDong
                              .map((m) => m.code + (m.spec ? ` cỡ ${m.spec}` : ''))
                              .join(' + ')}
                          </span>
                        ) : goiYDong.length > 0 ? (
                          `Máy gợi ý ${goiYDong.map((m) => m.code).join(', ')}, chưa ai chọn`
                        ) : (
                          'Chưa gắn mã'
                        )}
                        {quyDoi.length > 0 && ` · ${quyDoi.join(' · ')}`}
                      </>
                    ) : (
                      <MaCaLenh v={v} />
                    )}
                  </td>
                </tr>
                {dong && !laHs && (
                  <tr>
                    <td className="l2">Rà</td>
                    <td>
                      {dong.daRa
                        ? [
                            '✓ đã rà',
                            dong.raBoi,
                            dong.raLuc ? gioGonVn(dong.raLuc) : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')
                        : 'chưa rà'}
                    </td>
                  </tr>
                )}
                <tr>
                  <td className="l2">Tồn kho</td>
                  <td>
                    {v.ton != null ? (
                      <>
                        <span className="m">{soVtl(v.ton)}</span>
                        {' · mọi lệnh'}
                      </>
                    ) : v.ma.length > 0 ? (
                      'Mã dùng cho nhiều cỡ, không tách được'
                    ) : (
                      'Chưa gắn mã nên không tra được'
                    )}
                  </td>
                </tr>
                {v.hoi.some((h) => h.ai) && (
                  <tr>
                    <td className="l2">Cần hỏi</td>
                    <td>
                      {[...new Set(v.hoi.map((h) => h.ai).filter(Boolean))].join(' · ')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {v.hoi.map((h) => (
              <div key={h.cau} className="ghi2">
                {h.cau}
              </div>
            ))}
            {v.ghiChu.map((g) => (
              <div key={g} className="ghi2 l">
                {g}
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}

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

/** Ô "Mã vật tư" của tờ Cả lệnh: mã gom của cả vật tư + bao nhiêu dòng bảng kê đã rà. */
function MaCaLenh({ v }: { v: VtlVatTu }) {
  // Việc rà chỉ có ở dòng bảng kê mua — dòng dựng từ định mức hồ sơ không tính.
  const bk = v.soDong - v.hoSo
  return (
    <>
      {v.ma.length > 0 ? (
        <span className="m">
          {v.ma.map((m) => m.code + (m.spec ? ` cỡ ${m.spec}` : '')).join(' + ')}
        </span>
      ) : v.goiY.length > 0 ? (
        `Máy gợi ý ${v.goiY.map((m) => m.code).join(', ')}, chưa ai chọn`
      ) : (
        'Chưa gắn mã'
      )}
      {bk > 0 &&
        ` · ${
          v.daRa === bk
            ? 'đã rà'
            : `chưa rà${v.daRa > 0 ? ` ${bk - v.daRa}/${bk} dòng` : ''}`
        }`}
    </>
  )
}
