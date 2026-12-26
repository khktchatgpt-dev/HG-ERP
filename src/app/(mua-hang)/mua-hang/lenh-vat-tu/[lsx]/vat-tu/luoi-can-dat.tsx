'use client'

import { chuPhanTram, nccGanNhat, phanTramThieu } from '@/lib/che-do-vat-tu'
import { nguoiMuaCua } from '@/lib/nguoi-mua-vat-tu'
import { tonDuBu, type HangVt } from '@/lib/vat-tu-san-pham'
import { soVtl, viecCua, VTL_VIEC_LABEL, type VtlViec } from '@/lib/vat-tu-theo-lenh'
import { HangRong, ThXep, useCuonToiDongChon } from '../../o-luoi'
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
 * LƯỚI chế độ CẦN ĐẶT của màn Vật tư (bản rà 8 bước 3, duyệt 25/12/2026:
 * https://claude.ai/artifact/MX2ddoNwuoPuRqWy1Gnraj) — việc của người LÊN ĐƠN.
 *
 * Chỉ vật tư còn phải đặt, danh sách PHẲNG xếp thiếu nhiều nhất trước (bấm tiêu đề cột để
 * xếp khác). Bộ cột của việc lên đơn: Cần · Đã đặt · Chưa đặt · Thiếu % · Tồn kho · dấu
 * "đủ bù" (bước 6: tồn của mã ≥ phần chưa đặt) · Việc · Nhà cung cấp của đơn gần nhất ·
 * Mua (bước 4: người phụ trách đơn gần nhất). Số là số CẢ LỆNH, theo đơn vị mua — đơn đặt
 * cho cả lệnh, không chia cho từng sản phẩm; số về và ngày hẹn là việc của chế độ Hàng về.
 */

const CHAM_VIEC: Record<VtlViec, string> = {
  dat_them: 'stop',
  gui_nhap: 'wait',
  xem_ton: 'wait',
}
const GOI_THIEU = 'Thiếu % = Chưa đặt / Cần — đơn nháp chưa tính là đã đặt'
const GOI_NCC =
  'Nhà cung cấp của đơn gần nhất đã đặt vật tư này cho lệnh — chưa có đơn gửi nào thì lấy đơn nháp'
const GOI_BU =
  'Tồn kho của mã đủ bù phần chưa đặt. Tồn là của mọi lệnh, chưa giữ riêng cho lệnh này — xem rồi mới đánh dấu Không phải đặt'
const GOI_MUA =
  'Người phụ trách đơn gần nhất đã đặt vật tư này cho lệnh — chưa có đơn thì để trống'
const GHI = ' · không cộng dọc vì khác đơn vị · Thiếu % = Chưa đặt / Cần'

export function LuoiCanDat({ d }: { d: VatTuCtx }) {
  useCuonToiDongChon(d.vua)
  const coTick = d.duocSua
  const cot = (coTick ? 1 : 0) + 12
  const hien = d.loc.map((h) => h.v.key)
  const chonHet = hien.length > 0 && hien.every((k) => d.tick.has(k))
  const tong = d.dem.loc.con
  const locPhu = [
    d.q.trim() !== '' && 'ô tìm',
    d.viec != null && 'việc',
    d.duBu && 'tồn kho đủ bù',
    d.nhom !== '' && 'nhóm',
  ].filter(Boolean)
  const th = { xep: d.xepDang, bam: d.bamXep }

  return (
    <div className="v-luoi">
      <table className={lop('v-g', 'to-vt', 'to-dat', coTick && 'co-ra')}>
        <colgroup>
          {coTick && <col className="cck" style={{ width: 24 }} />}
          <col style={{ width: 84 }} />
          <col />
          <col style={{ width: 42 }} />
          <col style={{ width: 74 }} />
          <col style={{ width: 72 }} />
          <col style={{ width: 76 }} />
          <col style={{ width: 62 }} />
          <col style={{ width: 64 }} />
          <col style={{ width: 40 }} />
          <col style={{ width: 100 }} />
          <col style={{ width: 128 }} />
          <col style={{ width: 50 }} />
        </colgroup>
        <thead>
          <tr>
            {coTick && (
              <th className="g0">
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
            <ThXep cot="ma" className="g1" {...th}>
              Mã
            </ThXep>
            <ThXep cot="ten" className="g2" {...th}>
              Vật tư
            </ThXep>
            <th title="Đơn vị mua — đơn vị của các số bên phải">ĐVT</th>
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
            <ThXep cot="thieu" title={GOI_THIEU} {...th}>
              Thiếu %
            </ThXep>
            <ThXep
              cot="ton"
              title="Tồn kho của mã ở mọi lệnh — chỉ để tham khảo, không trừ vào số chưa đặt"
              {...th}
            >
              Tồn kho
            </ThXep>
            <th className="bu" title={GOI_BU} aria-label="Tồn kho đủ bù" />
            <ThXep cot="viec" title="Việc người mua phải làm với vật tư này" {...th}>
              Việc
            </ThXep>
            <ThXep cot="ncc" title={GOI_NCC} {...th}>
              Nhà cung cấp
            </ThXep>
            <ThXep cot="mua" title={GOI_MUA} {...th}>
              Mua
            </ThXep>
          </tr>
        </thead>
        <tbody>
          {d.loc.length === 0 && d.mua && d.hang.length === 0 && (
            <RongNguoiMua d={d} cot={cot} />
          )}
          {d.loc.length === 0 &&
            !(d.mua && d.hang.length === 0) &&
            (locPhu.length > 0 ? (
              <HangRong
                cot={cot}
                lyDo={`Không có vật tư còn phải đặt nào khớp ${locPhu.join(', ')} đang chọn.`}
              >
                <button type="button" className="lk" onClick={d.boLoc}>
                  Bỏ lọc, xem cả {tong} vật tư còn phải đặt
                </button>
              </HangRong>
            ) : (
              <HangRong cot={cot} lyDo="Không còn vật tư nào phải đặt.">
                <button type="button" className="lk" onClick={() => d.setCheDo('tat')}>
                  Xem tất cả {d.hang.length} vật tư
                </button>
              </HangRong>
            ))}
          {d.loc.map((h) => (
            <Hang key={h.id} h={h} d={d} />
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={cot}>
              <span className="dinh">
                <b>{d.loc.length}</b>
                {d.loc.length !== tong && ` / ${tong}`}
                {' vật tư còn phải đặt'}
                {d.chon.length > 0 && (
                  <>
                    {' · đã chọn '}
                    <b>{d.chon.length}</b>
                  </>
                )}
                <span className="ghi">{GHI}</span>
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
  const thieu = phanTramThieu(v)
  const viec = viecCua(v.tt)
  const ncc = nccGanNhat(v)
  const mua = nguoiMuaCua(v)
  const bu = tonDuBu(v)

  return (
    <tr
      className={lop('bam', tro && 'dc', kp && 'kp', d.tick.has(v.key) && 'tk')}
      {...tr}
    >
      {d.duocSua && <OChon v={v} ten={ten} d={d} />}
      <OMa v={v} ten={ten} d={d} />
      <OTen v={v} ten={ten} quyCach={r?.quyCach ?? null} href={href} />
      <td className="c" title={v.dvtCan}>
        {dvtGon(v)}
      </td>
      <td
        className={lop('n', 'm', v.can == null && 'z')}
        title={
          v.quyDoi != null
            ? `1 ${dvtGon(v)} = ${soVtl(v.quyDoi)} ${v.dvt} · cần ${soVtl(v.tongGoc)} ${v.dvt}`
            : undefined
        }
      >
        {soVtl(v.can)}
      </td>
      <ODat v={v} />
      <OChuaDat v={v} />
      <td
        className={lop(
          'n',
          'm',
          thieu != null && thieu >= 20 && 'k',
          thieu != null && thieu < 5 && 'z',
        )}
      >
        {chuPhanTram(thieu)}
      </td>
      <OTon v={v} />
      <td className="bu" title={bu ? GOI_BU : undefined}>
        {bu ? 'đủ bù' : ''}
      </td>
      <td className="vc">
        {viec && (
          <>
            <span className={lop('cham', CHAM_VIEC[viec])} />
            {VTL_VIEC_LABEL[viec]}
          </>
        )}
      </td>
      <td
        className="nc"
        title={
          ncc
            ? `${ncc.day} · ${ncc.don}${ncc.nhap ? ' (đơn nháp, chưa gửi)' : ''}`
            : 'Lệnh chưa có đơn nào cho vật tư này'
        }
      >
        {ncc?.ten}
      </td>
      <td
        className="nm"
        title={mua ? `${mua.ten} · phụ trách đơn gần nhất của vật tư` : 'Chưa có đơn nào'}
      >
        {mua ? (d.tenGoi.get(mua.id) ?? mua.ten) : ''}
      </td>
    </tr>
  )
}
