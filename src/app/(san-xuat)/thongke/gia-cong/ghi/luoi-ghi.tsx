'use client'

import type { KeyboardEvent } from 'react'
import { LY_DO_TRA } from '@/lib/gia-cong-so'
import { cx } from '../gia-cong.shared'
import type { GhiCtx, HangGhi } from './useGhiPhieu'

/** Enter / ↓ xuống ô cùng cột hàng dưới, ↑ lên — như Excel. Tab đi ngang (mặc định). */
function diChuyen(e: KeyboardEvent<HTMLInputElement>) {
  const el = e.currentTarget
  const r = Number(el.dataset.r)
  const c = el.dataset.c
  const buoc =
    e.key === 'Enter' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
  if (!buoc) return
  const toi = document.querySelector<HTMLInputElement>(
    `input[data-c="${c}"][data-r="${r + buoc}"]`,
  )
  if (toi) {
    e.preventDefault()
    toi.focus()
    toi.select()
  }
}

/**
 * Lưới Ghi phiếu: hàng = phương án mở của điểm (+ khoản chưa có phương án). Cột số đổi
 * theo loại phiếu: nhận (Đạt · Lỗi về · Trả nguyên + lý do — B3), giao (Giao), chuyển ("Số A giao" · "Số B nhận",
 * tên thật của hai điểm). UX vòng 1 U2 (bản vẽ X4XzD4mFanXSSnZUo61DKR): ô gõ có viền, cột
 * "Còn sau phiếu" chạy theo số gõ, dòng thêm khoản nằm cuối lưới và mở hộp chọn khi bấm.
 */
