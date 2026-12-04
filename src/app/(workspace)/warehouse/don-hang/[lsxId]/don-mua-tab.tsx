'use client'

import Link from 'next/link'
import { useRef, type KeyboardEvent } from 'react'
import { isoToVn } from '@/lib/date-vn'
import { ngay } from '@/lib/kho-hang-ve'
import { nganCua, xepDon, type KdDonLenh, type KdNgan } from '@/lib/kho-don-theo-lenh'
import { searchMatcher } from '@/lib/search-text'
import { useBeRong } from '@/lib/use-be-rong'
import { Rong } from '../../_erp/khung'
import { lenhGon } from '../../ton/ton-lenh.shared'
import { donHref, TINH_NHAN } from '../don-hang.shared'

/** Ngăn đơn mua: ba ngăn tình trạng + Tất cả. */
export type NganLoc = KdNgan | 'all'
export const NGAN_TEN: Record<NganLoc, string> = {
  cho: 'Chờ hàng',
  chua_dat: 'Chưa đặt',
  du: 'Về đủ',
  all: 'Tất cả',
}
// Không ngăn "Chưa đặt": Kho không thấy đơn nháp / chờ duyệt (03/12/2026).
export const NGAN: readonly NganLoc[] = ['cho', 'du', 'all']
const NGAN_RONG: Record<NganLoc, string> = {
  cho: 'Không còn đơn nào đang chờ hàng cho lệnh này.',
  chua_dat: 'Không có đơn nháp hay chờ duyệt nào.',
  du: 'Chưa đơn nào nhận đủ.',
  all: 'Lệnh này chưa có đơn mua nào.',
}
export const khopNgan = (r: KdDonLenh, n: NganLoc) =>
  n === 'all' ? r.tinh !== 'huy' || r.phieu.length > 0 : nganCua(r.tinh) === n

/**
 * Tab ĐƠN MUA — tab đầu của trang một lệnh (bản vẽ 3, Q14). Thanh lọc một dòng:
 * tìm · nút ngăn có số · NCC. Bấm dòng = chọn đơn (nút chính "Mở đơn <đơn>", nhận hàng ở trang đơn);
 * bấm mã / Enter / bấm đúp → trang đơn mua. Đơn của người Kho khác chữ nhạt
 * (phụ trách nhóm, 0305). Khung < 1.000px bỏ cột Dòng đủ / Phiếu nhập; < 600px là thẻ.
 */
