'use client'

import Link from 'next/link'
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

/**
 * Lưới sổ gia công (Màn 1): gom theo điểm, dính đầu / chân. Đơn vị là của phương án
 * (cụm, hoặc bộ khi cả SP) — chân bảng cộng "ở điểm" kèm câu nói không cộng khác
 * đơn vị có nghĩa gì.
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
          <col style={{ width: 120 }} />
          <col style={{ width: 130 }} />
          <col />
          <col style={{ width: 150 }} />
          <col style={{ width: 80 }} />
          <col style={{ width: 104 }} />
          <col style={{ width: 80 }} />
          <col style={{ width: 92 }} />
          <col style={{ width: 160 }} />
        </colgroup>
        <thead>
          <tr>
            <th>Lệnh</th>
            <th>Mã SP</th>
            <th>Cụm / SP</th>
            <th>Khoảng</th>
            <th className="r">Đã giao</th>
            <th className="r" title="Đạt + lỗi về + chuyển đi">
              Đã rời điểm
            </th>
            <th className="r">Ở điểm</th>
            <th>Nhận cuối</th>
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
                  <b>{list[0].supplier_name}</b>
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

function Hang({ r, data }: { r: DongSo; data: SoPayload }) {
  const tt = chuTinhTrang(r)
  return (
    <tr className={cx('d', r.tinh_trang === 'lech' && 'gc-bad')}>
      <td>
        <Link
          className="lnk ma"
          href={`/thongke/lsx/${r.production_order_id}?tab=lam_ngoai`}
          title="Tab Làm ngoài của lệnh"
        >
          {r.lsx_code}
        </Link>
      </td>
      <td className="ma">{r.product_code}</td>
      <td>
        {r.cluster_name ?? 'Cả SP'}
        {r.auto_created && (
          <span className="pill m" title="Phương án do lượt ghi phiếu tự tạo (Q2)">
            tự tạo
          </span>
        )}
      </td>
      <td>
        <span className="gc-ck">{khoangChu(data.stages, r.stage_from, r.stage_to)}</span>
      </td>
      <td className="r num">
        {r.so.giao ? fmt(r.so.giao) : <span className="empty">0</span>}
      </td>
      <td className="r num">
        {daRoi(r) ? fmt(daRoi(r)) : <span className="empty">0</span>}
      </td>
      <td className={cx('r num b', r.so.o_diem < 0 && 'stop')}>
        {r.so.o_diem ? fmt(r.so.o_diem) : <span className="empty">0</span>}
      </td>
      <td className="num">
        {dm(r.so.lan_nhan_cuoi) || <span className="empty">—</span>}
      </td>
      <td className={tt.tone}>{tt.txt}</td>
    </tr>
  )
}
