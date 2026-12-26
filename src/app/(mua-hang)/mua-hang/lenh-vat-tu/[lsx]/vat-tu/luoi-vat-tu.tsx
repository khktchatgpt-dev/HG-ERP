'use client'

import { Fragment } from 'react'
import type { DemNhom } from '@/lib/tong-quan-vat-tu'
import { chuaVeVtl, chuHenVe, henVeVtl, type HangVt } from '@/lib/vat-tu-san-pham'
import { conPhaiDat, dmVtl, ngayVtl, soVtl, VTL_LOC_LABEL } from '@/lib/vat-tu-theo-lenh'
import { HangRong, ThXep, TrangThai, useCuonToiDongChon } from '../../o-luoi'
import { dvtGon, lop } from '../../vtl.shared'
import {
  OChon,
  OChuaDat,
  ODat,
  OMa,
  OTen,
  OTon,
  RongNguoiMua,
  useHangVt,
} from './o-vat-tu'
import type { VatTuCtx } from './useVatTu'

/**
 * LƯỚI chế độ TẤT CẢ và GẮN MÃ của màn VẬT TƯ (bản vẽ 7 màn ②, duyệt 25/12/2026; hai chế
 * độ Cần đặt, Hàng về có lưới riêng — `luoi-can-dat`, `luoi-hang-ve`, bản rà 8 bước 3) —
 * mỗi vật tư MỘT hàng, không còn hàng cha / con. Tờ sản phẩm có hai cột của riêng sản phẩm (định mức, cần), rồi
 * năm cột của cả lệnh: Cần · Đã đặt · Chưa đặt · Đã về · Chưa về — đơn mua đặt cho cả
 * lệnh nên số đặt, số về không chia cho từng sản phẩm.
 *
 * Bấm hàng (hay Enter trên tên) mở TRANG của vật tư đó — đơn mua và phiếu nhập nằm ở
 * trang ấy, không bày ở đây.
 *
 * Hàng CHƯA CÓ MÃ: ô Mã là nút "Gắn mã" (bản rà 8 bước 2) với người soạn được đơn mua —
 * mở dải gắn mã dưới thanh lọc (`gan-ma.tsx`), hàng đang gắn được tô. Vật tư lấy số cần
 * từ định mức hồ sơ thì không có nút: mã của nó khai ở hồ sơ sản phẩm.
 *
 * Bấm TIÊU ĐỀ CỘT để xếp (bản rà 8 bước 3): đang xếp theo một cột thì lưới PHẲNG, bỏ hàng
 * nhóm; bấm tới lần thứ ba là về thứ tự của tờ (gom theo nhóm, việc phải làm trước).
 *
 * Khác bản vẽ: nhóm là HÀNG ngăn (không phải cột "Nhóm") — bớt 64px ngang, và hàng nhóm
 * mang đúng con số của ô (sản phẩm × nhóm) trên màn Tổng quan — còn phải đặt và chưa gắn
 * mã đếm riêng (bản rà 8 bước 1). Cột Tồn kho đứng cuối:
 * ở khổ 1280 có menu, lưới dừng sau cột Tình trạng, tồn kho (chỉ để tham khảo) cuộn mới thấy.
 */

const ngayDu = (iso: string) =>
  `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`

