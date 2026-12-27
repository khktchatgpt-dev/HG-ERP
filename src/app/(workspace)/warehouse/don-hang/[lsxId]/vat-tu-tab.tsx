'use client'

import { useRef, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { ngay } from '@/lib/kho-hang-ve'
import { DH_TINH, type DhMa, type DhTinh } from '@/lib/kho-don-hang'
import { searchMatcher } from '@/lib/search-text'
import { useBeRong } from '@/lib/use-be-rong'
import { Rong, So } from '../../_erp/khung'
import { DH_TINH_NHAN } from '../don-hang.shared'

const EPS = 1e-6
const fmt = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })

/** Lọc lưới Vật tư: một tình trạng, "đã cấp" (mã có cấp), hoặc tất cả. */
export type VtLoc = DhTinh | 'cap' | 'all'

export const khopLoc = (m: DhMa, loc: VtLoc) =>
  loc === 'all' ? true : loc === 'cap' ? m.cap > EPS : m.tinh === loc

const LOC_NHAN: Record<VtLoc, string> = { ...DH_TINH_NHAN, cap: 'Đã cấp', all: 'Tất cả' }
/** "Đã về", "Xong" gộp vào "Tất cả" (không phải việc); "Đã cấp" giữ vì Kho tra phiếu xuất. */
const LOC_THU_TU: readonly VtLoc[] = [
  'all',
  ...DH_TINH.filter((t) => t !== 'xong' && t !== 'da_ve'),
  'cap',
]

/** Tồn + các phiếu gần nhất của mã — chỗ tra hàng đã ra bằng phiếu nào. */
const tonHref = (ma: string) => `/warehouse/ton?ro=all&q=${encodeURIComponent(ma)}`

/** Một câu tình trạng — chữ + màu vòng đời; chi tiết ở dòng phụ. */
function TinhTrang({ m, today }: { m: DhMa; today: string }) {
  const phu =
    m.tinh === 'cho_ve'
      ? [m.tre ? `trễ ${m.tre} ngày` : null, m.hen ? `hẹn ${ngay(m.hen, today)}` : null]
      : m.tinh === 'trong_kho' && m.chia < m.con - EPS
        ? [`kho chỉ còn ${fmt(m.chia)} cho lệnh`]
        : m.tinh === 'da_ve'
          ? ['tồn không còn chia cho lệnh']
          : m.tinh === 'xong'
            ? [m.cap > EPS ? 'đã cấp đủ' : m.chot_thieu ? 'chốt thiếu' : null]
            : m.tinh === 'chua_dat'
              ? ['đơn nháp / chờ duyệt']
              : []
  const chu = phu.filter(Boolean).join(' · ')
  return (
    <>
      <span className={`dh-tt ${m.tinh}`}>{DH_TINH_NHAN[m.tinh]}</span>
      {chu && (
        <span
          className={m.tre ? 'dh-phu kh-stop' : 'dh-phu'}
          style={m.tinh === 'trong_kho' ? { color: 'var(--kh-warn)' } : undefined}
        >
          {chu}
        </span>
      )}
    </>
  )
}

const soDon = (m: DhMa) =>
  m.dons.map((d) => d.po_code.replace(/^PO-\d{4}-/, 'PO-') + (d.nhap ? ' (nháp)' : ''))

/**
 * Tab VẬT TƯ — mỗi mã một dòng (cộng mọi đơn mua của mã), số từ
 * `lib/kho-don-hang` (có test). Thanh lọc một dòng: tìm · nút tình trạng có số ·
 * Nhóm · NCC. Nhóm + số đơn mua xuống dòng phụ dưới tên (không chiếm cột).
 * Khung < 1.000px gộp ĐVT vào cột Đặt và bỏ Đã cấp; < 600px là thẻ.
 */
