'use client'

import Link from 'next/link'
import { NGAY_LAU, ngayODiem } from '@/lib/gia-cong-so'
import {
  chuTinhTrang,
  cx,
  daRoi,
  dm,
  fmt,
  khoangChu,
  type DongSo,
  type SoPayload,
  type TabSo,
} from './gia-cong.shared'
import { TenDiem, tenDuTheoId } from './ten-diem'

/**
 * Lưới sổ gia công (Màn 1): gom theo điểm, dính đầu / chân. Đơn vị là của phương án
 * (cụm, hoặc bộ khi cả SP) — chân bảng cộng "ở điểm" kèm câu nói không cộng khác
 * đơn vị có nghĩa gì. UX vòng 1 U3 (bản vẽ X4XzD4mFanXSSnZUo61DKR): cột "Ở điểm từ" +
 * "Ngày" (vàng từ NGAY_LAU ngày, cùng mốc tab "Lâu chưa nhận"), mã · cụm một cột, số 0
 * đọc được (không mờ như ô trống), tên điểm gọn kèm nhãn cá nhân / công ty.
 */
export function BangSo({
  data,
  rows,
  tab,
  ghiHref,
}: {
  data: SoPayload
  rows: DongSo[]
  tab: TabSo
  ghiHref: (loai: string) => string
}) {
  const du = tenDuTheoId(data.diem)
  const nhom = new Map<string, DongSo[]>()
  for (const r of rows) {
    const a = nhom.get(r.supplier_id) ?? []
    a.push(r)
    nhom.set(r.supplier_id, a)
  }
  const ds = [...nhom.values()].sort(
    (a, b) =>
      b.reduce((s, r) => s + Math.max(0, r.so.o_diem), 0) -
      a.reduce((s, r) => s + Math.max(0, r.so.o_diem), 0),
  )
  const oDiem = rows.reduce((a, r) => a + Math.max(0, r.so.o_diem), 0)

  return (
    <div className="sx-grid">
      <table className="sx-tb gc-so" style={{ minWidth: 960 }}>
        <colgroup>
          <col style={{ width: 150 }} />
          <col />
          <col style={{ width: 150 }} />
          <col style={{ width: 76 }} />
          <col style={{ width: 96 }} />
          <col style={{ width: 72 }} />
          <col style={{ width: 86 }} />
          <col style={{ width: 58 }} />
          <col style={{ width: 170 }} />
        </colgroup>
        <thead>
          <tr>
            <th>Lệnh</th>
            <th>Mã · cụm</th>
            <th>Khoảng</th>
            <th className="r">Đã giao</th>
            <th className="r" title="Đạt + lỗi về + trả nguyên + chuyển đi">
              Đã rời điểm
            </th>
            <th className="r">Ở điểm</th>
            <th title="Ngày của lượt giao sớm nhất còn hàng nằm ở điểm (vào trước ra trước)">
              Ở điểm từ
            </th>
            <th
              className="r"
              title={`Số ngày hàng nằm ở điểm — vàng từ ${NGAY_LAU} ngày`}
            >
              Ngày
            </th>
            <th>Tình trạng</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={9} className="mut o-rong">
                {data.rows.length === 0 ? (
                  <>
                    <b>Chưa có phiếu gia công nào.</b> Hàng đi ngoài ghi ở đây từ lần giao
                    đầu — chưa có phương án cũng ghi được, lưu là tự tạo phương án.{' '}
                    {data.can_edit && (
                      <Link className="lnk" href={ghiHref('giao')}>
                        Ghi giao đi ›
                      </Link>
                    )}
                  </>
                ) : tab === 'lau' ? (
                  <>
                    <b>Không khoản nào để quá 14 ngày chưa nhận.</b> Các điểm đang trả
                    hàng đều.
                  </>
                ) : tab === 'lech' ? (
                  <>
                    <b>Không khoản nào rời điểm vượt số giao.</b>
                  </>
                ) : (
                  <>
                    <b>Không có khoản nào trong tab / bộ lọc này.</b> Chọn &ldquo;tất
                    cả&rdquo; ở ô Điểm, Lệnh hoặc sang tab Tất cả.
                  </>
                )}
              </td>
            </tr>
          )}
          {ds.map((list) => {
            const o = list.reduce((s, r) => s + Math.max(0, r.so.o_diem), 0)
            const id = list[0].supplier_id
            return [
              <tr key={`g-${id}`} className="gc-g">
                <td colSpan={9}>
                  <TenDiem ten={list[0].supplier_name} du={du(id)} dam />
                  <span className="mut">
                    {' '}
                    · {list.length} khoản · ở điểm <span className="num">{fmt(o)}</span>
                  </span>
                  {data.can_edit && (
                    <span className="gc-g-a">
                      <Link
                        className="lnk"
                        href={`/thongke/gia-cong/ghi?loai=giao&diem=${id}`}
                      >
                        Giao ›
                      </Link>
                      <Link
                        className="lnk"
                        href={`/thongke/gia-cong/ghi?loai=nhan&diem=${id}`}
                      >
                        Nhận ›
                      </Link>
                    </span>
                  )}
                </td>
              </tr>,
              ...list.map((r) => <Hang key={r.id} r={r} data={data} />),
            ]
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={6}>
              {rows.length} khoản · {ds.length} điểm{' '}
              <span className="mut">
                · cụm và bộ là hai đơn vị — tổng chỉ để ước lượng hàng đang ngoài xưởng
              </span>
            </td>
            <td className="r num">{fmt(oDiem)}</td>
            <td colSpan={2}></td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

/** Số 0 đọc được (xám), không mờ như ô trống "—" (UX vòng 1 U3). */
const so0 = (n: number) => (n ? fmt(n) : <span className="mut">0</span>)

function Hang({ r, data }: { r: DongSo; data: SoPayload }) {
  const tt = chuTinhTrang(r)
  const ngay = ngayODiem(r.so, data.today)
  return (
    <tr className={cx('d', r.tinh_trang === 'lech' && 'gc-bad')}>
      <td>
        <Link
          className="lnk ma"
          href={`/thongke/lsx/${r.production_order_id}?tab=lam_ngoai`}
          title={`${r.lsx_code} — tab Làm ngoài của lệnh`}
        >
          {r.lsx_code}
        </Link>
      </td>
      <td>
        <span className="ma">{r.product_code}</span> · {r.cluster_name ?? 'Cả SP'}
        {r.auto_created && (
          <span className="pill m" title="Phương án do lượt ghi phiếu tự tạo (Q2)">
            tự tạo
          </span>
        )}
      </td>
      <td>
        <span className="gc-ck">{khoangChu(data.stages, r.stage_from, r.stage_to)}</span>
      </td>
      <td className="r num">{so0(r.so.giao)}</td>
      <td className="r num">{so0(daRoi(r))}</td>
      <td className={cx('r num b', r.so.o_diem < 0 && 'stop')}>{so0(r.so.o_diem)}</td>
      <td className="num">{dm(r.so.o_diem_tu) || <span className="empty">—</span>}</td>
      <td className={cx('r num', ngay != null && ngay >= NGAY_LAU && 'warn b')}>
        {ngay == null ? <span className="empty">—</span> : ngay}
      </td>
      <td className={tt.tone}>{tt.txt}</td>
    </tr>
  )
}
