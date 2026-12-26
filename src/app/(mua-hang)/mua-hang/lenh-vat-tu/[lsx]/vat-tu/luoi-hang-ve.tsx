'use client'

import { Fragment } from 'react'
import Link from 'next/link'
import { gioGonVn } from '@/lib/bang-ke-mua-sua'
import { demDongVe, ghiChuMoiNhat, type DongVe, type NhomNcc } from '@/lib/che-do-vat-tu'
import { ngayVtl, soVtl } from '@/lib/vat-tu-theo-lenh'
import { HangRong, ThXep, useCuonToiDongChon } from '../../o-luoi'
import { dvtGon, lop } from '../../vtl.shared'
import { NutHenLai } from './hen-lai'
import { OMa, OTen, RongNguoiMua, useHangVt } from './o-vat-tu'
import type { VatTuCtx } from './useVatTu'

/**
 * LƯỚI chế độ HÀNG VỀ của màn Vật tư (bản rà 8 bước 3, duyệt 25/12/2026:
 * https://claude.ai/artifact/MX2ddoNwuoPuRqWy1Gnraj) — việc của người ĐÔN HÀNG.
 *
 * Mỗi hàng là MỘT vật tư trên MỘT đơn đã gửi còn chưa về đủ; gom theo nhà cung cấp (một
 * cuộc gọi xử lý cả nhóm), nhóm có dòng trễ nhất lên trước, trong nhóm trễ nhiều trước.
 * Cột: Chưa về · Đơn (mở trang đơn) · Ngày đặt · Hẹn về · Trễ (ngày) · Mua (bước 4: người
 * phụ trách đơn) · ghi chú mới nhất của vật tư trong lệnh · nút "Hẹn lại" (bước 5: ghi ngày
 * hẹn mới + lý do ngay tại hàng — `hen-lai.tsx`). Bấm hàng mở trang của vật tư (đủ đơn,
 * phiếu nhập, ghi chú).
 *
 * Chỉ vật tư CÓ SỐ CẦN (bảng kê mua / định mức hồ sơ): đơn của mã ngoài bảng kê xem ở
 * "Đơn mua & lịch về".
 */

const ngayDu = (iso: string) =>
  `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`

const GOI_TRE =
  'Số ngày đã quá ngày hẹn giao. Đơn còn hạn ghi "còn n"; đơn chưa ghi ngày hẹn để trống'
const GOI_GHI = 'Ghi chú mới nhất của Cung ứng cho vật tư này trong lệnh'
const GHI = ' · Chưa về = Đã đặt − Đã về · đơn nháp không tính'