const ghiNhom = (c: DemNhom | undefined) =>
  c
    ? [
        `${c.n} vật tư`,
        c.phaiDat ? `${c.phaiDat} còn phải đặt` : '',
        c.chuaMa ? `${c.chuaMa} chưa gắn mã` : '',
        c.choVe ? `${c.choVe} chờ về` : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : ''

export function LuoiVatTu({ d }: { d: VatTuCtx }) {
  useCuonToiDongChon(d.vua)
  const laSp = d.laSp
  const coTick = d.duocSua
  // Số cột: [chọn] · Mã · Vật tư · ĐVT · [ĐM/SP · Cần] · 5 cột cả lệnh · Hẹn về · Tình trạng · Tồn kho
  const cot = (coTick ? 1 : 0) + 3 + (laSp ? 2 : 0) + 5 + 3
  const hien = d.loc.map((h) => h.v.key)
  const chonHet = hien.length > 0 && hien.every((k) => d.tick.has(k))
  const tong = d.hang.length
  /** Các ô lọc phụ đang bật — nói đúng tên khi lưới rỗng. */
  const locPhu = [
    d.q.trim() !== '' && 'ô tìm',
    d.viec != null && 'việc',
    d.nhom !== '' && 'nhóm',
    d.tre && 'trễ hẹn',
  ].filter(Boolean)
  // Cùng vị từ với ô lọc "Còn phải đặt": vật tư đã đánh dấu không phải đặt hay chưa gắn mã
  // không tính — chưa gắn mã đếm riêng, cùng số với ô lọc "Chưa gắn mã".
  const soPhaiDat = d.loc.filter((h) => conPhaiDat(h.v.tt)).length
  const soChuaMa = d.loc.filter((h) => h.v.tt === 'chua_ma').length
  const th = { xep: d.xepDang, bam: d.bamXep }

  return (
    <div className="v-luoi">
      <table className={lop('v-g', 'to-vt', coTick && 'co-ra', laSp ? 'sp' : 'lenh')}>
        <colgroup>
          {coTick && <col className="cck" style={{ width: 24 }} />}
          <col style={{ width: 84 }} />
          <col />
          <col style={{ width: 42 }} />
          {laSp && <col style={{ width: 56 }} />}
          {laSp && <col style={{ width: 70 }} />}
          <col style={{ width: 74 }} />
          <col style={{ width: 72 }} />
          <col style={{ width: 72 }} />
          <col style={{ width: 72 }} />
          <col style={{ width: 70 }} />
          <col style={{ width: 124 }} />
          {/* 106px: vừa "Chưa gắn mã" (97px chữ + chấm). Bề rộng tối thiểu của lưới không đổi —
              10px thêm lấy từ cột Vật tư, để cột Tình trạng vẫn trọn trong khung 1280 có menu. */}
          <col style={{ width: 106 }} />
          <col style={{ width: 66 }} />
        </colgroup>
        <thead>
          <tr className="gh">
            {coTick && (
              <th className="rs g0" rowSpan={2}>
                <input
                  type="checkbox"
                  className="ck"
                  checked={chonHet}
                  disabled={hien.length === 0}
                  onChange={d.tickTatCa}
                  aria-label={`Chọn cả ${hien.length} dòng đang bày`}
                  title={`Chọn cả ${hien.length} dòng đang bày`}
                />
              </th>
            )}
            <ThXep cot="ma" className="rs g1" rowSpan={2} {...th}>
              Mã
            </ThXep>
            <ThXep cot="ten" className="rs g2" rowSpan={2} {...th}>
              Vật tư
            </ThXep>
            <th className="rs" rowSpan={2}>
              ĐVT
            </th>
            {laSp && (
              <th colSpan={2} title={d.spDang?.ten}>
                Sản phẩm này
              </th>
            )}
            <th colSpan={5}>Cả lệnh</th>
            <ThXep
              cot="hen"
              className="rs"
              rowSpan={2}
              title="Ngày hẹn sớm nhất của các đơn đã gửi còn chưa về đủ"
              {...th}
            >
              Hẹn về
            </ThXep>
            <ThXep cot="tt" className="rs" rowSpan={2} {...th}>
              Tình trạng
            </ThXep>
            <ThXep
              cot="ton"
              className="rs"
              rowSpan={2}
              title="Tồn kho của mã ở mọi lệnh — chỉ để tham khảo, không trừ vào số chưa đặt"
              {...th}
            >
              Tồn kho
            </ThXep>
          </tr>
          <tr>
            {laSp && <th title="Định mức cho một sản phẩm">ĐM/SP</th>}
            {laSp && (
              <th className="vg" title="Số sản phẩm phải làm × định mức">
                Cần
              </th>
            )}
            <ThXep
              cot="can"
              title="Cộng mọi sản phẩm của lệnh, đã đổi ra đơn vị mua"
              {...th}
            >
              Cần
            </ThXep>
            <ThXep cot="dat" title="Trên các đơn đã gửi — đơn nháp không tính" {...th}>
              Đã đặt
            </ThXep>
            <ThXep cot="con" title="Cần − Đã đặt" {...th}>
              Chưa đặt
            </ThXep>
            <ThXep cot="ve" title="Số đã nhập kho theo các đơn đã đặt" {...th}>
              Đã về
            </ThXep>
            <ThXep cot="chua_ve" className="vg" title="Đã đặt − Đã về" {...th}>
              Chưa về
            </ThXep>
          </tr>
        </thead>
        <tbody>
          {d.loc.length === 0 && d.mua && locPhu.length === 0 && tong === 0 && (
            <RongNguoiMua d={d} cot={cot} />
          )}
          {d.loc.length === 0 &&
            !(d.mua && locPhu.length === 0 && tong === 0) &&
            (locPhu.length > 0 ? (
              <HangRong
                cot={cot}
                lyDo={`Không có vật tư nào khớp ${locPhu.join(', ')} đang chọn.`}
              >
                <button type="button" className="lk" onClick={d.boLoc}>
                  Bỏ lọc, xem cả {tong} vật tư
                </button>
              </HangRong>
            ) : (
              <HangRong
                cot={cot}
                lyDo={
                  d.xem === 'tat_ca'
                    ? 'Chưa có vật tư nào.'
                    : `Không có vật tư nào ở ô “${VTL_LOC_LABEL[d.xem]}”.`
                }
              >
                <button type="button" className="lk" onClick={() => d.setXem('tat_ca')}>
                  Xem tất cả {tong} vật tư
                </button>
              </HangRong>
            ))}
          {d.phang && d.loc.map((h) => <Hang key={h.id} h={h} d={d} />)}
          {(d.phang ? [] : d.nhomLoc).map(([ten, ds]) => (
            <Fragment key={ten}>
              <tr className="nh">
                <td colSpan={cot}>
                  <span className="dinh">
                    {ten}
                    <span className="sl">{ghiNhom(d.demNhom.get(ten))}</span>
                  </span>
                </td>
              </tr>
              {ds.map((h) => (
                <Hang key={h.id} h={h} d={d} />
              ))}
            </Fragment>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={cot}>
              <span className="dinh">
                <b>{d.loc.length}</b>
                {d.loc.length !== tong && ` / ${tong}`}
                {' vật tư · '}
                <b>{soPhaiDat}</b>
                {' còn phải đặt'}
                {soChuaMa > 0 && (
                  <>
                    {' · '}
                    <b>{soChuaMa}</b>
                    {' chưa gắn mã'}
                  </>
                )}
                {d.chon.length > 0 && (
                  <>
                    {' · đã chọn '}
                    <b>{d.chon.length}</b>
                  </>
                )}
                <span className="ghi">
                  {
                    ' · không cộng dọc vì khác đơn vị · Chưa đặt = Cần − Đã đặt · Chưa về = Đã đặt − Đã về'
                  }
                </span>
              </span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

function Hang({ h, d }: { h: HangVt; d: VatTuCtx }) {
  const { v, r } = h
  const { href, tro, kp, tr } = useHangVt(d, v, h.id)
  const ten = r?.ten ?? v.ten
  const dv = dvtGon(v)
  const hen = henVeVtl(v, d.homNay)
  const chuaVe = chuaVeVtl(v)

  return (
    <tr
      className={lop('bam', tro && 'dc', kp && 'kp', d.tick.has(v.key) && 'tk')}
      {...tr}
    >
      {d.duocSua && <OChon v={v} ten={ten} d={d} />}
      <OMa v={v} ten={ten} d={d} />
      <OTen v={v} ten={ten} quyCach={r?.quyCach ?? null} href={href} />
      <td className="c" title={r?.dvt ?? v.dvtCan}>
        {r ? r.dvt : dv}
      </td>
      {r && <td className={lop('n', 'm', r.dm == null && 'z')}>{dmVtl(r.dm)}</td>}
      {r && (
        <td className={lop('n', 'm', 'vg', r.canSp == null && 'z')}>{soVtl(r.canSp)}</td>
      )}
      <td
        className={lop('n', 'm', 'k', v.can == null && 'z')}
        title={
          v.khongSo ??
          (v.quyDoi != null
            ? `1 ${dv} = ${soVtl(v.quyDoi)} ${v.dvt} · cần ${soVtl(v.tongGoc)} ${v.dvt}`
            : undefined)
        }
      >
        {soVtl(v.can)}
        {v.can != null && r && v.quyDoi != null && <span className="dv">{dv}</span>}
      </td>
      <ODat v={v} />
      <OChuaDat v={v} />
      {v.ve > 0 ? <td className="n m">{soVtl(v.ve)}</td> : <td className="n m z">—</td>}
      <td className="n m vg">{chuaVe > 0 ? soVtl(chuaVe) : ''}</td>
      <td
        className={lop('hv', hen.loai)}
        title={
          hen.loai === 'khong'
            ? undefined
            : hen.loai === 'chua_hen'
              ? `${hen.soDon} đơn đang chờ về, chưa đơn nào ghi ngày hẹn`
              : `${hen.soDon} đơn đang chờ về · hẹn sớm nhất ${ngayDu(hen.ngay)}`
        }
      >
        {hen.loai === 'tre' || hen.loai === 'con' ? (
          <>
            <span className="m">{ngayVtl(hen.ngay)}</span>
            {chuHenVe(hen).slice(5)}
          </>
        ) : (
          chuHenVe(hen)
        )}
      </td>
      <td className="ttr" title={v.khongDat?.noiDung ?? v.khongSo ?? undefined}>
        <TrangThai tt={v.tt} />
      </td>
      <OTon v={v} />
    </tr>
  )
}
