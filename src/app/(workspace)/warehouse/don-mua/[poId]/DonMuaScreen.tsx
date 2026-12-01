'use client'

import '../../don-hang/don-hang.css'
import { useRef, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ArrowDownToLine } from 'lucide-react'
import { ngay, TU_CHOI_NHAN } from '@/lib/kho-hang-ve'
import { ISSUE_KIND_LABEL, type IssueKind } from '@/lib/po-tracking'
import { todayVn } from '@/lib/date-vn'
import { tinhDon, type KdDong } from '@/lib/kho-don-theo-lenh'
import { ngayQua } from '@/lib/npl-theo-lenh'
import { useBeRong } from '@/lib/use-be-rong'
import {
  ApNhom,
  ApNut,
  DauTrang,
  KhoKhung,
  Rong,
  TabNgang,
  ThanhTT,
} from '../../_erp/khung'
import { BaoSuCoSheet } from '../../nhap/bao-su-co'
import { ThongTinDon } from './thong-tin-don'
import type { HangCuaDonData } from '../../nhap/tai-hang-cua-don'
import { lenhGon } from '../../ton/ton-lenh.shared'
import {
  donHangHref,
  lyDoKhoaNhan,
  TINH_NHAN,
  URL_DON_HANG,
} from '../../don-hang/don-hang.shared'

export type DonTab = 'dong' | 'phieu' | 'dot' | 'su_co'

/** Phần của MỘT lệnh trong đơn — khi trang mở từ trang lệnh (`?lenh=`). */
export type PhanLenh = {
  lsx_id: string
  code: string
  /** Lệnh chính của đơn khi lệnh đang xem chỉ là lệnh đi kèm. */
  lenh_chinh: string | null
  gop: string[]
  /** Theo id dòng đơn — dòng không có ở đây không thuộc lệnh này. */
  dong: Record<string, { dat: number; ve: number; chia: boolean }>
}

const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })
const TAB_TEN: Record<DonTab, string> = {
  dong: 'Dòng hàng',
  phieu: 'Phiếu nhập',
  dot: 'Đợt giao',
  su_co: 'Sự cố',
}
const TRANG_THAI_DOT: Record<string, { label: string; cls: string }> = {
  planned: { label: 'chưa tới', cls: 'kh-tag' },
  arrived: { label: 'NCC báo đã tới', cls: 'kh-tag warn' },
  received: { label: 'đã nhận', cls: 'kh-tag done' },
}
const LOAI_PHIEU: Record<string, string> = {
  receipt: 'Phiếu nhập',
  return: 'Trả NCC',
  reversal: 'Phiếu đảo',
  adjustment: 'Điều chỉnh',
}

/**
 * KHO · TRANG MỘT ĐƠN MUA — tầng ③ (bản vẽ 2; dọn theo bản vẽ 3 Q16, 01/12/2026).
 * Đầu trang: mã · NCC + MỘT dòng thông tin (tình trạng · dòng đủ · hẹn · trễ ·
 * người đặt) thay dải 6 ô. Tab Dòng hàng (lọc Còn chờ / Về đủ / Tất cả, mở ở Còn
 * chờ) · Phiếu nhập · Đợt giao và Sự cố CHỈ hiện khi có. Cột "Đã nhận ở phiếu" thay
 * cột "Đợt" (đơn có đợt giao vẫn giữ cột Đợt). Khung < 1.000px bỏ ĐVT + cột phiếu;
 * < 600px dòng hàng thành thẻ. Kho chỉ xem và nhận — sửa đơn là việc Cung ứng.
 */
