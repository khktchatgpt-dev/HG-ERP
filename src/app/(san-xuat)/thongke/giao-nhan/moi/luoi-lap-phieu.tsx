'use client'

import { useEffect, useRef } from 'react'
import {
  tickNhom,
  type CtNhom,
  type CumNhom,
  type SpNhom,
  type TickNhom,
} from '@/lib/pgt-nhom'
import { cx, fmt, num, type SourceRow } from '../giao-nhan.shared'
import { LUOI, oCum, type LapPhieuCtx } from './useLapPhieu'

/**
 * Dải lọc + lưới gom SP → cụm → chi tiết (v2, bản vẽ CS3hYfLiUC4cRT3DyRWD7c, duyệt
 * Q1–Q5 03/12/2026). Số Cần · Xong · Đã giao · Tồn chỉ để tham chiếu (cùng
 * `wipNumbers` với Ghi sản lượng); "Giao nay" + ghi chú là ô gõ. Tick ở dòng
 * cụm / SP chọn cả nhóm. Đợt xuất KHÔNG bày (03/12): một chi tiết một dòng, số gõ rải xuống các dòng lệnh. Enter = ô dưới.
 */
export function LuoiLapPhieu({ d }: { d: LapPhieuCtx }) {
  const cd = d.stageLabel(d.tuCd)

  if (!d.lsxId || !d.tuCd) {
    return (
      <div className="sx-grid">
        <div className="sx-fine">
          {!d.tuCd
            ? 'Chọn tổ giao ở ô “Từ”.'
            : 'Chọn lệnh — lưới bày các dòng của lệnh đi qua công đoạn giao.'}
        </div>
      </div>
    )
  }
  if (d.nguonLoi) return <div className="sx-err">{d.nguonLoi}</div>
  if (d.nguon == null) {
    return (
      <div className="sx-grid">
        <div className="sx-fine">Đang tải dòng của lệnh…</div>
      </div>
    )
  }
  if (d.nguon.length === 0) {
    return (
      <div className="sx-grid">
        <div className="sx-fine">
          Lệnh này không có dòng nào đi qua <b>{cd}</b> — chọn tổ giao khác, hoặc xem lộ
          trình của lệnh ở Lộ trình công đoạn.
        </div>
      </div>
    )
  }

  const nCum = d.nhom.reduce((a, s) => a + s.cums.length, 0)
  // Chỉ Phôi giao CHI TIẾT; từ Hàn trở đi mỗi dòng là cả cụm — tiêu đề nói đúng thứ đang giao.
  const coChiTiet = d.nguon.some((r) => r.kind === 'part')
  const nCot = d.coQuyCach ? 9 : 8
  const dvTxt = d.dvChung ? ` (${d.dvChung})` : ''
  // Đếm phần ĐANG CHỌN để chân bảng nói rõ tổng gồm gì.
  const cumChon = d.nhom.flatMap((s) =>
    s.cums.filter((c) => c.rows.some((r) => r.component_id in d.giao)),
  )
  const spChon = new Set(cumChon.map((c) => c.sp)).size

  return (
    <>
      <div className="sx-hc">
        <label className="c" style={{ width: 260 }}>
          Lọc
          <input
            value={d.loc}
            onChange={(e) => d.setLoc(e.target.value)}
            placeholder="SP, cụm, chi tiết…"
            style={{ flex: 1 }}
          />
        </label>
        <label className="c">
          <input
            type="checkbox"
            checked={d.chiConTon}
            onChange={(e) => d.setChiConTon(e.target.checked)}
          />
          còn tồn
        </label>
        <button type="button" className="lnk" onClick={d.moHet}>
          Mở hết
        </button>
        <button type="button" className="lnk" onClick={d.gapHet}>
          Gập hết
        </button>
        {d.dongGiao.length > 0 && (
          <button type="button" className="lnk mut" onClick={d.xoaSo}>
            Bỏ chọn tất cả
          </button>
        )}
        <span className="sp mut num">
          {fmt(d.nhom.length)} SP · {fmt(nCum)} cụm · {fmt(d.hien.length)} /{' '}
          {fmt(d.nguon.length)} dòng
        </span>
      </div>

      <div className="sx-grid">
        <table className="sx-tb sx-pg pg-v2" id={LUOI}>
          <colgroup>
            <col style={{ width: 34 }} />
            <col />
            {d.coQuyCach && <col style={{ width: 150 }} />}
            <col style={{ width: 78 }} />
            <col style={{ width: 78 }} />
            <col style={{ width: 78 }} />
            <col style={{ width: 92 }} />
            <col style={{ width: 104 }} />
            <col style={{ width: 170 }} />
          </colgroup>
          <thead>
            <tr>
              <th className="g" title="Tick cụm / SP chọn cả nhóm — số mặc định = tồn">
                ✓
              </th>
              <th>{coChiTiet ? 'SP · cụm · chi tiết' : 'SP · cụm'}</th>
              {d.coQuyCach && <th>Quy cách</th>}
              <th className="r">Cần</th>
              <th className="r" title={`Xong ở ${cd} (sổ chính thức)`}>
                Xong
              </th>
              <th className="r">Đã giao</th>
              <th className="r">Tồn{dvTxt}</th>
              <th className="r g">Giao nay</th>
              <th className="g">Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            {d.nhom.length === 0 && (
              <tr>
                <td colSpan={nCot} className="mut">
                  {d.chiConTon
                    ? `Không cụm nào còn tồn ở ${cd} trong bộ lọc này — bỏ “còn tồn” để giao trước khi ghi sổ, hoặc ghi sổ ${cd} trước.`
                    : 'Không dòng nào khớp bộ lọc — xoá chữ lọc hoặc chọn đợt khác.'}
                </td>
              </tr>
            )}
            {d.nhom.map((s) => (
              <NhomSp key={s.key} s={s} d={d} />
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td />
              <td colSpan={nCot - 4}>
                {d.dongGiao.length === 0 ? (
                  'Chưa chọn dòng nào'
                ) : (
                  <>
                    Đang chọn: {fmt(cumChon.length)} cụm ở {fmt(spChon)} SP ·{' '}
                    {fmt(d.soMuc)} mục
                  </>
                )}
                <span className="mut">
                  {' '}
                  — tổng không gồm dòng bỏ tick · không cộng chi tiết với cụm
                </span>
              </td>
              <td />
              <td className="r num">
                {d.tongTheoDv.length === 0
                  ? '—'
                  : d.tongTheoDv.map(([dv, n]) => `${fmt(n)} ${dv}`).join(' · ')}
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  )
}

/** Ô tick ba trạng thái (hết · một phần · không) — `indeterminate` chỉ đặt được qua DOM. */
function Tick({
  st,
  onChange,
  label,
}: {
  st: TickNhom
  onChange: () => void
  label: string
}) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = st === 'mot_phan'
  }, [st])
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={st === 'het'}
      onChange={onChange}
      aria-label={label}
    />
  )
}

