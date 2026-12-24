'use client'

import { cauQuyDoi, chuNguon, gioGonVn, laChuThem } from '@/lib/bang-ke-mua-sua'
import {
  dmVtl,
  soVtl,
  tenGonVtl,
  type VtlDong,
  type VtlVatTu,
} from '@/lib/vat-tu-theo-lenh'
import { PhepTinh } from '../../chi-tiet'
import { lop } from '../../vtl.shared'
import { BaoNgan, ThanhRa } from './ngan-sua'
import type { BangKeCtx } from './useBangKe'

/**
 * NGĂN XEM của dòng đang chọn trên trang BẢNG KÊ MUA (bản vẽ 5, duyệt 23/12/2026) —
 * cùng ba cột, cùng chỗ với ngăn sửa (`NganSua`), nên bấm Sửa thì chữ thành ô nhập ngay
 * tại chỗ: dòng bảng kê · mã vật tư (kèm lịch sử sửa) · số cần của lệnh đang mở.
 * Thanh của ngăn mang dấu "đã rà" và các nút Sửa / Đã rà (`ThanhRa`); người ngoài Cung
 * ứng chỉ thấy dấu, không có nút.
 */
export function NganXem({ d, dong, v }: { d: BangKeCtx; dong: VtlDong; v: VtlVatTu }) {
  const ma = dong.ma.filter((m) => !m.goiY)
  const goiY = dong.ma.filter((m) => m.goiY)
  const quyDoi = cauQuyDoi(dong)
  const lichSu = d.lichSu?.[dong.id] ?? null
  // Dòng thêm từ màn đã có lượt "Thêm dòng" trong nhật ký — khỏi kể "Thêm tay" lần nữa.
  const coLuotThem = (lichSu ?? []).some((x) => laChuThem(x.doi))
  const aiHoi = [...new Set(v.hoi.map((h) => h.ai).filter(Boolean))]
  const tenSp = [...new Set(v.phepTinh.map((x) => tenGonVtl(x.sp_ten, d.tienTo)))]
  return (
    <>
      <div className="v-cth">
        {ma.length > 0 ? (
          <b className="m">{ma.map((m) => m.code).join(' + ')}</b>
        ) : goiY.length > 0 ? (
          <span className="m l">≈ {goiY.map((m) => m.code).join(', ')}</span>
        ) : null}
        <b className="ten" title={dong.ten}>
          {dong.ten}
        </b>
        <span className="l">{[dong.quyCach, dong.dvt].filter(Boolean).join(' · ')}</span>
        <span className="day" />
        <ThanhRa d={d} dong={dong} />
        <button type="button" className="b bg" onClick={() => d.setChon(null)}>
          Đóng ✕
        </button>
      </div>
      <BaoNgan d={d} />
      <div className="v-ctw">
        <div className="v-ct sua">
          <div>
            <div className="cap">Dòng bảng kê</div>
            <div className="v-f">
              <span className="nh">Vật tư</span>
              <span className="gt">{dong.ten}</span>
              <span className="nh">Quy cách</span>
              <span className={lop('gt', !dong.quyCach && 'z')}>
                {dong.quyCach || '—'}
              </span>
              <span className="nh">ĐM / SP</span>
              <span className="gt">
                <span className={lop('m', dong.dm == null && 'z')}>{dmVtl(dong.dm)}</span>
                {dong.dvt ? ` ${dong.dvt}` : ''}
              </span>
              {dong.khongSo && (
                <>
                  <span className="nh">Không so</span>
                  <span className="gt">{dong.khongSo}</span>
                </>
              )}
              {dong.ghiChu && (
                <>
                  <span className="nh">Ghi chú</span>
                  <span className="gt">{dong.ghiChu}</span>
                </>
              )}
              <span className="nh">Nguồn</span>
              {/* Dòng không đến từ file nào: nói cách nó được tạo ("Thêm tay"). */}
              <span className="gt">{dong.nguon ?? chuNguon(dong.nguonLoai)}</span>
            </div>
          </div>

          <div>
            <div className="cap">
              Mã vật tư <span className="m">{ma.length}</span>
            </div>
            {dong.ma.length === 0 ? (
              <div className="ghi2 sat l">
                Chưa gắn mã nên chưa dò được đơn mua và tồn kho.
              </div>
            ) : (
              <table className="mini dsma xem">
                <thead>
                  <tr>
                    <th>Mã</th>
                    <th className="t">Tên trong danh mục</th>
                    <th className="t">ĐVT</th>
                    <th>Tồn kho</th>
                    <th>Đặt cho lệnh</th>
                  </tr>
                </thead>
                <tbody>
                  {dong.ma.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <span className="m">{(m.goiY ? '≈ ' : '') + m.code}</span>
                      </td>
                      <td className="ten" title={m.ten}>
                        {m.ten}
                        {m.spec && <span className="nhap">cỡ {m.spec}</span>}
                        {m.goiY && <span className="nhap">máy gợi ý</span>}
                      </td>
                      <td>{m.dvt ?? ''}</td>
                      <td className={lop('n', 'm', m.ton === 0 && 'z')}>
                        {soVtl(m.ton)}
                      </td>
                      <td className={lop('n', 'm', m.dat === 0 && 'z')}>
                        {m.dat > 0 ? soVtl(m.dat) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {quyDoi.length > 0 && (
              <div className="ghi2">
                {`Quy đổi: ${quyDoi.join(' · ')}`}
                {dong.quyDoi == null && ' (máy đang tính 1 : 1, chưa ai khai)'}
              </div>
            )}
            {v.soSp > 1 && (
              <div className="ghi2 l">
                {`Dùng chung ${v.soSp} sản phẩm: ${tenSp.join(' · ')}`}
              </div>
            )}
            <div className="cap them">
              Lịch sử sửa{' '}
              <span className="m">{(lichSu?.length ?? 0) + (coLuotThem ? 0 : 1)}</span>
            </div>
            {d.lichSu == null && (
              <div className="ghi2 sat l">Không đọc được nhật ký sửa của dòng này.</div>
            )}
            <table className="mini ls">
              <thead>
                <tr>
                  <th>Lúc</th>
                  <th className="t">Ai</th>
                  <th className="t">Đổi gì</th>
                </tr>
              </thead>
              <tbody>
                {(lichSu ?? []).map((x, i) => (
                  <tr key={`${x.luc}-${i}`}>
                    <td className="m">{gioGonVn(x.luc)}</td>
                    <td>{x.ai ?? '—'}</td>
                    <td className="ten">{x.doi.join(' · ')}</td>
                  </tr>
                ))}
                {!coLuotThem && (
                  <tr>
                    <td className="m">{gioGonVn(dong.taoLuc)}</td>
                    <td>{dong.nguonLoai === 'manual' ? '—' : 'Máy'}</td>
                    <td className="ten">{chuNguon(dong.nguonLoai)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div>
            <div className="cap">
              Số cần của lệnh <span className="m">{d.lenh.code}</span>
            </div>
            <PhepTinh v={v} dong={dong} tienTo={d.tienTo} chiCan />
            {v.hoi.length > 0 && (
              <>
                <div className="cap them">{['Cần hỏi', ...aiHoi].join(' · ')}</div>
                {v.hoi.map((h) => (
                  <div key={h.cau} className="ghi2 sat">
                    {h.cau}
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