export function VatTuTab({
  ma,
  loc,
  setLoc,
  q,
  setQ,
  nhom,
  setNhom,
  ncc,
  setNcc,
  nccTheoDon,
  chon,
  setChon,
  today,
}: {
  ma: DhMa[]
  loc: VtLoc
  setLoc: (l: VtLoc) => void
  q: string
  setQ: (q: string) => void
  nhom: string
  setNhom: (s: string) => void
  ncc: string
  setNcc: (s: string) => void
  /** po_id → tên NCC (lọc NCC trên mã). */
  nccTheoDon: Record<string, string>
  chon: string | null
  setChon: (ma: string) => void
  today: string
}) {
  const khung = useRef<HTMLDivElement>(null)
  const beRong = useBeRong(khung)
  const the = beRong > 0 && beRong < 600
  const hep = beRong > 0 && beRong < 1000

  const nhoms = [...new Set(ma.map((m) => m.nhom).filter((n): n is string => !!n))].sort()
  const nccs = [...new Set(Object.values(nccTheoDon).filter(Boolean))].sort()
  const khop = searchMatcher(q)
  const truocLoc = ma.filter(
    (m) =>
      (!nhom || m.nhom === nhom) &&
      (!ncc || m.dons.some((d) => nccTheoDon[d.po_id] === ncc)) &&
      khop([m.ma, m.ten, ...m.dons.map((d) => d.po_code)]),
  )
  const dem = Object.fromEntries(
    LOC_THU_TU.map((l) => [l, truocLoc.filter((m) => khopLoc(m, l)).length]),
  ) as Record<VtLoc, number>
  const ds = truocLoc.filter((m) => khopLoc(m, loc))
  const dangLoc = !!q.trim() || !!nhom || !!ncc
  const boLoc = () => {
    setQ('')
    setNhom('')
    setNcc('')
  }
  const phim = (e: KeyboardEvent<HTMLElement>, m: DhMa) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      setChon(m.ma)
    }
  }

  return (
    <>
      <div className="kh-fb dh-fb">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm mã, tên, số đơn…"
          aria-label="Tìm mã, tên vật tư, số đơn mua"
        />
        {hep ? (
          <select
            className="on"
            value={loc}
            onChange={(e) => setLoc(e.target.value as VtLoc)}
            aria-label="Lọc theo tình trạng"
          >
            {LOC_THU_TU.map((l) => (
              <option key={l} value={l}>
                {LOC_NHAN[l]} · {dem[l]}
              </option>
            ))}
          </select>
        ) : (
          <div className="kh-seg" role="radiogroup" aria-label="Lọc theo tình trạng">
            {LOC_THU_TU.map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={loc === l}
                onClick={() => setLoc(l)}
              >
                {LOC_NHAN[l]} <span className="kh-num">{dem[l]}</span>
              </button>
            ))}
          </div>
        )}
        {nhoms.length > 1 && (
          <select
            value={nhom}
            className={nhom ? 'on' : undefined}
            onChange={(e) => setNhom(e.target.value)}
            aria-label="Nhóm vật tư"
          >
            <option value="">Mọi nhóm</option>
            {nhoms.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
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
        {dangLoc && (
          <button type="button" className="clr" onClick={boLoc}>
            Bỏ lọc
          </button>
        )}
      </div>

      <div ref={khung} style={{ height: 0, width: '100%' }} aria-hidden />
      {ds.length === 0 ? (
        <Rong
          tieuDe={
            ma.length === 0
              ? 'Lệnh này chưa có vật tư nào trên đơn mua'
              : `Không có mã nào “${LOC_NHAN[loc]}”${dangLoc ? ' với bộ lọc đang bật' : ''}`
          }
          lyDo={
            ma.length === 0
              ? 'Cung ứng chưa lập đơn mua nào có mã vật tư cho lệnh này.'
              : loc === 'cap' && !dangLoc
                ? 'Phiếu xuất thường từ 04/12/2026 không ghi lệnh, nên cột này chỉ có số của phiếu cũ. Muốn xem phiếu của một mã, bấm mã đó trong bảng.'
                : `Lệnh có ${ma.length} mã ở các tình trạng khác.`
          }
          tiep={
            ma.length > 0 ? (
              <button
                type="button"
                className="kh-btn"
                onClick={() => {
                  boLoc()
                  setLoc('all')
                }}
              >
                Xem tất cả {ma.length} mã
              </button>
            ) : undefined
          }
        />
      ) : the ? (
        <div className="kh-grid dh-the" role="list" aria-label="Vật tư của lệnh">
          {ds.map((m) => (
            <div
              key={m.ma}
              role="listitem"
              tabIndex={0}
              className="dh-the-o"
              aria-selected={m.ma === chon}
              onClick={() => setChon(m.ma)}
              onKeyDown={(e) => phim(e, m)}
              style={m.ma === chon ? { background: 'var(--kh-act-wash)' } : undefined}
            >
              <span className="t">
                <Link
                  href={tonHref(m.ma)}
                  className="kh-ma kd-lnk"
                  title="Xem tồn và phiếu gần nhất của mã"
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  {m.ma}
                </Link>
                <span className={`dh-tt ${m.tinh}`}>{DH_TINH_NHAN[m.tinh]}</span>
              </span>
              <span>{m.ten}</span>
              <span className="kh-mut kh-num">
                đặt {fmt(m.dat)} {m.dvt} · về {fmt(m.ve)} · cấp {fmt(m.cap)}
                {m.tinh === 'cho_ve' && !!m.tre && ` · trễ ${m.tre} ngày`}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="kh-grid">
          <table className="kh-tb" aria-label="Vật tư của lệnh">
            <colgroup>
              <col style={{ width: 96 }} />
              <col />
              {!hep && <col style={{ width: 56 }} />}
              <col style={{ width: hep ? 120 : 100 }} />
              <col style={{ width: 96 }} />
              {!hep && <col style={{ width: 80 }} />}
              <col style={{ width: 96 }} />
              <col style={{ width: 190 }} />
            </colgroup>
            <thead>
              <tr>
                <th>Mã</th>
                <th>Tên vật tư</th>
                {!hep && <th>ĐVT</th>}
                <th className="r" title="Đặt trên đơn mua đã duyệt; số nháp ghi riêng">
                  Đặt
                </th>
                <th className="r">Đã về</th>
                {!hep && (
                  <th
                    className="r"
                    title="Chỉ gồm phiếu xuất cũ có ghi lệnh; phiếu từ 04/12/2026 không ghi lệnh"
                  >
                    Đã cấp
                  </th>
                )}
                <th className="r" title="Đã về − Đã cấp. Không phải số còn trong kho">
                  Về − cấp
                </th>
                <th>Tình trạng</th>
              </tr>
            </thead>
            <tbody>
              {ds.map((m) => {
                const on = m.ma === chon
                const phu = [m.nhom, ...soDon(m)].filter(Boolean).join(' · ')
                return (
                  <tr
                    key={m.ma}
                    className={['d', on && 'on', m.tinh === 'cho_ve' && m.tre && 'dh-tre']
                      .filter(Boolean)
                      .join(' ')}
                    tabIndex={0}
                    aria-selected={on}
                    onClick={() => setChon(m.ma)}
                    onKeyDown={(e) => phim(e, m)}
                  >
                    <td>
                      <Link
                        href={tonHref(m.ma)}
                        className="kh-ma kd-lnk"
                        title="Xem tồn và phiếu gần nhất của mã"
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        {m.ma}
                      </Link>
                    </td>
                    <td title={`${m.ten}${phu ? `\n${phu}` : ''}`}>
                      {m.ten}
                      {phu && <span className="dh-phu">{phu}</span>}
                    </td>
                    {!hep && <td className="kh-mut">{m.dvt}</td>}
                    <td className="r kh-num">
                      {m.dat > EPS ? fmt(m.dat) : null}
                      {hep && m.dat > EPS && <span className="kh-mut"> {m.dvt}</span>}
                      {m.nhap > EPS && (
                        <span className="dh-phu" title="Trên đơn nháp / chờ duyệt">
                          {m.dat > EPS ? '+' : ''}
                          {fmt(m.nhap)} nháp
                        </span>
                      )}
                      {m.dat <= EPS && m.nhap <= EPS && <So n={0} />}
                    </td>
                    <td className="r kh-num">
                      <So n={m.ve} />
                      {m.ve > m.dat + EPS && m.dat > EPS && (
                        <span className="dh-phu" style={{ color: 'var(--kh-warn)' }}>
                          dư {fmt(m.ve - m.dat)}
                        </span>
                      )}
                    </td>
                    {!hep && (
                      <td className="r kh-num">
                        <So n={m.cap} />
                      </td>
                    )}
                    <td className="r kh-num">
                      <So n={m.con} />
                    </td>
                    <td>
                      <TinhTrang m={m} today={today} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={hep ? 6 : 8}>
                  {ds.length} / {ma.length} mã · Về − cấp không phải tồn kho (phiếu xuất
                  từ 04/12 không ghi lệnh)
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </>
  )
}