const so = (unit: string | null, n: number) => (unit ? fmt(n) : '—')

function NhomSp({ s, d }: { s: SpNhom<SourceRow>; d: LapPhieuCtx }) {
  const mo = d.spMo(s.key)
  const st = tickNhom(s.rows, d.giao)
  const chon = s.rows.filter((r) => r.component_id in d.giao)
  const chonTong = s.unit ? chon.reduce((a, r) => a + num(d.giao[r.component_id]), 0) : 0
  return (
    <>
      <tr className="pg-sp">
        <td className="pg-tick">
          <Tick
            st={st}
            onChange={() =>
              d.latNhom(s.rows, {
                sp: s.key,
                cums: s.cums.filter((c) => !c.motThu).map((c) => c.key),
              })
            }
            label={`Chọn cả SP ${s.sp}`}
          />
        </td>
        <td>
          <button
            type="button"
            className="pg-lat"
            onClick={() => d.latSp(s.key)}
            aria-expanded={mo}
          >
            {mo ? '▾' : '▸'} {s.sp}
          </button>
          <span className="mut pg-dem"> · {fmt(s.cums.length)} cụm</span>
        </td>
        {d.coQuyCach && <td />}
        <td className="r num">{so(s.unit, s.need)}</td>
        <td className="r num">{so(s.unit, s.done)}</td>
        <td className={cx('r num', s.shipped === 0 && 'empty')}>
          {so(s.unit, s.shipped)}
        </td>
        <td className="r num">{so(s.unit, s.on_hand)}</td>
        <td className="r num">
          {chon.length === 0 ? (
            ''
          ) : mo ? (
            s.unit ? (
              fmt(chonTong)
            ) : (
              `${fmt(chon.length)} dòng`
            )
          ) : (
            <button
              type="button"
              className="lnk"
              onClick={() => d.latSp(s.key)}
              title="Mở SP để sửa số từng cụm / đợt"
            >
              {s.unit ? fmt(chonTong) : `${fmt(chon.length)} dòng`} · sửa ›
            </button>
          )}
        </td>
        <td />
      </tr>
      {mo && s.cums.map((c) => <NhomCum key={c.key} c={c} d={d} />)}
    </>
  )
}

