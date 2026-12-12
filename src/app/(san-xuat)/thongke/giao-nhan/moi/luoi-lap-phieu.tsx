'use client'

import { useEffect, useRef } from 'react'
import {
  soCumDangGiao,
  tickNhom,
  type CtNhom,
  type CumNhom,
  type SpNhom,
  type TickNhom,
} from '@/lib/pgt-nhom'
import { tiLe } from '@/lib/ton-btp'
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

  if (!d.lsxId) {
    return (
      <div className="sx-grid">
        <div className="pg-emp">
          <b>Chọn lệnh ở ô đầu tiên.</b> Lưới bày các dòng của lệnh đi qua công đoạn giao.
        </div>
      </div>
    )
  }
  if (!d.tuCd) return <BangCap d={d} />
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
  // Vạch Tồn so trong CÙNG CẤP (SP so SP, cụm so cụm, chi tiết so chi tiết).
  const dinh = {
    sp: Math.max(0, ...d.nhom.map((x) => x.on_hand)),
    cum: Math.max(0, ...d.nhom.flatMap((x) => x.cums.map((c) => c.on_hand))),
    ct: Math.max(
      0,
      ...d.nhom.flatMap((x) => x.cums.flatMap((c) => c.cts.map((t) => t.on_hand))),
    ),
  }

  return (
    <>
      <div className="pg-loc">
        <input
          className="tb3-in"
          value={d.loc}
          onChange={(e) => d.setLoc(e.target.value)}
          placeholder="Tìm SP, cụm, chi tiết…"
          aria-label="Lọc dòng"
        />
        <span className="tb3-seg" role="group" aria-label="Dòng bày">
          <button
            type="button"
            className={d.chiConTon ? 'on' : undefined}
            aria-pressed={d.chiConTon}
            onClick={() => d.setChiConTon(true)}
          >
            Còn tồn
          </button>
          <button
            type="button"
            className={!d.chiConTon ? 'on' : undefined}
            aria-pressed={!d.chiConTon}
            onClick={() => d.setChiConTon(false)}
          >
            Tất cả
          </button>
        </span>
        <button type="button" className="sx-btn" onClick={d.moHet}>
          Mở hết
        </button>
        <button type="button" className="sx-btn" onClick={d.gapHet}>
          Gập hết
        </button>
        {d.dongGiao.length > 0 && (
          <button type="button" className="sx-btn" onClick={d.xoaSo}>
            Bỏ chọn
          </button>
        )}
        <span className="n">
          {fmt(d.nhom.length)} SP · {fmt(nCum)} cụm · {fmt(d.hien.length)} /{' '}
          {fmt(d.nguon.length)} dòng
        </span>
      </div>

      <div className="sx-grid">
        <table className="sx-tb sx-pg pg-v2" id={LUOI}>
          <colgroup>
            {/* Bề rộng ở sx.css (.pg-c-*) — co lại khi màn hẹp, cột tên không bị bóp. */}
            <col className="pg-c-ck" />
            <col />
            {d.coQuyCach && <col className="pg-c-qc" />}
            <col className="pg-c-so" />
            <col className="pg-c-so" />
            <col className="pg-c-so" />
            <col className="pg-c-ton" />
            <col className="pg-c-gn" />
            <col className="pg-c-gc" />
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
              <NhomSp key={s.key} s={s} d={d} dinh={dinh} />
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

type Dinh = { sp: number; cum: number; ct: number }

/** Ô Tồn có vạch dữ liệu (bản vẽ RZL2DquF… khung 3) — so trong cùng cấp. */
function Ton({
  unit,
  q,
  max,
  dv = '',
}: {
  unit: string | null
  q: number
  max: number
  dv?: string
}) {
  if (!unit || q <= 0) return <td className="r num empty">{unit ? fmt(q) : '—'}</td>
  return (
    <td className="r num vach">
      <span>
        {fmt(q)}
        {dv}
      </span>
      <i aria-hidden>
        <b style={{ width: `${tiLe(q, max)}%` }} />
      </i>
    </td>
  )
}

/**
 * Chưa chọn tổ giao (Q2 bản vẽ RZL2DquF…, 10/12/2026): bày các CẶP TỔ đang có hàng
 * chờ giao của lệnh — cùng hàm tab Chờ giao. Bấm một hàng = chọn tổ giao; tổ nhận
 * tự điền theo lộ trình khi nguồn tải xong. Công đoạn có hai tổ (Sơn) thì không đoán.
 */
function BangCap({ d }: { d: LapPhieuCtx }) {
  const rows = d.choGiao
  const toCua = (st: string | null) =>
    st ? d.p.teams.filter((t) => t.stage_code === st).map((t) => t.name) : []
  const dinh = new Map<string, number>()
  for (const r of rows ?? [])
    for (const [u, q] of r.ton) dinh.set(u, Math.max(dinh.get(u) ?? 0, q))
  return (
    <div className="sx-grid">
      <div className="pg-emp">
        {rows == null ? (
          'Đang tìm hàng chờ giao của lệnh…'
        ) : rows.length === 0 ? (
          <>
            <b>Lệnh này chưa có hàng làm xong mà chưa giao.</b> Chọn tổ giao ở ô Từ để
            giao trước khi ghi sổ, hoặc ghi sản lượng trước.
          </>
        ) : (
          <>
            <b>Lệnh đang có hàng chờ giao ở {fmt(rows.length)} công đoạn.</b> Bấm một dòng
            để điền Từ → Đến, hoặc chọn tổ ở ô Từ.
          </>
        )}
      </div>
      {rows && rows.length > 0 && (
        <table className="sx-tb pg-cap">
          <colgroup>
            <col style={{ width: 240 }} />
            <col style={{ width: 260 }} />
            <col style={{ width: 70 }} />
            <col style={{ width: 160 }} />
            <col style={{ width: 60 }} />
            <col style={{ width: 28 }} />
          </colgroup>
          <thead>
            <tr>
              <th>Từ tổ · công đoạn</th>
              <th>Đến (kế tiếp theo lộ trình)</th>
              <th className="r">Mục</th>
              <th className="r">Chờ giao</th>
              <th>ĐV</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const tu = toCua(r.stage)
              const den = toCua(r.next_stage)
              return r.ton.map(([u, q], i) => (
                <tr
                  key={`${r.stage}|${u}`}
                  className="d"
                  tabIndex={i === 0 ? 0 : -1}
                  onClick={() => d.chonCap(r.stage)}
                  onKeyDown={(e) => e.key === 'Enter' && d.chonCap(r.stage)}
                >
                  <td>
                    {i === 0 && (
                      <>
                        {tu.join(' / ') || <span className="mut">chưa có tổ</span>}
                        <span className="mut"> · {d.stageLabel(r.stage)}</span>
                      </>
                    )}
                  </td>
                  <td>
                    {i === 0 &&
                      (!r.next_stage ? (
                        <span className="mut">hết lộ trình</span>
                      ) : (
                        <>
                          {den.join(' / ') || d.stageLabel(r.next_stage)}
                          <span className="mut">
                            {' · '}
                            {den.length > 1
                              ? 'chọn một tổ'
                              : den.length === 0
                                ? 'chưa có tổ gắn công đoạn này'
                                : den[0] === d.stageLabel(r.next_stage)
                                  ? ''
                                  : d.stageLabel(r.next_stage)}
                          </span>
                        </>
                      ))}
                  </td>
                  <td className="r num">{i === 0 ? fmt(r.muc) : ''}</td>
                  <td className="r num vach">
                    <span>{fmt(q)}</span>
                    <i aria-hidden>
                      <b style={{ width: `${tiLe(q, dinh.get(u) ?? 0)}%` }} />
                    </i>
                  </td>
                  <td className="mut">{u}</td>
                  <td className="chev">›</td>
                </tr>
              ))
            })}
          </tbody>
        </table>
      )}
    </div>
  )
}

