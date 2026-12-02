'use client'

import { cx, fmt, num } from '../giao-nhan.shared'
import { oGiao, type LapPhieuCtx } from './useLapPhieu'

/**
 * Dải lọc + lưới dòng của lệnh đi qua công đoạn giao (bản vẽ mục B). Số Cần ·
 * Xong · Đã giao · Tồn chỉ để tham chiếu (cùng `wipNumbers` với Ghi sản lượng);
 * "Giao nay" + ghi chú dòng là hai ô gõ. Enter = xuống dòng dưới.
 */
export function LuoiLapPhieu({ d }: { d: LapPhieuCtx }) {
  const cd = d.stageLabel(d.tuCd)
  const xuong = (i: number) => (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    document.getElementById(oGiao(i + 1))?.focus()
  }

  if (!d.lsxId || !d.tuCd) {
    return (
      <div className="sx-grid">
        <div className="sx-fine">
          {!d.tuCd
            ? 'Chọn tổ giao (và công đoạn giao nếu tổ chưa gắn) ở dải trên.'
            : 'Chọn lệnh ở dải trên — lưới bày các dòng của lệnh đi qua công đoạn giao.'}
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
          Lệnh này không có dòng nào đi qua <b>{cd}</b> — chọn công đoạn giao khác, hoặc
          xem lộ trình của lệnh ở Lộ trình công đoạn.
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="sx-hc">
        <label className="c">
          SP
          <select
            value={d.sp}
            onChange={(e) => {
              d.setSp(e.target.value)
              d.setCum('')
            }}
          >
            <option value="">tất cả ({fmt(d.dsSp.length)})</option>
            {d.dsSp.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        {d.dsDot.length > 1 && (
          <label className="c">
            Đợt
            <select value={d.dot} onChange={(e) => d.setDot(e.target.value)}>
              <option value="">tất cả ({fmt(d.dsDot.length)})</option>
              {d.dsDot.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="c">
          Cụm
          <select value={d.cum} onChange={(e) => d.setCum(e.target.value)}>
            <option value="">tất cả</option>
            {d.dsCum.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        <label className="c" style={{ flex: 1, minWidth: 160 }}>
          Lọc
          <input
            value={d.loc}
            onChange={(e) => d.setLoc(e.target.value)}
            placeholder="chi tiết, quy cách…"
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
        <button type="button" className="sx-btn" onClick={d.giaoHetTon}>
          Giao hết tồn các dòng đang hiện
        </button>
        {d.dongGiao.length > 0 && (
          <button type="button" className="lnk mut" onClick={d.xoaSo}>
            Xoá số đã gõ
          </button>
        )}
        <span className="sp mut num">
          {fmt(d.hien.length)} / {fmt(d.nguon.length)} dòng
        </span>
      </div>

      <div className="sx-grid">
        <table className="sx-tb sx-pg">
          <colgroup>
            <col style={{ width: 92 }} />
            <col style={{ width: 104 }} />
            <col />
            <col style={{ width: 128 }} />
            <col style={{ width: 40 }} />
            <col style={{ width: 66 }} />
            <col style={{ width: 66 }} />
            <col style={{ width: 70 }} />
            <col style={{ width: 66 }} />
            <col style={{ width: 80 }} />
            <col style={{ width: 120 }} />
          </colgroup>
          <thead>
            <tr>
              <th>Mã SP</th>
              <th>Đợt</th>
              <th>Cụm · chi tiết</th>
              <th>Quy cách</th>
              <th title="Đơn vị tính">ĐV</th>
              <th className="r">Cần</th>
              <th className="r" title={`Xong ở ${cd} (sổ chính thức)`}>
                Xong
              </th>
              <th className="r">Đã giao</th>
              <th className="r">Tồn</th>
              <th className="r g">Giao nay</th>
              <th className="g">Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            {d.hien.length === 0 && (
              <tr>
                <td colSpan={11} className="mut">
                  {d.chiConTon
                    ? `Không dòng nào còn tồn ở ${cd} trong bộ lọc này — bỏ “còn tồn” để giao trước khi ghi sổ, hoặc ghi sổ ${cd} trước.`
                    : 'Không dòng nào khớp bộ lọc — xoá chữ lọc hoặc chọn SP / cụm khác.'}
                </td>
              </tr>
            )}
            {d.hien.map((r, i) => {
              const v = d.giao[r.component_id] ?? ''
              const over = num(v) - r.on_hand > 0.001
              const lac = num(v) > 0 && d.lacTuyen(r)
              const dv = r.unit ?? (r.kind === 'assembly' ? 'cụm' : 'cái')
              return (
                <tr key={r.component_id} className="d">
                  <td className="ma">{r.product_code}</td>
                  <td className="mut pg-dot" title={r.dot ?? undefined}>
                    {r.dot ?? '—'}
                  </td>
                  <td title={r.cluster ? `${r.cluster} · ${r.name}` : r.name}>
                    {r.cluster && <span className="mut">{r.cluster} · </span>}
                    {r.name}
                    {lac && (
                      <span className="pg-lac" title="Ngoài lộ trình">
                        {' '}
                        ↷ lộ trình: {d.stageLabel(r.next_stage)}
                      </span>
                    )}
                  </td>
                  <td className="ma mut" title={r.spec ?? undefined}>
                    {r.spec ?? '—'}
                  </td>
                  <td>{dv}</td>
                  <td className="r num">{fmt(r.need)}</td>
                  <td className={cx('r num', r.done === 0 && 'empty')}>{fmt(r.done)}</td>
                  <td className={cx('r num', r.shipped === 0 && 'empty')}>
                    {fmt(r.shipped)}
                  </td>
                  <td className={cx('r num', r.on_hand <= 0 && 'empty')}>
                    {fmt(r.on_hand)}
                  </td>
                  <td className={cx('r ed', over && 'warn')}>
                    <input
                      id={oGiao(i)}
                      className="sx-cell num"
                      type="text"
                      inputMode="decimal"
                      value={v}
                      placeholder={r.on_hand > 0 ? fmt(r.on_hand) : ''}
                      onChange={(e) =>
                        d.setGiao((g) => ({ ...g, [r.component_id]: e.target.value }))
                      }
                      onKeyDown={xuong(i)}
                      aria-label={`Giao ${r.name}`}
                      title={
                        over ? `Vượt tồn ${fmt(r.on_hand)} — vẫn gửi được` : undefined
                      }
                    />
                  </td>
                  <td className="ed">
                    <input
                      className="sx-cell"
                      type="text"
                      value={d.ghiChu[r.component_id] ?? ''}
                      onChange={(e) =>
                        d.setGhiChu((g) => ({ ...g, [r.component_id]: e.target.value }))
                      }
                      maxLength={200}
                      aria-label={`Ghi chú ${r.name}`}
                    />
                  </td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={9}>
                {fmt(d.dongGiao.length)} dòng giao
                <span className="mut">
                  {' '}
                  · gợi ý ô trống = tồn · vượt tồn chỉ cảnh báo · không cộng chi tiết với
                  cụm
                </span>
              </td>
              <td className="r num" colSpan={2} style={{ textAlign: 'left' }}>
                {d.tongTheoDv.length === 0
                  ? '—'
                  : d.tongTheoDv.map(([dv, n]) => `${fmt(n)} ${dv}`).join(' · ')}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  )
}