export function DonMuaScreen({
  data,
  phan,
  lenhLink,
  tab: tabDau,
  today,
  canEdit,
}: {
  data: HangCuaDonData
  phan: PhanLenh | null
  /** Lệnh trên URL (kể cả khi đơn không thuộc lệnh đó) — cho đường dẫn quay lại. */
  lenhLink: { id: string; code: string } | null
  tab: DonTab
  today: string
  canEdit: boolean
}) {
  const { po, lines, shipments, docs, issues, free_lines } = data
  const [tab, setTab] = useState<DonTab>(tabDau)
  const [suCo, setSuCo] = useState(false)
  const khung = useRef<HTMLDivElement>(null)
  const beRong = useBeRong(khung)
  const the = beRong > 0 && beRong < 600
  const hep = beRong > 0 && beRong < 1000
  // Mở ở "Tất cả", dòng còn chờ xếp trước (01/12: "trang sơ sài" khi chỉ bày 2/8 dòng).
  const [locDong, setLocDong] = useState<'cho' | 'du' | 'all'>('all')

  const doiTab = (t: DonTab) => {
    setTab(t)
    const s = new URLSearchParams(window.location.search)
    if (t === 'dong') s.delete('tab')
    else s.set('tab', t)
    const qs = s.toString()
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${qs ? `?${qs}` : ''}`,
    )
  }

  // Tình trạng cả đơn — cùng luật `tinhDon` của trang lệnh.
  const dongTinh: KdDong[] = lines.map((l) => ({
    id: l.id,
    ma: l.code ?? '',
    ten: l.name,
    dvt: l.unit,
    dat: l.ordered,
    ve: l.received,
    thieu: l.closed_short ? 0 : Math.max(l.open, 0),
    closed: l.closed_short,
    chia: false,
  }))
  const tinh = tinhDon(po.status, dongTinh)
  const tuDo = lines.length === 0
  const khoa = tuDo
    ? `${po.code} chỉ có dòng theo mã SP (gỗ…), không vào sổ kho — Cung ứng nghiệm thu ngoài sổ`
    : lyDoKhoaNhan({ po_code: po.code, status: po.status, tinh }, canEdit)

  const open = new Map(lines.map((l) => [l.id, l.open]))
  const lineById = new Map(lines.map((l) => [l.id, l]))
  const xongDot = (s: (typeof shipments)[number]) =>
    s.lines.length > 0 && s.lines.every((l) => (open.get(l.po_line_id) ?? 1) <= 0)
  const keTiep =
    shipments
      .filter((s) => s.status === 'planned' || s.status === 'arrived')
      .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.seq - b.seq))
      .find((s) => !xongDot(s)) ?? null
  const conCho = lines.filter((l) => l.open > 0 && !l.closed_short).length
  const done = lines.length - conCho
  const phieuNhap = docs.filter((d) => d.kind === 'receipt' && !d.reversed_by).length
  const suCoMo = issues.filter((i) => i.status === 'mo').length
  const tre =
    po.expected_at && (tinh === 'mot_phan' || tinh === 'chua_ve')
      ? ngayQua(po.expected_at, today)
      : 0

  const dem: Record<DonTab, number> = {
    dong: lines.length,
    phieu: docs.length,
    dot: shipments.length,
    su_co: issues.length,
  }

  const coDot = shipments.length > 0
  // Phiếu đã đảo không tính là "đã nhận ở phiếu".
  const docById = new Map(
    docs.filter((d) => d.kind === 'receipt' && !d.reversed_by).map((d) => [d.doc_id, d]),
  )
  const conChoDong = (l: (typeof lines)[number]) => l.open > 0 && !l.closed_short
  const dongHien = lines
    .filter((l) =>
      locDong === 'all' ? true : locDong === 'cho' ? conChoDong(l) : !conChoDong(l),
    )
    .sort((a, b) => Number(conChoDong(b)) - Number(conChoDong(a)))
  const tien = (l: (typeof lines)[number]) =>
    l.unit_price == null ? null : Math.round(l.unit_price * l.ordered)
  const tongTien = lines.reduce((a, l) => a + (tien(l) ?? 0), 0)
  const coGia = lines.some((l) => l.unit_price != null)
  // "Giao tại" là xưởng Hoàng Gia ở 160/224 đơn — lặp lại vô ích. Chỉ bày khi KHÁC
  // xưởng (Kho bên bán, nhà xe…): lúc đó Kho phải đi lấy, nên tô vàng.
  const giaoKhac = !!po.giao_tai && !/HO[ÀA]NG GIA/i.test(po.giao_tai)
  // Cột "Phần của lệnh" chỉ khi có dòng CHIA nhiều lệnh hoặc dòng của lệnh khác —
  // cả cột "cả dòng" là nhiễu và ăn mất chỗ của ĐVT, Đơn giá (soi 01/12 ở ~1.000px).
  const showPhan = !!phan && lines.some((l) => !phan.dong[l.id] || phan.dong[l.id].chia)
  const coThanhTien = coGia && !hep && !showPhan
  // Cột phiếu nhập giữ tới 900px (đo 01/12: ở ~1.000px tên vật tư còn dư 490px).
  const coPhieu = !the && beRong >= 900
  const soCot =
    5 +
    (hep ? 0 : 1) +
    (coPhieu ? 1 : 0) +
    (coGia ? 1 : 0) +
    (coThanhTien ? 1 : 0) +
    (coDot && !hep ? 1 : 0) +
    (showPhan ? 1 : 0)
  const donVi = po.currency === 'VND' ? '' : ` ${po.currency}`

  return (
    <KhoKhung label={`Đơn mua ${po.code}`}>
      <DauTrang
        crumb={
          lenhLink ? (
            <>
              Kho ›{' '}
              <Link href={`${URL_DON_HANG}?chon=${lenhLink.id}`}>Đơn mua theo lệnh</Link>{' '}
              › <Link href={donHangHref(lenhLink.id)}>{lenhLink.code}</Link>
            </>
          ) : (
            <>
              Kho › <Link href="/warehouse/nhap">Nhận hàng</Link>
            </>
          )
        }
        title={<span className="kh-num">{po.code}</span>}
        ctx={
          <>
            {po.supplier_name}
            <span className="dh-phu" style={{ whiteSpace: 'normal' }}>
              <span className={`kd-tt ${tinh}`}>{TINH_NHAN[tinh]}</span>
              {po.status === 'cancelled' && ' · đơn đã huỷ'}
              {!tuDo && ` · ${done}/${lines.length} dòng đủ`}
              {tre > 0 && <span className="kh-stop"> · trễ {tre} ngày</span>}
              {keTiep && ` · đợt kế ${keTiep.seq} · ${ngay(keTiep.date, today)}`}
              {suCoMo > 0 && <span className="kh-warn"> · {suCoMo} sự cố đang mở</span>}
              {po.extra_lsx.length > 0 &&
                ` · dùng chung ${po.extra_lsx.map(lenhGon).join(', ')}`}
              {!lenhLink && ` · ${po.lsx_code ?? 'ngoài lệnh'}`}
            </span>
          </>
        }
        actions={
          <>
            <ApNhom>
              <ApNut
                primary
                icon={<ArrowDownToLine size={15} aria-hidden />}
                href={
                  khoa
                    ? undefined
                    : `/warehouse/nhap/${po.id}${keTiep ? `?dot=${keTiep.id}` : ''}`
                }
                why={khoa}
              >
                Nhận hàng
              </ApNut>
              <ApNut
                icon={<AlertTriangle size={15} aria-hidden />}
                onClick={canEdit && !tuDo ? () => setSuCo(true) : undefined}
                why={
                  !canEdit
                    ? 'Chỉ phòng Kho báo sự cố giao hàng'
                    : tuDo
                      ? 'Đơn không có dòng vào sổ kho'
                      : null
                }
              >
                Báo sự cố
              </ApNut>
            </ApNhom>
          </>
        }
      />

      <div ref={khung} style={{ height: 0, width: '100%' }} aria-hidden />
      <ThongTinDon po={po} today={today} giaoKhac={giaoKhac} />
      <TabNgang
        label="Nội dung đơn"
        tabs={(['dong', 'phieu', 'dot', 'su_co'] as const)
          // Đợt giao / Sự cố chỉ hiện khi có (Q16) — hoặc khi đang mở chính tab đó.
          .filter((t) => (t !== 'dot' && t !== 'su_co') || dem[t] > 0 || tab === t)
          .map((t) => ({
            key: t,
            label: TAB_TEN[t],
            on: tab === t,
            n: dem[t],
            onClick: () => doiTab(t),
            mau: 'c-nhap',
          }))}
      />

      {lenhLink && !phan && (
        <div className="kh-note mut">
          <span className="tag">Lưu ý</span>
          <span>
            Đơn này không phục vụ lệnh {lenhLink.code} — đang bày cả đơn, không có cột
            phần của lệnh.
          </span>
        </div>
      )}

      {tab === 'dong' &&
        (tuDo ? (
          <Rong
            tieuDe={`${po.code} không có dòng vào sổ kho`}
            lyDo={`Đơn chỉ có ${free_lines} dòng theo mã SP (gỗ…): không vào tồn kho, Cung ứng nghiệm thu ngoài sổ. Thủ kho chỉ cần biết có xe tới.`}
            tiep={
              <Link href="/warehouse/nhap" className="kh-btn">
                Về Nhận hàng
              </Link>
            }
          />
        ) : (
          <>
            <div className="kh-fb dh-fb">
              <div className="kh-seg" role="radiogroup" aria-label="Lọc dòng hàng">
                {(['cho', 'du', 'all'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={locDong === k}
                    onClick={() => setLocDong(k)}
                  >
                    {k === 'cho' ? 'Còn chờ' : k === 'du' ? 'Về đủ' : 'Tất cả'}{' '}
                    <span className="kh-num">
                      {k === 'cho' ? conCho : k === 'du' ? done : lines.length}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            {dongHien.length === 0 ? (
              <Rong
                tieuDe={
                  locDong === 'cho'
                    ? 'Không còn dòng nào chờ hàng'
                    : 'Chưa dòng nào về đủ'
                }
                lyDo={`Đơn có ${lines.length} dòng ở ngăn khác.`}
                tiep={
                  <button
                    type="button"
                    className="kh-btn"
                    onClick={() => setLocDong('all')}
                  >
                    Xem tất cả {lines.length} dòng
                  </button>
                }
              />
            ) : the ? (
              <div
                className="kh-grid dh-the"
                role="list"
                aria-label={`Dòng hàng của ${po.code}`}
              >
                {dongHien.map((l) => (
                  <div key={l.id} role="listitem" className="dh-the-o">
                    <span className="t">
                      <b className="kh-ma">{l.code ?? '—'}</b>
                      {l.closed_short ? (
                        <span className="kh-tag">chốt thiếu</span>
                      ) : l.open > 0 ? (
                        <span className="kh-num kh-warn">còn {so(l.open)}</span>
                      ) : (
                        <span className="kh-num kh-ok">đủ</span>
                      )}
                    </span>
                    <span>{l.name}</span>
                    <span className="kh-mut kh-num">
                      đặt {so(l.ordered)} · đã nhận {so(l.received)} {l.unit}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="kh-grid">
                <table className="kh-tb" aria-label={`Dòng hàng của ${po.code}`}>
                  <colgroup>
                    <col style={{ width: 104 }} />
                    <col />
                    {!hep && <col style={{ width: 64 }} />}
                    <col style={{ width: hep ? 112 : 96 }} />
                    <col style={{ width: 96 }} />
                    <col style={{ width: 104 }} />
                    {coGia && <col style={{ width: 92 }} />}
                    {coThanhTien && <col style={{ width: 120 }} />}
                    {coDot && !hep && <col style={{ width: 96 }} />}
                    {coPhieu && <col style={{ width: 170 }} />}
                    {showPhan && <col style={{ width: 150 }} />}
                  </colgroup>
                  <thead>
                    <tr>
                      <th>Mã VT</th>
                      <th>Tên vật tư</th>
                      {!hep && <th>ĐVT</th>}
                      <th className="r">Đặt</th>
                      <th className="r">Đã nhận</th>
                      <th className="r">Còn chờ</th>
                      {coGia && (
                        <th
                          className="r"
                          title={po.gom_vat ? 'Đơn giá đã gồm VAT' : 'Đơn giá chưa VAT'}
                        >
                          Đơn giá
                        </th>
                      )}
                      {coThanhTien && (
                        <th className="r" title="Đặt × đơn giá">
                          Thành tiền
                        </th>
                      )}
                      {coDot && !hep && <th>Đợt</th>}
                      {coPhieu && <th>Đã nhận ở phiếu</th>}
                      {showPhan && phan && <th>Phần của {lenhGon(phan.code)}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {dongHien.map((l) => {
                      const p = phan?.dong[l.id]
                      const phieuDong = l.phieu
                        .map((id) => docById.get(id))
                        .filter((d): d is NonNullable<typeof d> => !!d)
                      return (
                        <tr key={l.id}>
                          <td className="kh-ma">{l.code ?? '—'}</td>
                          <td
                            title={[l.name, l.spec, l.line_note]
                              .filter(Boolean)
                              .join(String.fromCharCode(10))}
                          >
                            {l.name}
                            {(l.spec || l.line_note) && (
                              <span className="dh-phu">
                                {[l.spec && `quy cách ${l.spec}`, l.line_note]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            )}
                          </td>
                          {!hep && <td className="kh-mut">{l.unit}</td>}
                          <td className="r kh-num">
                            {so(l.ordered)}
                            {hep && <span className="kh-mut"> {l.unit}</span>}
                          </td>
                          <td className="r kh-num">
                            {l.received > 0 ? (
                              so(l.received)
                            ) : (
                              <span className="kh-empty">·</span>
                            )}
                          </td>
                          <td className="r kh-num">
                            {l.closed_short ? (
                              <span className="kh-tag">chốt thiếu</span>
                            ) : l.open > 0 ? (
                              <span className="kh-warn">{so(l.open)}</span>
                            ) : (
                              <span className="kh-empty">·</span>
                            )}
                          </td>
                          {coGia && (
                            <td className="r kh-num">
                              {l.unit_price == null ? (
                                <span className="kh-empty">—</span>
                              ) : (
                                so(l.unit_price) + donVi
                              )}
                            </td>
                          )}
                          {coThanhTien && (
                            <td className="r kh-num">
                              {tien(l) == null ? (
                                <span className="kh-empty">—</span>
                              ) : (
                                so(tien(l)!) + donVi
                              )}
                            </td>
                          )}
                          {coDot && !hep && (
                            <td className="kh-mut kh-num">
                              {l.dots.length
                                ? l.dots.map((d) => `Đợt ${d}`).join(', ')
                                : '—'}
                            </td>
                          )}
                          {coPhieu && (
                            <td
                              className="kd-pnk"
                              title={phieuDong.map((d) => d.code).join(', ')}
                            >
                              {phieuDong.length === 0 ? (
                                <span className="kh-empty">chưa có phiếu</span>
                              ) : (
                                phieuDong
                                  .slice(-2)
                                  .map((d) => (
                                    <span key={d.doc_id} className="kd-p">
                                      <Link href={`/warehouse/phieu/${d.doc_id}`}>
                                        {d.code.replace(/^PNK-\d{4}-/, 'PNK-')}
                                      </Link>
                                    </span>
                                  ))
                                  .concat(
                                    phieuDong.length > 2
                                      ? [
                                          <span key="them" className="kh-mut">
                                            +{phieuDong.length - 2}
                                          </span>,
                                        ]
                                      : [],
                                  )
                              )}
                            </td>
                          )}
                          {showPhan && (
                            <td className="kh-num">
                              {!p ? (
                                <span className="kh-empty">của lệnh khác</span>
                              ) : p.chia ? (
                                <>
                                  {so(p.dat)} đặt · {so(p.ve)} nhận
                                </>
                              ) : (
                                <span className="kh-empty">cả dòng</span>
                              )}
                            </td>
                          )}
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td
                        colSpan={soCot}
                        title="“Đã nhận” lấy từ phiếu nhập đã ghi, không từ lời báo của NCC. Không cộng dọc số lượng vì mỗi mã một ĐVT."
                      >
                        {dongHien.length} / {lines.length} dòng
                        {coGia &&
                          ` · giá trị đơn ${so(tongTien)}${donVi} ${po.gom_vat ? 'đã gồm' : 'chưa'} VAT`}
                        {free_lines > 0 && ` · ${free_lines} dòng tự do ngoài sổ kho`}
                        {showPhan &&
                          ' · dòng chia nhiều lệnh: hàng về giao lệnh xuất trước'}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </>
        ))}

      {tab === 'phieu' &&
        (docs.length === 0 ? (
          <Rong
            tieuDe={`${po.code} chưa có phiếu nhập nào`}
            lyDo="Chưa có hàng của đơn này về kho."
            tiep={
              <button type="button" className="kh-btn" onClick={() => doiTab('dong')}>
                Xem dòng hàng
              </button>
            }
          />
        ) : (
          <div className="kh-grid">
            <table className="kh-tb" aria-label={`Phiếu của ${po.code}`}>
              <colgroup>
                <col style={{ width: 170 }} />
                <col />
                <col style={{ width: 100 }} />
                <col style={{ width: 120 }} />
              </colgroup>
              <thead>
                <tr>
                  <th>Phiếu</th>
                  <th>Loại</th>
                  <th className="r">Ngày</th>
                  <th className="r">Số lượng</th>
                </tr>
              </thead>
              <tbody>
                {docs.map((d) => (
                  <tr key={d.doc_id}>
                    <td>
                      <Link
                        href={`/warehouse/phieu/${d.doc_id}`}
                        className="kh-ma kd-pnk-lnk"
                      >
                        {d.code}
                      </Link>
                    </td>
                    <td className="kh-mut">
                      {LOAI_PHIEU[d.kind] ?? d.kind}
                      {d.reversed_by && ` · đã đảo (${d.reversed_by})`}
                    </td>
                    <td className="r kh-num">{ngay(d.at, today)}</td>
                    <td className="r kh-num">{so(d.qty_total)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4}>
                    {docs.length} phiếu · {phieuNhap} phiếu nhập còn hiệu lực · số lượng
                    là tổng các dòng của phiếu (có thể khác đơn vị)
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ))}

      {tab === 'dot' &&
        (shipments.length === 0 ? (
          <Rong
            tieuDe="Đơn chưa chia đợt giao"
            lyDo="NCC giao theo hẹn về của đơn. Chia đợt là việc của Cung ứng."
          />
        ) : (
          <div className="kh-grid">
            <table className="kh-tb" aria-label={`Đợt giao của ${po.code}`}>
              <colgroup>
                <col style={{ width: 80 }} />
                <col style={{ width: 100 }} />
                <col style={{ width: 190 }} />
                <col />
              </colgroup>
              <thead>
                <tr>
                  <th>Đợt</th>
                  <th className="r">Hẹn</th>
                  <th>Tình trạng</th>
                  <th>Chở</th>
                </tr>
              </thead>
              <tbody>
                {shipments.map((s) => {
                  const xong =
                    (s.status === 'planned' || s.status === 'arrived') && xongDot(s)
                  const tt = TRANG_THAI_DOT[s.status] ?? {
                    label: s.status,
                    cls: 'kh-tag',
                  }
                  const ma = s.lines
                    .map((l) => lineById.get(l.po_line_id))
                    .filter((l): l is NonNullable<typeof l> => !!l)
                  return (
                    <tr key={s.id}>
                      <td className="kh-num">Đợt {s.seq}</td>
                      <td className="r kh-num">{ngay(s.date, today)}</td>
                      <td>
                        {xong ? (
                          <span className="kh-tag done">đã nhập đủ trước hạn</span>
                        ) : (
                          <span className={tt.cls}>{tt.label}</span>
                        )}
                      </td>
                      <td title={ma.map((l) => l.code ?? l.name).join(', ')}>
                        {ma.length === 1
                          ? `${ma[0].code ?? ma[0].name} · ${so(s.lines[0].qty)} ${ma[0].unit}`
                          : `${s.lines.length} dòng`}
                        {s.note && <span className="kh-mut"> · {s.note}</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4}>
                    {shipments.length} đợt · Cung ứng hẹn với NCC
                    {po.assignee_name ? ` (${po.assignee_name})` : ''}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ))}

      {tab === 'su_co' &&
        (issues.length === 0 ? (
          <Rong
            tieuDe="Chưa có sự cố giao hàng nào"
            lyDo="Hàng tới sai, hỏng, thiếu — hoặc không nhận lô — thì bấm Báo sự cố: người đặt bên Cung ứng nhận thông báo."
          />
        ) : (
          <div className="kh-grid">
            <table className="kh-tb" aria-label={`Sự cố của ${po.code}`}>
              <colgroup>
                <col style={{ width: 80 }} />
                <col style={{ width: 130 }} />
                <col />
                <col style={{ width: 150 }} />
                <col style={{ width: 100 }} />
              </colgroup>
              <thead>
                <tr>
                  <th className="r">Ngày</th>
                  <th>Loại</th>
                  <th>Mô tả</th>
                  <th>Người báo</th>
                  <th>Tình trạng</th>
                </tr>
              </thead>
              <tbody>
                {issues.map((i) => {
                  const tuChoi = i.description.startsWith(TU_CHOI_NHAN)
                  const moTa = tuChoi
                    ? i.description.slice(TU_CHOI_NHAN.length).trim()
                    : i.description
                  return (
                    <tr key={i.id}>
                      <td className="r kh-num">
                        {ngay(todayVn(new Date(i.created_at)), today)}
                      </td>
                      <td>{ISSUE_KIND_LABEL[i.kind as IssueKind] ?? i.kind}</td>
                      <td
                        title={[
                          i.description,
                          i.resolution && `Cách xử lý: ${i.resolution}`,
                        ]
                          .filter(Boolean)
                          .join(' — ')}
                      >
                        {tuChoi && <span className="kh-tag warn">từ chối nhận</span>}
                        {i.qty != null ? `${so(i.qty)} · ` : ''}
                        {moTa}
                      </td>
                      <td className="kh-mut">{i.created_by_name ?? '—'}</td>
                      <td>
                        {i.status === 'mo' ? (
                          <span className="kh-tag warn">đang mở</span>
                        ) : (
                          <span className="kh-tag done">đã xử lý</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={5}>
                    {issues.length} sự cố · {suCoMo} đang mở · Kho báo, Cung ứng đóng
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ))}

      <ThanhTT
        left={
          <>
            Chỉ xem. Hẹn lại, chốt thiếu, đòi giao bù là việc của Cung ứng
            {po.assignee_name ? ` (người đặt: ${po.assignee_name})` : ''}
          </>
        }
        right={
          phan?.lenh_chinh ? (
            <span>đơn gộp · lệnh chính {lenhGon(phan.lenh_chinh)}</span>
          ) : phan && phan.gop.length > 0 ? (
            <span>dùng chung {phan.gop.length + 1} lệnh</span>
          ) : undefined
        }
      />

      {suCo && <BaoSuCoSheet data={data} onClose={() => setSuCo(false)} />}
    </KhoKhung>
  )
}