function NhomCum({ c, d }: { c: CumNhom<SourceRow>; d: LapPhieuCtx }) {
  // Cụm là chính thứ giao (Hàn trở đi) → gõ thẳng ở dòng cụm, không có gì để mở.
  const coCon = !c.motThu
  const mo = coCon && d.cumDangMo(c.key)
  const st = tickNhom(c.rows, d.giao)
  const ctChon = c.cts.filter((t) => t.rows.some((r) => r.component_id in d.giao))
  const lac = c.rows.some((r) => d.lacTuyen(r))
  return (
    <>
      <tr className={cx('pg-cum', st !== 'khong' && 'pg-chon')}>
        <td className="pg-tick">
          <Tick
            st={st}
            onChange={() => d.latNhom(c.rows, { sp: c.sp, cums: coCon ? [c.key] : [] })}
            label={`Chọn cả ${c.cum}`}
          />
        </td>
        <td title={c.cum}>
          {coCon ? (
            <button
              type="button"
              className="pg-lat"
              onClick={() => d.latCum(c.key)}
              aria-expanded={mo}
            >
              {mo ? '▾' : '▸'} {c.cum}
            </button>
          ) : (
            c.cum
          )}
          {coCon && <span className="mut pg-dem"> · {fmt(c.cts.length)} chi tiết</span>}
          {lac && (
            <span className="pg-lac" title="Có dòng ngoài lộ trình">
              {' '}
              ↷ lộ trình: {d.stageLabel(c.rows.find((r) => d.lacTuyen(r))!.next_stage)}
            </span>
          )}
        </td>
        {d.coQuyCach && <td />}
        <td className="r num">{so(c.unit, c.need)}</td>
        <td className="r num">{so(c.unit, c.done)}</td>
        <td className={cx('r num', c.shipped === 0 && 'empty')}>
          {so(c.unit, c.shipped)}
        </td>
        <td className={cx('r num', c.unit && c.on_hand <= 0 && 'empty')}>
          {so(c.unit, c.on_hand)}
        </td>
        {coCon ? (
          <td className="r num mut">
            {ctChon.length === 0 ? (
              ''
            ) : mo ? (
              `${fmt(ctChon.length)} chi tiết`
            ) : (
              <button type="button" className="lnk" onClick={() => d.latCum(c.key)}>
                {fmt(ctChon.length)} chi tiết · sửa ›
              </button>
            )}
          </td>
        ) : (
          <OGiao k={c.key} rows={c.rows} ten={c.cum} on_hand={c.on_hand} d={d} />
        )}
        {coCon ? <td /> : <OGhiChu rows={c.rows} ten={c.cum} d={d} />}
      </tr>
      {mo && c.cts.map((t) => <DongCt key={t.key} t={t} d={d} />)}
    </>
  )
}

