'use client'

import Link from 'next/link'
import { gioGonVn } from '@/lib/bang-ke-mua-sua'
import { muaGanNhat, nccGanNhatDon } from '@/lib/che-do-vat-tu'
import { nguoiMuaCua } from '@/lib/nguoi-mua-vat-tu'
import { fmtMoney } from '@/lib/po-line'
import { GHI_TOI_DA } from '@/lib/vat-tu-ghi-lenh'
import { dvtGon } from '../../../vtl.shared'
import type { MotVatTuProps } from './MotVatTuScreen'
import type { GhiLenhCtx } from './useGhiLenh'

/**
 * CỘT PHẢI của tab Tổng quan trên trang Một vật tư (bản rà 8 bước 7, duyệt 25/12/2026:
 * https://claude.ai/artifact/MX2ddoNwuoPuRqWy1Gnraj) — bốn ô thông tin, mỗi ô ngăn nhau
 * bằng một vạch mảnh, không thẻ nổi:
 *   · Ghi chú của lệnh: ô gõ + ba ghi chú mới nhất (đủ danh sách ở tab Ghi chú);
 *   · Nhà cung cấp của đơn gần nhất: điện thoại, người liên hệ — gọi đôn hàng không phải
 *     mở hồ sơ;
 *   · Mua gần nhất: đơn giá, ngày, số đơn — trong lệnh này;
 *   · Người mua: người phụ trách đơn gần nhất.
 * Chỉ bày thứ đang có: không có đơn nào thì ô nói vậy, không để trống.
 *
 * Khác bản vẽ: không có lối "Tra giá ›" — trang Tra giá chưa nhận sẵn vật tư, bấm sang là
 * trang trống.
 */

const ngayDu = (iso: string) =>
  iso.length >= 10 ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso

const GOI_Y = 'Nhà cung cấp hẹn gì, vì sao chưa đặt…'
const CHUA_DON = 'Lệnh này chưa có đơn nào cho vật tư.'

