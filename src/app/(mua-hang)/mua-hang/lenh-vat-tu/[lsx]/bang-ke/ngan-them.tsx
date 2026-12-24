'use client'

import { useEffect, useId, useRef } from 'react'
import {
  chuOQuyDoi,
  LY_DO_KHONG_SO,
  tenDvtMua,
  TRUONG_RONG,
  type OKey,
} from '@/lib/bang-ke-mua-sua'
import { dmVtl, soVtl, tenGonVtl, tinhCanVtl } from '@/lib/vat-tu-theo-lenh'
import { lop } from '../../vtl.shared'
import { CotDong, CotMa, type ViecO } from './cot-dong'
import { BAO_THEM, type BangKeCtx } from './useBangKe'

/**
 * NGĂN THÊM VẬT TƯ của trang BẢNG KÊ MUA — bước 3 của bản vẽ 4
 * (https://claude.ai/artifact/YCSJMgNZsrT3TeKCmXfFbg, khung F5). Mở bằng nút "+ Thêm vật
 * tư" trên thanh lọc của tờ sản phẩm; cùng chỗ, cùng ba cột với ngăn sửa (`ngan-sua`) nên
 * người đã quen sửa một dòng thì thêm một dòng không phải học lại:
 *
 *   Dòng bảng kê (thêm ô Nhóm) · Mã vật tư · Số cần của lệnh
 *
 * Điều kiện lưu: có nhóm, tên, ĐVT (luật của bản vẽ), và không trùng tên + quy cách với
 * dòng đã có của sản phẩm. Còn thiếu thì nút Lưu khoá và câu "Còn thiếu: …" ngay dưới
 * thanh bấm được, nhảy tới ô thiếu. Dòng mới ghi nguồn "Thêm tay"; lùi lại bằng Xoá dòng.
 * Luật đọc ô ở `lib/bang-ke-mua-sua` (cùng `docODong` với ngăn sửa) — file này chỉ bày.
 *
 * Ô Nhóm khoá các nhóm mà định mức hồ sơ của sản phẩm đang lo (24/12/2026): mỗi loại vật
 * tư một nguồn, mở loại đó trong bảng kê là số cần từ hồ sơ biến mất. Lối sửa loại đó ở
 * dải sản phẩm ("Theo định mức hồ sơ: … ›"); máy chủ chặn lại bằng cùng luật.
 */
export function NganThem({ d }: { d: BangKeCtx }) {
  const khung = useRef<HTMLDivElement>(null)
  const uid = useId()
  // Vừa mở ngăn: con trỏ vào ô Vật tư, một lần.
  useEffect(() => {
    khung.current?.querySelector<HTMLElement>('[data-o="ten"]')?.focus()
  }, [])

  const n = d.themDang
  const sp = d.spDang
  const doc = d.docThem
  if (!n || !sp || !doc) return null

  const s = doc.sau
  const luuDuoc = d.chanThem.length === 0
  const viec: ViecO = {
    o: n.o,
    doi: {},
    // "Còn thiếu" lúc chưa gõ là lời nhắc (vàng), chưa phải lỗi: ô không viền đỏ.
    saiO: d.chanThemBay && !d.chanThemBay.nhe ? d.chanThemBay.o : null,
    datO: d.datOThem,
    roiO: d.roiOThem,
  }
  const toi = (k: OKey) =>
    khung.current?.querySelector<HTMLElement>(`[data-o="${k}"]`)?.focus()
  const bamLuu = () => {
    void d.luuThem()
    if (d.chanThem.length > 0) toi(d.chanThem[0].o)
  }
  // Số cần của dòng sắp thêm ở lệnh đang mở — cùng hàm với số trên màn Theo dõi.
  const tinh = tinhCanVtl([
    {
      sl: sp.sl,
      dm: s.dm,
      quyDoi: s.quyDoi?.so ?? null,
      dvtMua: s.quyDoi?.dvtMua ?? null,
      khongSo: s.khongSo != null,
      lyDo: s.khongSo,
    },
  ])
  const chuCan = s.dm == null ? '—' : s.khongSo != null ? 'không so' : soVtl(tinh.can[0])
  const bao = d.bao?.id === BAO_THEM ? d.bao : null

  return (
    <>
      <div className="v-cth">
        <b>Thêm vật tư</b>
        <span className="l" title={sp.ten}>
          {tenGonVtl(sp.ten, d.tienTo)}
        </span>
        <span className="day" />
        <label className="tk">
          <input
            type="checkbox"
            checked={n.daRa}
            onChange={(e) => d.datDaRaThem(e.target.checked)}
          />
          Đã rà
        </label>
        <button
          type="button"
          className={lop('b', luuDuoc ? 'chinh' : 'khoa')}
          aria-disabled={!luuDuoc || undefined}
          disabled={d.ban}
          onClick={bamLuu}
        >
          Lưu
        </button>
        <button type="button" className="b" disabled={d.ban} onClick={d.huyThem}>
          Huỷ
        </button>
      </div>
      {bao ? (
        <div className={lop('v-chan', bao.kieu === 'nhe' && 'nhe')} role="alert">
          <span>{bao.chu}</span>
        </div>
      ) : (
        d.chanThemBay && (
          <div className={lop('v-chan', d.chanThemBay.nhe && 'nhe')} role="alert">
            <button type="button" className="lk" onClick={() => toi(d.chanThemBay!.o)}>
              {d.chanThemBay.chu}
            </button>
          </div>
        )
      )}
      <div className="v-ctw">
        <div className="v-ct sua" ref={khung}>
          <CotDong
            uid={uid}
            viec={viec}
            dsLyDo={LY_DO_KHONG_SO}
            dau={
              <>
                <label htmlFor={`${uid}nhom`}>Nhóm</label>
                <select
                  id={`${uid}nhom`}
                  className="sel"
                  value={n.nhom}
                  onChange={(e) => d.datNhomThem(e.target.value)}
                >
                  {d.dsNhomThem.map((x) => {
                    // Loại định mức hồ sơ đang lo: không mở trong bảng kê (một loại một nguồn).
                    const khoa = d.nhomKhoa.has(x)
                    return (
                      <option key={x} value={x} disabled={khoa}>
                        {khoa ? `${x} · theo định mức hồ sơ` : x}
                      </option>
                    )
                  })}
                </select>
              </>
            }
            chan={
              <div className="v-fc">
                <span className="l">
                  {'Áp cho '}
                  <span className="m">{sp.code}</span>
                  {' ở mọi lệnh'}
                </span>
              </div>
            }
          />
          <CotMa
            uid={uid}
            viec={viec}
            ma={d.maThem}
            goiY={new Set<string>()}
            dat={d.datTheoMa}
            qd={d.oQdThem}
            chuQd={chuOQuyDoi(n.o, TRUONG_RONG)}
            onGan={d.ganMaThem}
            onBo={d.boMaThem}
          />
          <div>
            <div className="cap">
              Số cần của lệnh <span className="m">{d.lenh.code}</span>
            </div>
            <table className="kv">
              <tbody>
                <tr>
                  <td>Cần</td>
                  <td className="l m">
                    {soVtl(sp.sl)} × {s.dm == null ? '—' : dmVtl(s.dm)}
                  </td>
                  <td className="n m">{chuCan}</td>
                </tr>
                {tinh.tong != null && tinh.quyDoi != null && (
                  <tr>
                    <td>Đổi ra {tenDvtMua(tinh.dvtMua)}</td>
                    <td className="l m">÷ {soVtl(tinh.quyDoi)}, tròn lên</td>
                    <td className="n m">{soVtl(tinh.tong)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  )
}
