'use client'

import Link from 'next/link'
import { Fragment, type MouseEvent } from 'react'
import {
  ApNhom,
  ApNut,
  DauTrang,
  SxKhung,
  TabNgang,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import { ghiSanLuongHref } from '@/lib/ghi-href'
import {
  KHONG_TO,
  KY_TOI_DA,
  phieuHref,
  tenNgan,
  thieuGio,
  type PdgChon,
  type PdgRow,
} from '@/lib/phieu-da-ghi'
import { shortStageLabel } from '@/lib/stage-config'
import type { PhieuDaGhiPayload } from '@/modules/dept/production/phieu-da-ghi.service'
import { usePhieuDaGhi, type PdgInit, type PhieuDaGhiCtx } from './usePhieuDaGhi'

/**
 * PHIẾU ĐÃ GHI — khuôn C, KHÔNG kit (bản vẽ duyệt 08/12/2026
 * https://claude.ai/artifact/WufCimq4WxjUSDFPrzMqUX, Artboard B, Bước 3).
 *
 * Trả lời: "phiếu nào đã ghi, ai ghi, phiếu nào cần sửa?". Một phiếu một hàng, gom dưới
 * hàng ngày; lọc theo kỳ · lệnh · công đoạn · tổ · người ghi; ô tìm soi số phiếu và MỌI
 * mã hàng / chi tiết của phiếu. Chép SAP "Display confirmations" (CO14 theo danh sách) +
 * sổ phẳng lọc được của Excel xưởng.
 *
 * Lệch bản vẽ có chủ ý (đo trên màn thật 08/12 — chữ Be Vietnam Pro rộng hơn chữ bản
 * vẽ): cột cố định 868px thay 802. "02/26-27 - ROSCO" cần 143, "Sơn · Tổ Sơn Nhôm" 133,
 * chân tổng Đạt một công đoạn cả tháng là số 6–7 chữ số, "Quản trị viên" (1.041 phiếu
 * nạp bù) cần 97. Hệ quả: ở 1280 với menu mở rộng cột "Mã hàng · chi tiết" còn 190px,
 * tên dài cắt "…" (có title); từ 1366 hoặc menu thu gọn thì đủ. Phiếu nạp bù ghi "nhập
 * bù" ở cột Giờ công, không tính là thiếu.
 */
const fmt = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
const kgTxt = (n: number) =>
  n.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const dmy = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const cx = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(' ')
const THU = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']
const thu = (iso: string) => THU[new Date(`${iso}T00:00:00Z`).getUTCDay()]

const SO_COT = 10

export function PhieuDaGhiScreen({ p, init }: { p: PhieuDaGhiPayload; init: PdgInit }) {
  const d = usePhieuDaGhi(p, init)
  const motNgay = p.tu === p.den

  return (
    <SxKhung label="Phiếu đã ghi">
      <div className="sx-body">
        <DauTrang
          crumb="Thống kê sản xuất › Ghi"
          title="Phiếu đã ghi"
          ctx={
            <>
              <span className="num">
                {motNgay ? dmy(p.tu) : `${dm(p.tu)} → ${dmy(p.den)}`}
              </span>{' '}
              · <b>{fmt(d.tongKy.n)}</b> phiếu · {fmt(d.tongKy.lines)} dòng
            </>
          }
          actions={
            <>
              <ApNhom>
                {d.bay.length > 0 ? (
                  <a className="sx-btn" href={d.excelHref}>
                    Xuất Excel
                  </a>
                ) : (
                  <ApNut why="Không có phiếu nào đang bày để xuất">Xuất Excel</ApNut>
                )}
                <ApNut href="/thongke/so-cong-doan">Sổ công đoạn</ApNut>
              </ApNhom>
              <ApNhom>
                <ApNut primary href="/thongke/ghi">
                  Ghi sản lượng
                </ApNut>
              </ApNhom>
            </>
          }
        />

        <TabNgang
          label="Lọc phiếu"
          tabs={d.tabs.map((t) => ({
            key: t.key,
            label: t.label,
            n: d.counts[t.key],
            on: d.tab === t.key,
            onClick: () => d.setTab(t.key),
          }))}
        />

        <ThanhLoc d={d} />

        {p.cat && (
          <div className="sx-note">
            <span>
              Một lần xem tối đa <b>{KY_TOI_DA} ngày</b> — đang bày từ <b>{dmy(p.tu)}</b>.
              Muốn xem trước đó thì lùi ô “Đến”.
            </span>
          </div>
        )}

        <div className="sx-grid">
          <table className="sx-tb sx-pd" style={{ minWidth: 1040 }}>
            <colgroup>
              <col style={{ width: 152 }} />
              <col style={{ width: 144 }} />
              <col style={{ width: 134 }} />
              <col />
              <col style={{ width: 56 }} />
              <col style={{ width: 72 }} />
              <col style={{ width: 46 }} />
              <col style={{ width: 86 }} />
              <col style={{ width: 78 }} />
              <col style={{ width: 100 }} />
            </colgroup>
            <thead>
              <tr>
                <th>Số phiếu</th>
                <th>Lệnh</th>
                <th>C.đoạn · tổ</th>
                <th>Mã hàng · chi tiết</th>
                <th className="r">Dòng</th>
                <th className="r">Đạt</th>
                <th className="r" title="Phế + sửa lại">
                  Lỗi
                </th>
                <th className="r">Kg</th>
                <th className="r">Giờ công</th>
                <th>Người ghi</th>
              </tr>
            </thead>
            <tbody>
              {d.bay.length === 0 ? (
                <HangRong d={d} />
              ) : (
                d.nhom.map((g) => (
                  <Fragment key={g.date}>
                    <tr className="dayr">
                      <td colSpan={SO_COT}>
                        <span className="sx-ghim">
                          {thu(g.date)} {dmy(g.date)}{' '}
                          <span className="mut">
                            · {fmt(g.rows.length)} phiếu · {fmt(g.n_lines)} dòng
                          </span>
                        </span>
                      </td>
                    </tr>
                    {g.rows.map((r) => (
                      <HangPhieu key={r.id} r={r} d={d} />
                    ))}
                  </Fragment>
                ))
              )}
            </tbody>
            {d.bay.length > 0 && (
              <tfoot>
                <tr>
                  <td colSpan={4}>
                    <span className="sx-ghim">
                      {fmt(d.tong.n)} phiếu · {fmt(d.tong.lines)} dòng
                      {d.tong.qty_note && (
                        <span className="mut" style={{ fontWeight: 400 }}>
                          {' '}
                          · {d.tong.qty_note}
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="r num">{fmt(d.tong.lines)}</td>
                  <td className="r num">{d.tong.qty == null ? '—' : fmt(d.tong.qty)}</td>
                  <td className="r num">{fmt(d.tong.loi)}</td>
                  <td className="r num">{d.tong.kg == null ? '—' : kgTxt(d.tong.kg)}</td>
                  <td className="r">
                    {d.tong.thieu_gio > 0 ? (
                      <span className="warn">{fmt(d.tong.thieu_gio)} thiếu</span>
                    ) : d.tong.gio > 0 ? (
                      <span className="num">{fmt(d.tong.gio)}</span>
                    ) : null}
                  </td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        <ThanhTT
          left={
            d.bay.length > 0
              ? `${fmt(d.bay.length)} phiếu · bấm một dòng để mở phiếu`
              : 'Không phiếu nào đang bày'
          }
          right={`cập nhật ${p.cap_nhat}`}
        />
      </div>
    </SxKhung>
  )
}

function HangPhieu({ r, d }: { r: PdgRow; d: PhieuDaGhiCtx }) {
  const href = phieuHref(r.doc_no)
  const cd = shortStageLabel(d.labelOf(r.stage))
  const moDong = (e: MouseEvent<HTMLTableRowElement>) => {
    // Bấm thẳng vào link thì để link lo; đang bôi chữ để chép thì không nhảy trang.
    if ((e.target as HTMLElement).closest('a')) return
    if (window.getSelection()?.toString()) return
    d.mo(href)
  }
  const chiTiet = [r.first_code, r.first_name].filter(Boolean).join(' · ')
  return (
    <tr className="d" onClick={moDong}>
      <td>
        <Link href={href} className="lnk ma">
          {r.doc_no}
        </Link>
        {r.edited && <span className="ed">sửa</span>}
      </td>
      <td title={r.lsx_code}>{r.lsx_code}</td>
      <td title={`${d.labelOf(r.stage)} · ${r.team_name ?? 'chưa gắn tổ'}`}>
        {cd} · {r.team_name ?? <span className="mut">chưa gắn tổ</span>}
      </td>
      <td title={chiTiet || undefined}>
        {r.n_lines === 0 ? (
          <span className="mut">phiếu không còn dòng nào</span>
        ) : (
          <>
            {r.first_code && <span className="num">{r.first_code}</span>}
            {r.first_code && r.first_name && ' · '}
            {r.first_name}
          </>
        )}
      </td>
      <td className="r num">{fmt(r.n_lines)}</td>
      <td className="r num">{fmt(r.qty)}</td>
      <td
        className="r num"
        title={
          r.defect + r.rework > 0
            ? `phế ${fmt(r.defect)} · sửa lại ${fmt(r.rework)}`
            : undefined
        }
      >
        {r.defect + r.rework > 0 ? fmt(r.defect + r.rework) : ''}
      </td>
      <td className={cx('r num', r.kg == null && 'mut')}>
        {r.kg == null ? '—' : kgTxt(r.kg)}
      </td>
      <td className="r">
        {r.labor_hours != null ? (
          <span className="num">{fmt(r.labor_hours)}</span>
        ) : thieuGio(r) ? (
          <span className="warn">chưa có</span>
        ) : (
          <span className="mut" title="Phiếu nạp bù từ sổ Excel — không khai giờ công">
            nhập bù
          </span>
        )}
      </td>
      <td title={r.actor_name ?? undefined}>{tenNgan(r.actor_name)}</td>
    </tr>
  )
}

/** Trạng thái rỗng — MỘT hàng trong lưới: vì sao trống + việc làm tiếp. */
function HangRong({ d }: { d: PhieuDaGhiCtx }) {
  const { p, loc } = d
  const motNgay = p.tu === p.den
  const ky = motNgay ? `ngày ${dmy(p.tu)}` : `từ ${dm(p.tu)} đến ${dmy(p.den)}`
  const ten = (ds: PdgChon[], id: string | null) => ds.find((x) => x.id === id)?.label
  const tabNhan = d.tab !== 'all' ? d.tabs.find((t) => t.key === d.tab)?.label : null
  const loc_ = [
    loc.team && `của ${ten(d.chon.team, loc.team)}`,
    loc.lsx && `lệnh ${ten(d.chon.lsx, loc.lsx)}`,
    loc.stage && `công đoạn ${ten(d.chon.stage, loc.stage)}`,
    loc.actor && `do ${ten(d.chon.actor, loc.actor)} ghi`,
    loc.tim.trim() && `có “${loc.tim.trim()}”`,
    tabNhan && `ở tab “${tabNhan}”`,
  ].filter(Boolean)
  const ghi = ghiSanLuongHref({
    date: motNgay ? p.tu : null,
    today: p.today,
    team: loc.team && loc.team !== KHONG_TO ? loc.team : null,
    lsx: loc.lsx,
    stage: loc.stage,
  })
  return (
    <tr className="rong">
      <td colSpan={SO_COT}>
        Không phiếu nào {ky}
        {loc_.length > 0 && ` ${loc_.join(', ')}`}.
        {d.coLoc && (
          <>
            {d.tongKy.n > 0 && (
              <>
                {' '}
                Kỳ này có <b className="num">{fmt(d.tongKy.n)}</b> phiếu.
              </>
            )}{' '}
            <button type="button" className="lnk" onClick={d.boLoc}>
              Bỏ lọc
            </button>
          </>
        )}
        {d.tongKy.n === 0 && !d.nhanh.thang_nay && (
          <>
            {' '}
            <button type="button" className="lnk" onClick={d.thangNay}>
              Xem tháng này
            </button>
          </>
        )}{' '}
        ·{' '}
        <Link href={ghi} className="lnk">
          {motNgay && p.tu < p.today ? `Ghi cho ngày ${dm(p.tu)}` : 'Ghi sản lượng'} ›
        </Link>
      </td>
    </tr>
  )
}

function ThanhLoc({ d }: { d: PhieuDaGhiCtx }) {
  const { p, loc } = d
  // Chưa chọn thì ô chỉ bày NHÃN ("Lệnh ▾" của bản vẽ); chọn rồi bày giá trị + viền
  // xanh. Bề rộng co theo chữ đang bày (`field-sizing` ở sx.css) để thanh lọc một hàng.
  const chonO = (
    nhan: string,
    ds: PdgChon[],
    v: string | null,
    dat: (v: string | null) => void,
  ) => (
    <label className={cx('c', v && 'on')}>
      <select
        value={v ?? ''}
        onChange={(e) => dat(e.target.value || null)}
        aria-label={`Lọc theo ${nhan.toLowerCase()}`}
        disabled={ds.length === 0}
      >
        <option value="">{nhan}</option>
        {ds.map((x) => (
          <option key={x.id} value={x.id}>
            {x.label}
          </option>
        ))}
      </select>
    </label>
  )
  return (
    <form
      className="sx-hc pd-loc"
      role="search"
      aria-label="Lọc phiếu đã ghi"
      onSubmit={(e) => {
        e.preventDefault()
        d.xemKy()
      }}
    >
      <label className="c">
        <input
          type="date"
          value={d.tu}
          max={d.den}
          onChange={(e) => d.setTu(e.target.value)}
          aria-label="Từ ngày"
        />
      </label>
      <span className="mut">→</span>
      <label className="c">
        <input
          type="date"
          value={d.den}
          min={d.tu}
          max={p.today}
          onChange={(e) => d.setDen(e.target.value)}
          aria-label="Đến ngày"
        />
      </label>
      {d.kyDoi && (
        <button type="submit" className="sx-btn p" disabled={!d.kyHopLe}>
          Xem
        </button>
      )}
      <button
        type="button"
        className={cx('c', d.nhanh.hom_nay && 'on')}
        aria-pressed={d.nhanh.hom_nay}
        onClick={d.homNay}
      >
        Hôm nay
      </button>
      <button
        type="button"
        className={cx('c', d.nhanh.thang_nay && 'on')}
        aria-pressed={d.nhanh.thang_nay}
        onClick={d.thangNay}
      >
        Tháng này
      </button>
      <span className="sep" />
      {chonO('Lệnh', d.chon.lsx, loc.lsx, (v) => d.datLoc({ lsx: v }))}
      {chonO('Công đoạn', d.chon.stage, loc.stage, (v) => d.datLoc({ stage: v }))}
      {chonO('Tổ', d.chon.team, loc.team, (v) => d.datLoc({ team: v }))}
      {chonO('Người ghi', d.chon.actor, loc.actor, (v) => d.datLoc({ actor: v }))}
      {d.coLoc && (
        <button type="button" className="lnk" onClick={d.boLoc}>
          Bỏ lọc
        </button>
      )}
      <label className="c srch pd-tim">
        <input
          type="search"
          value={loc.tim}
          onChange={(e) => d.datLoc({ tim: e.target.value })}
          placeholder="Tìm số phiếu, mã hàng, chi tiết"
          aria-label="Tìm số phiếu, mã hàng, chi tiết"
        />
      </label>
    </form>
  )
}
