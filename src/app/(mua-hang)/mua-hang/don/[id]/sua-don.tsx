'use client'

import './dau-don.css'
import './sua-don.css'
import { nhanNgoaiLenh } from '@/lib/po-muc-dich'
import { Nut } from '../../_erp/ui'
import { headerFromPo } from './chung-tu'
import { DauDonSua } from './dau-don-sua'
import { money, signed } from './don-chung-tu.shared'
import { DongHang } from './dong-hang'
import { KhungThayDoi } from './khung-thay-doi'
import { MucChiaLenh } from './muc-chia-lenh'
import { focusDauDon } from './sua-tai-cho'
import { doiDauDon, doiDongThat, type TenDau } from './thay-doi'
import { QuyVnd } from './ty-gia-don'
import type { DonCtx } from './useDonChungTu'

/*
  MÀN SỬA ĐƠN MUA ĐÃ DUYỆT (29/12/2026, chủ dự án chọn phương án "Khung bên phải").

  Bản cũ mở chế độ sửa trong màn đọc: đầu đơn ở mục Tổng quan, bảng ở mục Dòng hàng bắt đầu
  từ nửa dưới màn hình, nguyên nhân hỏi trong hộp sau khi bấm Lưu. Nay một màn: đầu đơn như
  lúc soạn, bảng, và khung "đã đổi gì, vì sao" cạnh bảng. Luật và đường lưu không đổi
  (`planAdjustment`, `useSuaTaiCho`).
*/
const tenDau = (d: DonCtx): TenDau => {
  const lenh = (id: string) => d.p.lsxs.find((l) => l.id === id)?.code ?? '?'
  return {
    viec: (h) => {
      if (h.poType === 'lsx') return [h.lsxId, ...h.extraLsxIds].map(lenh).join(' + ')
      const hm = d.hangMuc.find((x) => x.id === h.projectId)
      return hm ? `${hm.code} · ${hm.name}` : nhanNgoaiLenh(d.po!)
    },
    ncc: (id) =>
      id === d.po!.supplier_id
        ? (d.po!.supplier_name ?? '')
        : (d.p.suppliers.find((s) => s.id === id)?.name ?? ''),
  }
}

export function SuaDon({ d }: { d: DonCtx }) {
  const { p, header, adjPlan, adjBlocked, dateEdit, noteOver, busy } = d
  const po = d.po!
  const cur = header.currency
  const dau = doiDauDon(headerFromPo(po, p.extraLsx.map((x) => x.id)), header, tenDau(d)) // prettier-ignore
  const dong = doiDongThat(adjPlan, d.lines, d.goc)
  const n = dong.length + dau.length
  const doiTien = dong.length > 0 || !!adjPlan?.headerChanges
  const chan =
    noteOver > 0
      ? { cau: `Ghi chú đơn dài quá ${noteOver} ký tự`, o: 'Ghi chú đơn' }
      : dateEdit.changed && !header.expectedAt
        ? { cau: 'Hạn giao đang trống', o: 'Hạn giao' }
        : doiTien && adjBlocked
          ? { cau: adjBlocked, o: null }
          : null

  /** Câu chặn mở đầu bằng "Dòng 3 …" thì đưa con trỏ tới đúng dòng đó. */
  function toiCho() {
    if (!chan) return
    if (chan.o) return focusDauDon(chan.o)
    const i = Number(/^Dòng (\d+)/.exec(chan.cau)?.[1] ?? 0) - 1
    if (i < 0) return d.goTo('dong-hang')
    d.setPick(i)
    const o = (ten: string) =>
      document.querySelectorAll<HTMLInputElement>(`#dong-hang tbody input[aria-label="${ten}"]`)[i] // prettier-ignore
    ;(o('SL đặt') ?? o('Đơn giá'))?.focus()
  }

  return (
    <>
      <div id="dau-don" className="ddm">
        <div className="ddm-ten">
          <h1>
            <span>Sửa đơn mua</span> {d.code}
          </h1>
          <span aria-live="polite">
            {chan ? (
              <button type="button" className="ddm-thieu loi" onClick={toiCho}>
                {chan.cau}
                {!chan.o &&
                  d.adjErrors.length > 1 &&
                  `, và ${d.adjErrors.length - 1} chỗ nữa`}
              </button>
            ) : (
              n > 0 && <span className="ddm-thieu">{n} thay đổi chưa lưu</span>
            )}
          </span>
          <div className="ddm-nut">
            <Nut busy={busy} onClick={d.askCancelEdit}>
              {n > 0 ? 'Bỏ thay đổi' : 'Thoát sửa'}
            </Nut>
            <Nut
              chinh
              busy={busy}
              khoa={chan?.cau ?? (n === 0 ? 'Chưa có thay đổi nào' : undefined)}
              onClick={() => void d.saveTerms()}
            >
              Lưu
            </Nut>
          </div>
        </div>
        <DauDonSua d={d} doi={dau} />
      </div>
      <div className="sdm-than">
        <div className="sdm-trai">
          <DongHang d={d} />
          {/* Đơn đã về đủ: phần chia theo lệnh sửa ở mục Chia lệnh ngoài màn đọc. */}
          {!d.chiGia && <MucChiaLenh d={d} />}
        </div>
        <KhungThayDoi d={d} dong={dong} dau={dau} />
      </div>
      <div className="sdm-day" aria-live="polite">
        {adjPlan && doiTien && (
          <>
            <span>
              Tổng cũ <b>{money(adjPlan.money.before.grandTotal, cur)}</b>
            </span>
            <span
              title={`Tiền hàng: vì giá ${signed(adjPlan.delta.byPrice, cur)}, vì lượng ${signed(adjPlan.delta.byQty, cur)}`}
            >
              Chênh lệch <b>{signed(adjPlan.delta.total, cur)}</b>
            </span>
          </>
        )}
        <span className="to">
          <QuyVnd h={header} tong={d.totals.grandTotal} /> Tổng thanh toán{' '}
          <b>{money(d.totals.grandTotal, cur)}</b>
        </span>
      </div>
    </>
  )
}