export function DonMuaTab({
  lsxId,
  rows,
  ngan,
  setNgan,
  ncc,
  setNcc,
  q,
  setQ,
  chon,
  setChon,
  moDon,
  today,
  giu,
}: {
  lsxId: string
  rows: KdDonLenh[]
  ngan: NganLoc
  setNgan: (n: NganLoc) => void
  ncc: string
  setNcc: (s: string) => void
  q: string
  setQ: (s: string) => void
  chon: string | null
  setChon: (key: string) => void
  moDon: (r: KdDonLenh) => void
  today: string
  giu?: Record<string, { ten: string; khac: boolean }>
}) {
  const khung = useRef<HTMLDivElement>(null)
  const beRong = useBeRong(khung)
  const the = beRong > 0 && beRong < 600
  const hep = beRong > 0 && beRong < 1000

  const nccs = [...new Set(rows.map((r) => r.supplier).filter(Boolean))].sort()
  const khop = searchMatcher(q)
  const truocNgan = rows.filter(
    (r) =>
      (!ncc || r.supplier === ncc) &&
      khop([r.po_code, r.supplier, ...r.dong.flatMap((d) => [d.ma, d.ten])]),
  )
  const dem = Object.fromEntries(
    NGAN.map((n) => [n, truocNgan.filter((r) => khopNgan(r, n)).length]),
  ) as Record<NganLoc, number>
  const ds = truocNgan.filter((r) => khopNgan(r, ngan)).sort(xepDon)
  const sai = ds.filter((r) => r.tinh === 'huy').length
  const phim = (e: KeyboardEvent<HTMLElement>, r: KdDonLenh) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      moDon(r)
    } else if (e.key === ' ') {
      e.preventDefault()
      setChon(r.key)
    }
  }

  return (
    <>
      <div className="kh-fb dh-fb">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm số đơn, NCC, mã…"
          aria-label="Tìm số đơn, NCC, mã vật tư"
        />
        {the ? (
          <select
            className="on"
            value={ngan}
            onChange={(e) => setNgan(e.target.value as NganLoc)}
            aria-label="Ngăn đơn mua"
          >
            {NGAN.map((n) => (
              <option key={n} value={n}>
                {NGAN_TEN[n]} · {dem[n]}
              </option>
            ))}
          </select>
        ) : (
          <div className="kh-seg" role="radiogroup" aria-label="Ngăn đơn mua">
            {NGAN.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={ngan === n}
                onClick={() => setNgan(n)}
              >
                {NGAN_TEN[n]} <span className="kh-num">{dem[n]}</span>
              </button>
            ))}
          </div>
        )}
        {nccs.length > 1 && (
          <select
            value={ncc}
            className={ncc ? 'on' : undefined}
            onChange={(e) => setNcc(e.target.value)}
            aria-label="Nhà cung cấp"
          >
            <option value="">Mọi NCC</option>
            {nccs.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}
        {(q.trim() || ncc) && (
          <button
            type="button"
            className="clr"
            onClick={() => {
              setQ('')
              setNcc('')
            }}
          >
            Bỏ lọc
          </button>
        )}
      </div>

      <div ref={khung} style={{ height: 0, width: '100%' }} aria-hidden />
      {rows.length === 0 ? (
        <Rong
          tieuDe="Lệnh này chưa có đơn mua nào"
          lyDo="Cung ứng chưa lập đơn mua cho lệnh này nên chưa có gì để nhận. Khi đơn được duyệt, nó hiện ở ngăn Chờ hàng."
        />
      ) : ds.length === 0 ? (
        <Rong
          tieuDe={
            q.trim() || ncc
              ? `Không đơn nào khớp bộ lọc ở “${NGAN_TEN[ngan]}”`
              : NGAN_RONG[ngan]
          }
          lyDo={`Lệnh có ${dem.all} đơn mua ở các ngăn khác.`}
          tiep={
            <button
              type="button"
              className="kh-btn"
              onClick={() => {
                setQ('')
                setNcc('')
                setNgan('all')
              }}
            >
              Xem tất cả đơn
            </button>
          }
        />
      ) : the ? (
        <div className="kh-grid dh-the" role="list" aria-label="Đơn mua của lệnh">
          {ds.map((r) => (
            <Link
              key={r.key}
              href={donHref(r.po_id, lsxId)}
              role="listitem"
              className="dh-the-o"
            >
              <span className="t">
                <b className="kh-ma">{r.po_code}</b>
                <span className={`kd-tt ${r.tinh}`}>{TINH_NHAN[r.tinh]}</span>
              </span>
              <span>{r.supplier || '—'}</span>
              <span className="kh-mut kh-num">
                {r.hen ? `hẹn ${ngay(r.hen, today)}` : 'chưa hẹn'} · {r.dong_du}/
                {r.dong_tong} dòng
                {r.tre ? <span className="kh-stop"> · trễ {r.tre} ngày</span> : null}
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="kh-grid">
          <table className="kh-tb" aria-label={`Đơn mua ${NGAN_TEN[ngan].toLowerCase()}`}>
            <colgroup>
              <col style={{ width: 150 }} />
              <col />
              <col style={{ width: 130 }} />
              {!hep && <col style={{ width: 80 }} />}
              <col style={{ width: 86 }} />
              <col style={{ width: 80 }} />
              {giu && <col style={{ width: 120 }} />}
              {!hep && <col style={{ width: 196 }} />}
            </colgroup>
            <thead>
              <tr>
                <th>Đơn</th>
                <th>Nhà cung cấp</th>
                <th>Tình trạng</th>
                {!hep && (
                  <th className="r" title="Dòng đã nhận đủ / tổng dòng của lệnh này">
                    Dòng đủ
                  </th>
                )}
                <th className="r">Hẹn về</th>
                <th>Trễ</th>
                {giu && <th title="Nhân viên Kho giữ nhóm vật tư của đơn">Kho giữ</th>}
                {!hep && <th>Phiếu nhập đã ghi</th>}
              </tr>
            </thead>
            <tbody>
              {ds.map((r) => {
                const on = r.key === chon
                return (
                  <tr
                    key={r.key}
                    className={[
                      'd',
                      on && 'on',
                      r.tinh === 'huy' && 'kd-huy',
                      giu?.[r.po_id]?.khac && 'kd-khac',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    tabIndex={0}
                    aria-selected={on}
                    onClick={() => setChon(r.key)}
                    onDoubleClick={() => moDon(r)}
                    onKeyDown={(e) => phim(e, r)}
                  >
                    <td
                      title={
                        r.gop.length ? `Dùng chung với ${r.gop.join(', ')}` : r.po_code
                      }
                    >
                      <Link
                        href={donHref(r.po_id, lsxId)}
                        className="kh-ma kd-lnk"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {r.po_code}
                      </Link>
                      {r.lenh_chinh ? (
                        <span className="kh-tag" style={{ marginLeft: 6 }}>
                          gộp · {lenhGon(r.lenh_chinh)}
                        </span>
                      ) : r.gop.length > 0 ? (
                        <span className="kh-tag" style={{ marginLeft: 6 }}>
                          chung {r.gop.length + 1} lệnh
                        </span>
                      ) : null}
                    </td>
                    <td title={r.supplier}>{r.supplier || '—'}</td>
                    <td>
                      <span className={`kd-tt ${r.tinh}`}>{TINH_NHAN[r.tinh]}</span>
                      {r.chot_thieu && <span className="kh-tag">chốt thiếu</span>}
                    </td>
                    {!hep && (
                      <td className="r kh-num">
                        {r.dong_du}/{r.dong_tong}
                      </td>
                    )}
                    <td className="r kh-num">
                      {r.hen ? ngay(r.hen, today) : <span className="kh-empty">—</span>}
                    </td>
                    <td>
                      {r.tre ? <span className="kh-stop">{r.tre} ngày</span> : null}
                    </td>
                    {giu && (
                      <td className="kh-mut" title={giu[r.po_id]?.ten || undefined}>
                        {giu[r.po_id]?.ten || '—'}
                      </td>
                    )}
                    {!hep && (
                      <td className="kd-pnk">
                        {r.phieu.length === 0 ? (
                          <span className="kh-empty">
                            {r.tinh === 'chua_dat' ? 'đơn nháp' : 'chưa có phiếu'}
                          </span>
                        ) : (
                          r.phieu.map((p) => (
                            <span key={p.doc_id} className="kd-p">
                              <Link
                                href={`/warehouse/phieu/${p.doc_id}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                {p.code}
                              </Link>
                              <span className="ng">{isoToVn(p.date).slice(0, 5)}</span>
                            </span>
                          ))
                        )}
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5 + (hep ? 0 : 2) + (giu ? 1 : 0)}>
                  {ds.length} / {dem.all} đơn · không gồm đơn huỷ · đơn gộp hiện ở mọi
                  lệnh nó phục vụ
                  {sai > 0 && ` · ${sai} đơn huỷ có phiếu (dòng đỏ)`}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </>
  )
}