function NhomSp({ s, d, dinh }: { s: SpNhom<SourceRow>; d: LapPhieuCtx; dinh: Dinh }) {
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
          {s.rows[0]?.product_name && (
            <span className="pg-ten"> {s.rows[0].product_name}</span>
          )}
          <span className="mut pg-dem"> · {fmt(s.cums.length)} cụm</span>
        </td>
        {d.coQuyCach && <td />}
        <td className="r num">{so(s.unit, s.need)}</td>
        <td className="r num">{so(s.unit, s.done)}</td>
        <td className={cx('r num', s.shipped === 0 && 'empty')}>
          {so(s.unit, s.shipped)}
        </td>
        <Ton unit={s.unit} q={s.on_hand} max={dinh.sp} />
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
      {mo && s.cums.map((c) => <NhomCum key={c.key} c={c} d={d} dinh={dinh} />)}
    </>
  )
}

function NhomCum({ c, d, dinh }: { c: CumNhom<SourceRow>; d: LapPhieuCtx; dinh: Dinh }) {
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
        <Ton unit={c.unit} q={c.on_hand} max={dinh.cum} />
        {coCon && c.theoCum ? (
          <OSoCum c={c} d={d} />
        ) : coCon ? (
          <td className="r num mut">
            <CtDaChon c={c} n={ctChon.length} mo={mo} d={d} />
          </td>
        ) : (
          <OGiao k={c.key} rows={c.rows} ten={c.cum} on_hand={c.on_hand} d={d} />
        )}
        {coCon && c.theoCum ? (
          <td className="mut">
            <CtDaChon c={c} n={ctChon.length} mo={mo} d={d} />
          </td>
        ) : coCon ? (
          <td />
        ) : (
          <OGhiChu rows={c.rows} ten={c.cum} d={d} />
        )}
      </tr>
      {mo && c.cts.map((t) => <DongCt key={t.key} t={t} d={d} dinh={dinh} />)}
    </>
  )
}