export function LuoiHangVe({ d }: { d: VatTuCtx }) {
  useCuonToiDongChon(d.vua)
  const { dong, nhom } = d.veBay
  const cot = 11
  const tong = d.dongVe.length
  const dem = demDongVe(dong)
  const locPhu = [
    d.q.trim() !== '' && 'ô tìm',
    d.nhom !== '' && 'nhóm',
    d.henLoc === 'tre' && 'đơn trễ hẹn',
    d.henLoc === 'chua_hen' && 'đơn chưa ghi hẹn',
  ].filter(Boolean)
  const th = { xep: d.xepDang, bam: d.bamXep }

  return (
    <div className="v-luoi">
      <table className="v-g to-vt to-ve">
        <colgroup>
          <col style={{ width: 84 }} />
          <col />
          <col style={{ width: 42 }} />
          <col style={{ width: 78 }} />
          <col style={{ width: 110 }} />
          <col style={{ width: 74 }} />
          <col style={{ width: 74 }} />
          <col style={{ width: 88 }} />
          <col style={{ width: 52 }} />
          <col style={{ width: 150 }} />
          <col style={{ width: 62 }} />
        </colgroup>
        <thead>
          <tr>
            <ThXep cot="ma" className="g1" {...th}>
              Mã
            </ThXep>
            <ThXep cot="ten" className="g2" {...th}>
              Vật tư
            </ThXep>
            <th title="Đơn vị mua">ĐVT</th>
            <ThXep
              cot="chua_ve"
              title="Số của đơn này còn chưa về = Đã đặt − Đã về"
              {...th}
            >
              Chưa về
            </ThXep>
            <ThXep cot="don" title="Đơn mua đã gửi — bấm số đơn để mở trang đơn" {...th}>
              Đơn
            </ThXep>
            <ThXep cot="ngay" title="Ngày đặt của đơn" {...th}>
              Ngày đặt
            </ThXep>
            <ThXep cot="hen" title="Ngày hẹn giao ghi trên đơn" {...th}>
              Hẹn về
            </ThXep>
            <ThXep cot="tre" title={GOI_TRE} {...th}>
              Trễ (ngày)
            </ThXep>
            <ThXep cot="mua" title="Người phụ trách đơn" {...th}>
              Mua
            </ThXep>
            <th title={GOI_GHI}>Ghi chú mới nhất</th>
            <th
              className="hl"
              title="Ghi ngày hẹn mới nhà cung cấp vừa báo"
              aria-label="Ghi hẹn lại"
            />
          </tr>
        </thead>
        <tbody>
          {dong.length === 0 && d.mua && tong === 0 && (
            <RongNguoiMua d={d} cot={cot} gi="đơn đang chờ hàng về" />
          )}
          {dong.length === 0 &&
            !(d.mua && tong === 0) &&
            (locPhu.length > 0 ? (
              <HangRong
                cot={cot}
                lyDo={`Không có dòng nào khớp ${locPhu.join(', ')} đang chọn.`}
              >
                <button type="button" className="lk" onClick={d.boLoc}>
                  Bỏ lọc, xem cả {tong} dòng hàng chưa về
                </button>
              </HangRong>
            ) : (
              <HangRong cot={cot} lyDo="Không còn đơn đã gửi nào đang chờ hàng về.">
                <button type="button" className="lk" onClick={() => d.setCheDo('tat')}>
                  Xem tất cả {d.hang.length} vật tư
                </button>
              </HangRong>
            ))}
          {nhom.map((g) => (
            <Fragment key={g.nccDay}>
              <tr className="nh">
                <td colSpan={cot} title={g.nccDay}>
                  <span className="dinh">
                    {g.ncc}
                    <NhomGhi g={g} />
                  </span>
                </td>
              </tr>
              {g.ds.map((r) => (
                <Hang key={r.id} r={r} d={d} />
              ))}
            </Fragment>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={cot}>
              <span className="dinh">
                {dong.length !== tong && `${dong.length} / ${tong} dòng · `}
                <b>{dem.vatTu}</b>
                {' vật tư còn hàng chưa về · '}
                <b>{dem.don}</b>
                {' đơn · '}
                <b className={lop(dem.donTre > 0 && 'do')}>{dem.donTre}</b>
                {' đơn quá hẹn · '}
                <b>{dem.donChuaHen}</b>
                {' đơn chưa ghi hẹn'}
                <span className="ghi">{GHI}</span>
              </span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

/** Dòng phụ của hàng nhóm: số đơn, số dòng, trễ nhất, số đơn chưa ghi hẹn. */
function NhomGhi({ g }: { g: NhomNcc }) {
  return (
    <span className="sl">
      {`${g.soDon} đơn · ${g.ds.length} dòng`}
      {g.treMax > 0 && (
        <>
          {' · trễ nhất '}
          <b className="do">{`${g.treMax} ngày`}</b>
        </>
      )}
      {g.chuaHen > 0 && ` · ${g.chuaHen} đơn chưa ghi hẹn`}
    </span>
  )
}

function Hang({ r, d }: { r: DongVe; d: VatTuCtx }) {
  const { v, don, hen } = r
  const { href, tro, kp, tr } = useHangVt(d, v, r.id)
  const ghi = ghiChuMoiNhat(v)
  const dangHen = d.hl.laDangMo(v.key, don.po_id)

  return (
    <tr
      className={lop('bam', (dangHen || (!d.hl.mo && tro)) && 'dc', kp && 'kp')}
      {...tr}
    >
      <OMa v={v} ten={r.ten} d={d} />
      <OTen v={v} ten={r.ten} quyCach={r.quyCach} href={href} />
      <td className="c" title={v.dvtCan}>
        {dvtGon(v)}
      </td>
      <td
        className="n m k"
        title={`Đơn ${don.po_code}: đặt ${soVtl(don.qty)} · đã về ${soVtl(don.ve)}`}
      >
        {soVtl(r.chuaVe)}
      </td>
      <td className="po m">
        <Link
          className="lk"
          href={`/mua-hang/don/${don.po_id}`}
          title={`Mở đơn ${don.po_code} · ${r.nccDay}`}
        >
          {don.po_code}
        </Link>
      </td>
      <td className="n m" title={don.ngay ? ngayDu(don.ngay) : undefined}>
        {don.ngay ? ngayVtl(don.ngay) : ''}
      </td>
      {hen.loai === 'chua_hen' ? (
        <td className="hv chua_hen" title="Đơn chưa ghi ngày hẹn về">
          chưa hẹn
        </td>
      ) : (
        <td
          className={lop('hv', 'n', 'm', hen.loai === 'tre' && 'tre')}
          title={ngayDu(hen.ngay)}
        >
          {ngayVtl(hen.ngay)}
        </td>
      )}
      {hen.loai === 'tre' ? (
        <td className="n m pd">{hen.soNgay}</td>
      ) : hen.loai === 'con' ? (
        <td className="n z">{hen.soNgay === 0 ? 'hôm nay' : `còn ${hen.soNgay}`}</td>
      ) : (
        <td className="n z" />
      )}
      <td className="nm" title={don.nguoi ? `${don.nguoi} · phụ trách đơn` : undefined}>
        {don.nguoiId ? (d.tenGoi.get(don.nguoiId) ?? don.nguoi) : ''}
      </td>
      <td
        className="gc"
        title={
          ghi
            ? `${ghi.noiDung}\n${[ghi.ai, gioGonVn(ghi.luc)].filter(Boolean).join(' · ')}`
            : undefined
        }
      >
        {ghi?.noiDung}
      </td>
      <td className="hl">
        <NutHenLai h={d.hl} v={v} don={don} ngan />
      </td>
    </tr>
  )
}