export function OThongTin({
  p,
  g,
  moGhiChu,
}: {
  p: MotVatTuProps
  g: GhiLenhCtx
  /** Chuyển sang tab Ghi chú (đủ danh sách, xoá, ghi chú trên bảng kê). */
  moGhiChu: () => void
}) {
  const { v, lenh } = p
  const dv = dvtGon(v)
  const ghi = v.ghiLenh.filter((x) => x.loai === 'note')
  const loi = g.loi?.o === 'ghi' ? g.loi.chu : null
  const donNcc = nccGanNhatDon(v)
  const ncc = p.ncc
  const gan = muaGanNhat(v)
  const mua = nguoiMuaCua(v)
  const nhieu = new Set(v.don.map((d) => (d.ncc ?? '').trim()).filter(Boolean)).size

  return (
    <aside className="v-tt" aria-label="Thông tin để đặt và đôn hàng">
      <section className="tt-o">
        <div className="cap">
          {`Ghi chú của lệnh ${lenh.code} `}
          <span className="m">{ghi.length}</span>
        </div>
        {p.duocSua && (
          <form
            className="gl-nhap"
            onSubmit={(e) => {
              e.preventDefault()
              void g.themGhiChu()
            }}
          >
            <textarea
              className="o ta"
              rows={2}
              value={g.ghi}
              maxLength={GHI_TOI_DA}
              placeholder={GOI_Y}
              aria-label={`Ghi chú mới cho vật tư này trong lệnh ${lenh.code}`}
              aria-invalid={loi ? true : undefined}
              aria-describedby={loi ? 'vtl-loi-gn' : undefined}
              onChange={(e) => g.setGhi(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault()
                  void g.themGhiChu()
                }
              }}
            />
            <button type="submit" className="b" disabled={g.ban} title="Ctrl + Enter">
              Ghi
            </button>
          </form>
        )}
        {loi && (
          <div id="vtl-loi-gn" className="gl-loi" role="alert">
            {loi}
          </div>
        )}
        {ghi.length === 0 ? (
          <div className="tt-rong">Chưa có ghi chú nào.</div>
        ) : (
          <ul className="tt-ghi">
            {ghi.slice(0, 3).map((x) => (
              <li key={x.id}>
                <span className="nd">{x.noiDung}</span>
                <span className="ai">
                  {[x.ai, gioGonVn(x.luc)].filter(Boolean).join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        )}
        {ghi.length > 3 && (
          <button type="button" className="lk" onClick={moGhiChu}>
            {`Xem cả ${ghi.length} ghi chú ›`}
          </button>
        )}
      </section>

      <section className="tt-o">
        <div className="cap">Nhà cung cấp</div>
        {!donNcc ? (
          <div className="tt-rong">{CHUA_DON}</div>
        ) : (
          <>
            <div className="tt-ten" title={donNcc.ncc ?? undefined}>
              {ncc?.ten || donNcc.ncc}
            </div>
            <dl className="tt-dl">
              {ncc?.dienThoai && (
                <>
                  <dt>Điện thoại</dt>
                  <dd>
                    <a className="m" href={`tel:${ncc.dienThoai.replace(/[^\d+]/g, '')}`}>
                      {ncc.dienThoai}
                    </a>
                  </dd>
                </>
              )}
              {(ncc?.lienHe || ncc?.dtLienHe) && (
                <>
                  <dt>Liên hệ</dt>
                  <dd>
                    {ncc.lienHe}
                    {ncc.lienHe && ncc.dtLienHe ? ' · ' : ''}
                    {ncc.dtLienHe && (
                      <a
                        className="m"
                        href={`tel:${ncc.dtLienHe.replace(/[^\d+]/g, '')}`}
                      >
                        {ncc.dtLienHe}
                      </a>
                    )}
                  </dd>
                </>
              )}
              <dt>Theo đơn</dt>
              <dd>
                <Link className="m" href={`/mua-hang/don/${donNcc.po_id}`}>
                  {donNcc.po_code}
                </Link>
                {donNcc.nhap ? ' · nháp' : ''}
              </dd>
            </dl>
            {ncc && !ncc.dienThoai && !ncc.lienHe && !ncc.dtLienHe && (
              <div className="tt-rong">Hồ sơ chưa ghi điện thoại, người liên hệ.</div>
            )}
            {nhieu > 1 && (
              <div className="tt-rong">{`Vật tư này đặt ở ${nhieu} nhà cung cấp — xem bảng Đơn mua.`}</div>
            )}
            {ncc && (
              <Link className="lk" href={`/mua-hang/ncc/${ncc.id}`}>
                Hồ sơ nhà cung cấp ›
              </Link>
            )}
          </>
        )}
      </section>

      <section className="tt-o">
        <div className="cap">Mua gần nhất cho lệnh này</div>
        {gan ? (
          <dl className="tt-dl">
            <dt>Đơn giá</dt>
            <dd>
              <b className="m">{fmtMoney(gan.gia ?? 0)}</b>
              {` / ${dv}`}
            </dd>
            <dt>Ngày đặt</dt>
            <dd className="m">{ngayDu(gan.ngay)}</dd>
            <dt>Đơn</dt>
            <dd>
              <Link className="m" href={`/mua-hang/don/${gan.po_id}`}>
                {gan.po_code}
              </Link>
            </dd>
          </dl>
        ) : (
          <div className="tt-rong">
            {v.don.some((d) => !d.nhap)
              ? 'Đơn đã gửi ghi nhiều giá hoặc chưa ghi giá — xem trên đơn.'
              : 'Chưa có đơn đã gửi nào.'}
          </div>
        )}
      </section>

      <section className="tt-o">
        <div className="cap">Người mua</div>
        {mua ? (
          <div>
            {mua.ten}
            <span className="tt-phu"> · phụ trách đơn gần nhất</span>
          </div>
        ) : (
          <div className="tt-rong">
            Chưa ai — vật tư chưa có đơn nào ghi người phụ trách.
          </div>
        )}
      </section>
    </aside>
  )
}
