'use client'

import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import {
  GOP_TU,
  ddmm,
  duCuaDong,
  dungCotPhieu,
  lichSuDong,
  maGon,
  type CotPhieu,
} from '@/lib/kho-don-mua-trang'
import { Rong } from '../../_erp/khung'
import type { HangCuaDonData } from '../../nhap/tai-hang-cua-don'
import { lenhGon } from '../../ton/ton-lenh.shared'
import { phieuHieuLuc, so, type DongDon, type PhanLenh } from './don-mua.shared'

// Bề rộng cột (px). "Tên" giữ tối thiểu 200px — dưới mức đó tên vật tư cụt vô nghĩa.
const W = { ma: 108, dvt: 56, so: 92, con: 100, phieu: 86, khu: 80, du: 72, phan: 150, ten: 200, gia: 92, tien: 120, dot: 96, gop: 170 } // prettier-ignore

/**
 * TAB DÒNG HÀNG của trang một đơn (B2, 07/12/2026, bản vẽ M2): mỗi phiếu nhập
 * một cột (DCK = mở khoá khu chờ), Khu chờ và Dư chỉ hiện khi có, "Còn chờ" không
 * trừ phần dư và không coi hàng khu chờ là đã về. Bấm dòng → lịch sử nhận ngay
 * dưới dòng (PO History của SAP). Từ 7 phiếu, hoặc khung không đủ ngang, gộp về
 * MỘT cột "Đã nhận ở phiếu" như trước (V1).
 */