/**
 * Ô "Giao nay" của MỘT thứ (chi tiết, hoặc cụm khi cụm là thứ giao) — số gõ ở
 * đây rải xuống các dòng lệnh bên dưới (`raiSo`, sớm trước). Đợt xuất KHÔNG
 * bày: giao tổ không theo đợt (chủ dự án 03/12/2026).
 */
function OGiao({
  k,
  rows,
  ten,
  on_hand,
  d,
}: {
  k: string
  rows: SourceRow[]
  ten: string
  on_hand: number
  d: LapPhieuCtx
}) {
  const chon = rows.filter((r) => r.component_id in d.giao)
  const tong = chon.reduce((a, r) => a + num(d.giao[r.component_id]), 0)
  const v = d.cumNhap?.key === k ? d.cumNhap.v : chon.length ? String(tong) : ''
  const over = tong - on_hand > 0.001
  return (
    <td className={cx('r ed', over && 'warn')}>
      <input
        id={oCum(k)}
        className="sx-cell num"
        type="text"
        inputMode="decimal"
        value={v}
        placeholder={chon.length && !v ? 'gõ số' : undefined}
        onChange={(e) => d.goCum(k, rows, e.target.value)}
        onBlur={d.roiCum}
        onKeyDown={d.xuong}
        aria-label={`Giao ${ten}`}
        title={over ? `Vượt tồn ${fmt(on_hand)} — vẫn gửi được` : undefined}
      />
    </td>
  )
}

/** Ghi chú của một thứ — ghi vào mọi dòng lệnh bên dưới nó. */
function OGhiChu({ rows, ten, d }: { rows: SourceRow[]; ten: string; d: LapPhieuCtx }) {
  return (
    <td className="ed">
      <input
        className="sx-cell"
        type="text"
        value={d.ghiChu[rows[0].component_id] ?? ''}
        onChange={(e) =>
          d.setGhiChu((g) => {
            const x = { ...g }
            for (const r of rows) x[r.component_id] = e.target.value
            return x
          })
        }
        maxLength={200}
        aria-label={`Ghi chú ${ten}`}
      />
    </td>
  )
}

function DongCt({ t, d }: { t: CtNhom<SourceRow>; d: LapPhieuCtx }) {
  const st = tickNhom(t.rows, d.giao)
  const lac = t.rows.some((r) => num(d.giao[r.component_id]) > 0 && d.lacTuyen(r))
  const dv = d.dvChung ? '' : ` ${t.unit ?? ''}`
  return (
    <tr className={cx('d pg-dot-r', st !== 'khong' && 'pg-chon')}>
      <td className="pg-tick">
        <Tick st={st} onChange={() => d.latNhom(t.rows)} label={`Chọn giao ${t.name}`} />
      </td>
      <td className="pg-dot" title={t.name}>
        {t.name}
        {lac && (
          <span className="pg-lac" title="Ngoài lộ trình">
            {' '}
            ↷ {d.stageLabel(t.rows.find((r) => d.lacTuyen(r))!.next_stage)}
          </span>
        )}
      </td>
      {d.coQuyCach && (
        <td className="ma mut" title={t.spec ?? undefined}>
          {t.spec ?? '—'}
        </td>
      )}
      <td className="r num">{so(t.unit, t.need)}</td>
      <td className={cx('r num', t.done === 0 && 'empty')}>{so(t.unit, t.done)}</td>
      <td className={cx('r num', t.shipped === 0 && 'empty')}>{so(t.unit, t.shipped)}</td>
      <td className={cx('r num', t.on_hand <= 0 && 'empty')}>
        {so(t.unit, t.on_hand)}
        {dv}
      </td>
      <OGiao k={t.key} rows={t.rows} ten={t.name} on_hand={t.on_hand} d={d} />
      <OGhiChu rows={t.rows} ten={t.name} d={d} />
    </tr>
  )
}