/** "n chi tiết · sửa ›" — mở cụm để xem / sửa từng chi tiết đã điền. */
function CtDaChon({
  c,
  n,
  mo,
  d,
}: {
  c: CumNhom<SourceRow>
  n: number
  mo: boolean
  d: LapPhieuCtx
}) {
  if (n === 0) return null
  if (mo) return <>{fmt(n)} chi tiết</>
  return (
    <button type="button" className="lnk" onClick={() => d.latCum(c.key)}>
      {fmt(n)} chi tiết · sửa ›
    </button>
  )
}

/**
 * Ô SỐ CỤM (bộ) ở dòng cụm (12/12/2026): gõ 300 → mỗi chi tiết = 300 × định mức / cụm,
 * rải xuống đợt. Sửa tay một chi tiết thì ô này trống lại (số không còn đúng "n cụm").
 */
function OSoCum({ c, d }: { c: CumNhom<SourceRow>; d: LapPhieuCtx }) {
  const k = c.key + '#n'
  const n = soCumDangGiao(c, d.giao)
  const v = d.cumNhap?.key === k ? d.cumNhap.v : n != null ? String(n) : ''
  const dv = c.theoCum === 'bo' ? 'bộ' : 'cụm'
  return (
    <td className="r ed pg-socum">
      <input
        id={oCum(k)}
        className="sx-cell num"
        type="text"
        inputMode="numeric"
        value={v}
        onChange={(e) => d.goSoCum(c, e.target.value)}
        onBlur={d.roiCum}
        onKeyDown={d.xuong}
        aria-label={`Số ${dv} ${c.cum} — tự tính số từng chi tiết theo định mức`}
        title={`Gõ số ${dv}: mỗi chi tiết = số ${dv} × định mức / ${dv}`}
      />
      <span className="dv" aria-hidden>
        {dv}
      </span>
    </td>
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

function DongCt({ t, d, dinh }: { t: CtNhom<SourceRow>; d: LapPhieuCtx; dinh: Dinh }) {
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
      <Ton unit={t.unit} q={t.on_hand} max={dinh.ct} dv={dv} />
      <OGiao k={t.key} rows={t.rows} ten={t.name} on_hand={t.on_hand} d={d} />
      <OGhiChu rows={t.rows} ten={t.name} d={d} />
    </tr>
  )
}