export function DongHang({
  data,
  phan,
  beRong,
  dongTim = null,
  nhanHref = null,
}: {
  data: HangCuaDonData
  phan: PhanLenh | null
  beRong: number
  /** Dòng mở từ "Theo mặt hàng" — tô sáng + cuộn tới khi vào trang. */
  dongTim?: string | null
  /** Link phiếu nhập đứng sẵn ở món; null = đơn chưa nhận được. */
  nhanHref?: ((lineId: string) => string) | null
}) {
  const { po, lines, docs, free_lines, shipments } = data
  const [locDong, setLocDong] = useState<'cho' | 'du' | 'all'>('all')
  const [mo, setMo] = useState<ReadonlySet<string>>(new Set())

  const luoiRef = useRef<HTMLDivElement>(null)
  // Theo cả `beRong`: lần đo đầu có thể đổi lưới sang thẻ, phần tử cũ không còn.
  useEffect(() => {
    if (!dongTim) return
    luoiRef.current
      ?.querySelector<HTMLElement>(`[data-id="${dongTim}"]`)
      ?.scrollIntoView({ block: 'center' })
  }, [dongTim, beRong])
  const nutNhan = (l: DongDon) =>
    nhanHref && l.open > 0 && !l.closed_short ? (
      <Link
        href={nhanHref(l.id)}
        className="kh-lnk dm-nhan"
        aria-label={`Nhận ${l.name}`}
        title="Mở phiếu nhập, con trỏ đứng sẵn ở món này"
        onClick={(e) => e.stopPropagation()}
      >
        Nhận
      </Link>
    ) : null
  const nhanTim = <span className="kh-tag dm-tim-nhan">món vừa tìm</span>

  const meta = useMemo(() => phieuHieuLuc(docs), [docs])
  const cot = useMemo(
    () => dungCotPhieu(data.batches ?? [], data.khu_cho_vao ?? {}, meta),
    [data.batches, data.khu_cho_vao, meta],
  )
  const rong = beRong > 0 ? beRong : 1080
  const the = beRong > 0 && beRong < 600
  const hep = rong < 1000

  const conChoDong = (l: DongDon) => l.open > 0 && !l.closed_short
  const conCho = lines.filter(conChoDong).length
  const done = lines.length - conCho
  const dongHien = lines
    .filter((l) =>
      locDong === 'all' ? true : locDong === 'cho' ? conChoDong(l) : !conChoDong(l),
    )
    .sort((a, b) => Number(conChoDong(b)) - Number(conChoDong(a)))

  // Phiếu đã đảo không tính là "đã nhận ở phiếu" (cột gộp).
  const docById = new Map(
    docs.filter((d) => d.kind === 'receipt' && !d.reversed_by).map((d) => [d.doc_id, d]),
  )
  const coKhuCho = lines.some((l) => (l.khu_cho ?? 0) > 0)
  const coDu = lines.some((l) => duCuaDong(l.ordered, l.received) > 0)
  const showPhan = !!phan && lines.some((l) => !phan.dong[l.id] || phan.dong[l.id].chia)
  const coGiaDon = lines.some((l) => l.unit_price != null)

  const nen =
    W.ma + (hep ? 0 : W.dvt) + 2 * W.so + W.con + W.ten +
    (coKhuCho ? W.khu : 0) + (coDu ? W.du : 0) + (showPhan ? W.phan : 0) // prettier-ignore
  const luoi =
    !the && cot.length > 0 && cot.length < GOP_TU && nen + W.phieu * cot.length <= rong
  const coGop = !luoi && !the && rong >= 900
  let du = rong - nen - (luoi ? W.phieu * cot.length : coGop ? W.gop : 0)
  const coGia = coGiaDon && du >= W.gia
  if (coGia) du -= W.gia
  const coThanhTien = coGia && !showPhan && du >= W.tien
  if (coThanhTien) du -= W.tien
  const coDot = shipments.length > 0 && !hep && du >= W.dot
  const soCot =
    4 + (hep ? 0 : 1) + 1 + (luoi ? cot.length : coGop ? 1 : 0) + (coKhuCho ? 1 : 0) +
    (coDu ? 1 : 0) + (coGia ? 1 : 0) + (coThanhTien ? 1 : 0) + (coDot ? 1 : 0) + (showPhan ? 1 : 0) // prettier-ignore

  const tien = (l: DongDon) =>
    l.unit_price == null ? null : Math.round(l.unit_price * l.ordered)
  const tongTien = lines.reduce((a, l) => a + (tien(l) ?? 0), 0)
  const donVi = po.currency === 'VND' ? '' : ` ${po.currency}`

  const lat = (id: string) =>
    setMo((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const phim = (e: KeyboardEvent, id: string) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      lat(id)
    }
  }

  return (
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
        {!the && (
          <span className="kh-mut dm-goi">
            Bấm một dòng để xem lịch sử nhận của dòng đó
          </span>
        )}
      </div>
      {dongHien.length === 0 ? (
        <Rong
          tieuDe={
            locDong === 'cho' ? 'Không còn dòng nào chờ hàng' : 'Chưa dòng nào về đủ'
          }
          lyDo={`Đơn có ${lines.length} dòng ở ngăn khác.`}
          tiep={
            <button type="button" className="kh-btn" onClick={() => setLocDong('all')}>
              Xem tất cả {lines.length} dòng
            </button>
          }
        />
      ) : the ? (
        <div
          ref={luoiRef}
          className="kh-grid dh-the"
          role="list"
          aria-label={`Dòng hàng của ${po.code}`}
        >
          {dongHien.map((l) => (
            <div
              key={l.id}
              role="listitem"
              data-id={l.id}
              className={l.id === dongTim ? 'dh-the-o dm-tim' : 'dh-the-o'}
            >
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
              <span>
                {l.name} {l.id === dongTim && nhanTim}
              </span>
              <span className="kh-mut kh-num">
                đặt {so(l.ordered)} · đã nhận {so(l.received)} {l.unit}
                {(l.khu_cho ?? 0) > 0 && ` · khu chờ ${so(l.khu_cho)}`}
              </span>
              {nutNhan(l)}
            </div>
          ))}
        </div>
      ) : (
        <div className="kh-grid" ref={luoiRef}>
          <table className="kh-tb dm-tb" aria-label={`Dòng hàng của ${po.code}`}>
            <colgroup>
              <col style={{ width: W.ma }} />
              <col />
              {!hep && <col style={{ width: W.dvt }} />}
              <col style={{ width: hep ? W.so + 20 : W.so }} />
              {luoi && cot.map((c) => <col key={c.key} style={{ width: W.phieu }} />)}
              <col style={{ width: W.so }} />
              {coKhuCho && <col style={{ width: W.khu }} />}
              {coDu && <col style={{ width: W.du }} />}
              <col style={{ width: W.con }} />
              {coGia && <col style={{ width: W.gia }} />}
              {coThanhTien && <col style={{ width: W.tien }} />}
              {coDot && <col style={{ width: W.dot }} />}
              {coGop && <col style={{ width: W.gop }} />}
              {showPhan && <col style={{ width: W.phan }} />}
            </colgroup>
            <thead>
              <tr>
                <th>Mã VT</th>
                <th>Tên vật tư</th>
                {!hep && <th>ĐVT</th>}
                <th className="r">Đặt</th>
                {luoi && cot.map((c) => <ThPhieu key={c.key} c={c} />)}
                <th className="r" title="Từ phiếu nhập đã ghi — không gồm hàng ở khu chờ">
                  Đã nhận
                </th>
                {coKhuCho && (
                  <th
                    className="r"
                    title="Hàng hỏng / sai đang chờ xử lý — chưa tính là đã về"
                  >
                    Khu chờ
                  </th>
                )}
                {coDu && (
                  <th className="r" title="NCC giao vượt số đặt">
                    Dư
                  </th>
                )}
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
                {coDot && <th>Đợt</th>}
                {coGop && <th>Đã nhận ở phiếu</th>}
                {showPhan && phan && <th>Phần của {lenhGon(phan.code)}</th>}
              </tr>
            </thead>
            <tbody>
              {dongHien.map((l) => {
                const p = phan?.dong[l.id]
                const phieuDong = l.phieu
                  .map((id) => docById.get(id))
                  .filter((d): d is NonNullable<typeof d> => !!d)
                const dang = mo.has(l.id)
                const duL = duCuaDong(l.ordered, l.received)
                return (
                  <Fragment key={l.id}>
                    <tr
                      data-id={l.id}
                      className={['d', dang && 'on', l.id === dongTim && 'dm-tim']
                        .filter(Boolean)
                        .join(' ')}
                      tabIndex={0}
                      aria-expanded={dang}
                      onClick={() => lat(l.id)}
                      onKeyDown={(e) => phim(e, l.id)}
                    >
                      <td className="kh-ma">
                        <span className="mo" aria-hidden>
                          {dang ? '▾' : '▸'}
                        </span>{' '}
                        {l.code ?? '—'}
                      </td>
                      <td
                        title={[l.name, l.spec, l.line_note]
                          .filter(Boolean)
                          .join(String.fromCharCode(10))}
                      >
                        {l.id === dongTim && nhanTim}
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
                      {luoi &&
                        cot.map((c) => {
                          const v = c.dong[l.id]
                          return (
                            <td key={c.key} className="r kh-num dm-ph">
                              {!v ? (
                                <span className="kh-empty">—</span>
                              ) : (
                                <>
                                  {v.qty > 0 ? so(v.qty) : ''}
                                  {v.khu_cho > 0 && (
                                    <span
                                      className="dm-k"
                                      title={`${so(v.khu_cho)} vào khu chờ`}
                                    >
                                      {' '}
                                      +{so(v.khu_cho)} K
                                    </span>
                                  )}
                                  {v.rejected > 0 && (
                                    <span className="dm-k stop">
                                      loại {so(v.rejected)}
                                    </span>
                                  )}
                                </>
                              )}
                            </td>
                          )
                        })}
                      <td className="r kh-num">
                        {l.received > 0 ? (
                          so(l.received)
                        ) : (
                          <span className="kh-empty">·</span>
                        )}
                      </td>
                      {coKhuCho && (
                        <td className="r kh-num">
                          {(l.khu_cho ?? 0) > 0 ? (
                            <span className="kh-warn">{so(l.khu_cho)}</span>
                          ) : (
                            <span className="kh-empty">—</span>
                          )}
                        </td>
                      )}
                      {coDu && (
                        <td className="r kh-num">
                          {duL > 0 ? (
                            <span className="kh-warn">{so(duL)}</span>
                          ) : (
                            <span className="kh-empty">—</span>
                          )}
                        </td>
                      )}
                      <td className="r kh-num">
                        {l.closed_short ? (
                          <span className="kh-tag">chốt thiếu</span>
                        ) : l.open > 0 ? (
                          <>
                            <span className="kh-warn">{so(l.open)}</span>
                            {nutNhan(l)}
                          </>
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
                      {coDot && (
                        <td className="kh-mut kh-num">
                          {l.dots.length ? l.dots.map((d) => `Đợt ${d}`).join(', ') : '—'}
                        </td>
                      )}
                      {coGop && (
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
                                  <Link
                                    href={`/warehouse/phieu/${d.doc_id}`}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {maGon(d.code)}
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
                    {dang && (
                      <tr className="exp">
                        <td colSpan={soCot}>
                          <LichSu dong={l} cot={cot} meta={meta} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <td
                  colSpan={soCot}
                  title="“Đã nhận” lấy từ phiếu nhập đã ghi, không từ lời báo của NCC. Không cộng dọc số lượng vì mỗi mã một ĐVT."
                >
                  {dongHien.length} / {lines.length} dòng · {conCho} còn chờ
                  {cot.length > 0 && ` · ${cot.length} lần nhận`}
                  {' · “Đã nhận” không gồm hàng ở khu chờ'}
                  {coGiaDon &&
                    ` · giá trị đơn ${so(tongTien)}${donVi} ${po.gom_vat ? 'đã gồm' : 'chưa'} VAT`}
                  {free_lines > 0 && ` · ${free_lines} dòng tự do ngoài sổ kho`}
                  {showPhan && ' · dòng chia nhiều lệnh: hàng về giao lệnh xuất trước'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </>
  )
}

function ThPhieu({ c }: { c: CotPhieu }) {
  return (
    <th
      className="r dm-ph"
      title={[
        c.code ?? 'Nhận không phiếu',
        c.mo_khoa && 'mở khoá hàng ở khu chờ',
        c.so_ncc && `số phiếu NCC ${c.so_ncc}`,
      ]
        .filter(Boolean)
        .join(' · ')}
    >
      {c.mo_khoa ? 'Mở khoá' : maGon(c.code)}
      <span className="dm-ng">
        {c.mo_khoa ? maGon(c.code) : ''} {ddmm(c.date)}
      </span>
    </th>
  )
}

function LichSu({
  dong,
  cot,
  meta,
}: {
  dong: DongDon
  cot: readonly CotPhieu[]
  meta: Parameters<typeof lichSuDong>[2]
}) {
  const ls = lichSuDong(dong.id, cot, meta)
  if (ls.length === 0)
    return (
      <div className="dm-ls kh-mut">
        Chưa nhận lần nào — chưa có phiếu nhập cho dòng này.
      </div>
    )
  return (
    <div
      className="dm-ls"
      role="list"
      aria-label={`Lịch sử nhận ${dong.code ?? dong.name}`}
    >
      {ls.map((m) => (
        <span key={m.key} role="listitem">
          <span className="kh-num">{ddmm(m.date)}</span>{' '}
          {m.doc_id ? (
            <Link href={`/warehouse/phieu/${m.doc_id}`} className="kh-ma kd-pnk-lnk">
              {m.code}
            </Link>
          ) : (
            <span className="kh-mut">không phiếu</span>
          )}{' '}
          {m.mo_khoa ? 'mở khoá' : 'nhận'} <b className="kh-num">{so(m.qty)}</b>{' '}
          {dong.unit}
          {m.khu_cho > 0 && (
            <span className="kh-warn"> · {so(m.khu_cho)} vào khu chờ</span>
          )}
          {m.rejected > 0 && <span className="kh-stop"> · loại {so(m.rejected)}</span>}
          {!m.mo_khoa && (
            <>
              {' · số phiếu NCC '}
              {m.so_ncc ? (
                <span className="kh-num">{m.so_ncc}</span>
              ) : (
                <span className="kh-empty">chưa ghi</span>
              )}
            </>
          )}
          {m.nguoi && <span className="kh-mut"> · {m.nguoi}</span>}
        </span>
      ))}
    </div>
  )
}