export function LuoiGhi({ d }: { d: GhiCtx }) {
  const tenA = d.tenGon(d.diem) ?? 'điểm đi'
  const tenB = d.tenGon(d.diemDen) ?? 'điểm đến'
  const cot =
    d.loai === 'nhan'
      ? [
          { f: 'qty' as const, t: 'Đạt' },
          { f: 'defect' as const, t: 'Lỗi về' },
          { f: 'tra' as const, t: 'Trả nguyên' },
        ]
      : d.loai === 'giao'
        ? [{ f: 'qty' as const, t: 'Giao' }]
        : [
            { f: 'qty' as const, t: `Số ${tenA} giao` },
            { f: 'signed' as const, t: `Số ${tenB} nhận` },
          ]
  const nhan = d.loai === 'nhan'
  const nCot = 6 + cot.length + (d.loai === 'chuyen' || nhan ? 1 : 0)

  if (!d.diem)
    return (
      <div className="sx-grid">
        <div className="sx-rong">
          <b>Chọn điểm gia công ở dải trên.</b>
          <p>Lưới bày các khoản đang mở của điểm đó để gõ số theo giấy điểm mang tới.</p>
        </div>
      </div>
    )

  return (
    <div className="sx-grid">
      <table className="sx-tb gc-ghi" style={{ minWidth: 960 }}>
        <colgroup>
          <col style={{ width: 132 }} />
          <col />
          <col style={{ width: 140 }} />
          <col style={{ width: 76 }} />
          {d.loai === 'chuyen' && <col style={{ width: 130 }} />}
          {cot.map((c) => (
            <col
              key={c.f}
              style={{
                width: d.loai === 'chuyen' ? 132 : nhan ? (c.f === 'tra' ? 98 : 80) : 96,
              }}
            />
          ))}
          {nhan && <col style={{ width: 138 }} />}
          <col style={{ width: 118 }} />
          <col style={{ width: 190 }} />
        </colgroup>
        <thead>
          <tr>
            <th>Lệnh</th>
            <th>Mã · cụm</th>
            <th>Khoảng</th>
            <th className="r">Ở điểm</th>
            {d.loai === 'chuyen' && <th>Sang {tenB} làm</th>}
            {cot.map((c) => (
              <th key={c.f} className="r" title={c.t}>
                {c.t}
              </th>
            ))}
            {nhan && (
              <th title="Hàng chưa làm điểm trả về — không cộng sản lượng, về lại công đoạn liền trước khoảng">
                Lý do trả
              </th>
            )}
            <th
              className="r"
              title={
                d.loai === 'giao'
                  ? 'Ở điểm + giao'
                  : d.loai === 'nhan'
                    ? 'Ở điểm − đạt − lỗi về − trả nguyên'
                    : `Ở ${tenA} − số ${tenA} giao (hoặc số ${tenB} nhận nếu lớn hơn)`
              }
            >
              Còn sau phiếu
            </th>
            <th>Ghi chú dòng</th>
          </tr>
        </thead>
        <tbody>
          {d.hang.length === 0 && (
            <tr>
              <td colSpan={nCot} className="mut o-rong">
                {d.loai === 'giao' ? (
                  <>
                    <b>Điểm này chưa có phương án mở.</b> Bấm &ldquo;＋ Thêm khoản chưa có
                    phương án&rdquo; bên dưới — lưu là tự tạo phương án.
                  </>
                ) : (
                  <>
                    <b>Điểm này không còn hàng ở điểm.</b>{' '}
                    {d.an > 0 && (
                      <button
                        type="button"
                        className="lnk"
                        onClick={() => d.setHienHet(true)}
                      >
                        Hiện cả {d.an} khoản đã đủ / chưa giao
                      </button>
                    )}{' '}
                    Nhận khoản chưa ghi giao thì thêm khoản chưa có phương án.
                  </>
                )}
              </td>
            </tr>
          )}
          {d.hang.map((h, r) => (
            <Hang key={h.key} d={d} h={h} r={r} cot={cot} />
          ))}
          <DongMoi d={d} nCot={nCot} />
        </tbody>
        {d.an > 0 && d.hang.length > 0 && (
          <tfoot>
            <tr>
              <td colSpan={nCot}>
                <button
                  type="button"
                  className="lnk mut"
                  onClick={() => d.setHienHet(!d.hienHet)}
                >
                  {d.hienHet
                    ? 'Ẩn khoản không còn hàng ở điểm'
                    : `Hiện cả ${d.an} khoản không còn hàng ở điểm`}
                </button>
              </td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}

function Hang({
  d,
  h,
  r,
  cot,
}: {
  d: GhiCtx
  h: HangGhi
  r: number
  cot: { f: 'qty' | 'defect' | 'tra' | 'signed'; t: string }[]
}) {
  const v = d.oCua(h.key)
  const x = d.n(h)
  const vuot = d.vuot(h)
  const den = d.denCua(h)
  const sau = d.conSau(h)
  const go = d.daGo.includes(h)
  return (
    <tr className={cx('d', vuot > 0 && 'gc-vuot')}>
      <td className="ma">{h.lsx_code}</td>
      <td>
        <span className="ma">{h.product_code}</span> · {h.cluster_name ?? 'Cả SP'}
        {h.moi && (
          <>
            <span className="pill b" title="Lưu là tự tạo phương án (Q2)">
              mới
            </span>{' '}
            <button
              type="button"
              className="lnk mut"
              onClick={() => h.moi && d.moi.bo(h.moi.uid)}
            >
              bỏ
            </button>
          </>
        )}
      </td>
      <td>{d.khoangCua(h)}</td>
      <td className={cx('r num', h.con < 0 && 'stop')}>
        {h.plan_id ? d.fmt(h.con) : <span className="empty">—</span>}
      </td>
      {d.loai === 'chuyen' && (
        <td className={cx(!den && 'mut')}>
          {den ? d.khoangCua(den) : 'không còn công đoạn sau'}
        </td>
      )}
      {cot.map((c) => {
        const sai = Number.isNaN(c.f === 'signed' ? (x.signed ?? 0) : x[c.f])
        return (
          <td key={c.f} className="r ed go">
            <input
              id={c === cot[0] ? `gc-q-${h.key}` : undefined}
              className={cx(
                'sx-cell num',
                v[c.f].trim() && 'co',
                c === cot[0] && vuot > 0 && 'vuot',
                sai && 'sai',
              )}
              inputMode="decimal"
              data-r={r}
              data-c={c.f}
              value={v[c.f]}
              aria-label={`${c.t} — ${d.tenHang(h)}`}
              aria-invalid={sai || undefined}
              onKeyDown={diChuyen}
              onChange={(e) => d.go(h.key, c.f, e.target.value)}
            />
            {c === cot[0] && vuot > 0 && (
              <span className="gc-vuot-t">vượt {d.fmt(vuot)}</span>
            )}
          </td>
        )
      })}
      {d.loai === 'nhan' && (
        <td className="ed go">
          <select
            id={`gc-ly-${h.key}`}
            className={cx('sx-cell', v.lyDo && 'co', x.tra > 0 && !v.lyDo && 'sai')}
            value={v.lyDo}
            aria-label={`Lý do trả — ${d.tenHang(h)}`}
            aria-invalid={(x.tra > 0 && !v.lyDo) || undefined}
            onChange={(e) => d.go(h.key, 'lyDo', e.target.value)}
          >
            <option value="">{x.tra > 0 ? 'Chọn lý do…' : '—'}</option>
            {LY_DO_TRA.map((l) => (
              <option key={l.key} value={l.key}>
                {l.label}
              </option>
            ))}
          </select>
        </td>
      )}
      <td className={cx('r num', go && 'b', sau != null && sau < 0 && 'stop')}>
        {sau == null ? (
          <span className="stop" title="Có ô gõ sai">
            ?
          </span>
        ) : go || h.plan_id ? (
          d.fmt(sau)
        ) : (
          <span className="empty">—</span>
        )}
      </td>
      <td className="ed go">
        <input
          className={cx('sx-cell', v.note.trim() && 'co')}
          data-r={r}
          data-c="note"
          value={v.note}
          maxLength={300}
          aria-label={`Ghi chú — ${d.tenHang(h)}`}
          onKeyDown={diChuyen}
          onChange={(e) => d.go(h.key, 'note', e.target.value)}
        />
      </td>
    </tr>
  )
}

/**
 * Khoản chưa có phương án (Q2): một dòng cuối lưới "+ Thêm khoản chưa có phương án…";
 * bấm mới mở hộp chọn lệnh → mã → cụm → khoảng (UX vòng 1 U2 — trước đó năm ô chọn nằm
 * sẵn giữa lưới).
 */
function DongMoi({ d, nCot }: { d: GhiCtx; nCot: number }) {
  const m = d.moi
  const sp = m.phamVi?.find((x) => x.product_code === m.ma)
  if (!m.mo)
    return (
      <tr className="gc-moi">
        <td colSpan={nCot}>
          <button type="button" className="gc-them" onClick={() => m.setMo(true)}>
            ＋ Thêm khoản chưa có phương án…
          </button>
        </td>
      </tr>
    )
  return (
    <tr className="gc-moi mo">
      <td colSpan={nCot}>
        <div className="gc-moi-r">
          <b>Khoản chưa có phương án</b>
          <select
            value={m.lsx}
            onChange={(e) => m.chonLsx(e.target.value)}
            aria-label="Lệnh"
            autoFocus
          >
            <option value="">lệnh…</option>
            {d.p.lenh.map((l) => (
              <option key={l.id} value={l.id}>
                {l.code}
              </option>
            ))}
          </select>
          <select
            value={m.ma}
            onChange={(e) => m.setMa(e.target.value)}
            disabled={!m.phamVi}
            aria-label="Mã SP"
          >
            <option value="">{m.dangTai ? 'đang tải…' : 'mã SP…'}</option>
            {m.phamVi?.map((x) => (
              <option key={x.product_code} value={x.product_code}>
                {x.product_code} · {x.product_name}
              </option>
            ))}
          </select>
          <select
            value={m.cum}
            onChange={(e) => m.setCum(e.target.value)}
            disabled={!sp}
            aria-label="Cụm"
          >
            <option value="">Cả SP</option>
            {sp?.clusters.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={m.tu}
            onChange={(e) => m.setTu(e.target.value)}
            aria-label="Từ công đoạn"
          >
            <option value="">từ…</option>
            {d.p.stages.map((s) => (
              <option key={s.code} value={s.code}>
                {s.label}
              </option>
            ))}
          </select>
          <select
            value={m.den}
            onChange={(e) => m.setDen(e.target.value)}
            aria-label="Đến công đoạn"
          >
            <option value="">đến…</option>
            {d.p.stages.map((s) => (
              <option key={s.code} value={s.code}>
                {s.label}
              </option>
            ))}
          </select>
          <button type="button" className="sx-btn p" onClick={m.them}>
            Thêm vào lưới
          </button>
          <button type="button" className="sx-btn" onClick={() => m.setMo(false)}>
            Thôi
          </button>
          {m.loi && <span className="stop">{m.loi}</span>}
          <span className="mut">Lưu phiếu là tự tạo phương án cho khoản này.</span>
        </div>
      </td>
    </tr>
  )
}
