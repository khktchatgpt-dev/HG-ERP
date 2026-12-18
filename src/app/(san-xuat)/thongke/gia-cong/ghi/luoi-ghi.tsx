'use client'

import type { KeyboardEvent } from 'react'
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
 * Lưới Ghi phiếu: hàng = phương án mở của điểm (+ dòng ngoài phương án). Cột số đổi
 * theo loại phiếu: nhận (Đạt · Lỗi về), giao (Giao), chuyển (A báo giao · B ký nhận).
 */
export function LuoiGhi({ d }: { d: GhiCtx }) {
  const cot =
    d.loai === 'nhan'
      ? [
          { f: 'qty' as const, t: 'Đạt' },
          { f: 'defect' as const, t: 'Lỗi về' },
        ]
      : d.loai === 'giao'
        ? [{ f: 'qty' as const, t: 'Giao' }]
        : [
            { f: 'qty' as const, t: 'A báo giao' },
            { f: 'signed' as const, t: 'B ký nhận' },
          ]
  const nCot = 6 + cot.length + (d.loai === 'chuyen' ? 1 : 0)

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
          <col style={{ width: 120 }} />
          <col />
          <col style={{ width: 140 }} />
          <col style={{ width: 80 }} />
          {d.loai === 'chuyen' && <col style={{ width: 130 }} />}
          {cot.map((c) => (
            <col key={c.f} style={{ width: 92 }} />
          ))}
          <col style={{ width: 170 }} />
        </colgroup>
        <thead>
          <tr>
            <th>Lệnh</th>
            <th>Mã SP</th>
            <th>Cụm / SP</th>
            <th>Khoảng</th>
            <th className="r">Ở điểm</th>
            {d.loai === 'chuyen' && <th>Sang điểm đến</th>}
            {cot.map((c) => (
              <th key={c.f} className="r">
                {c.t}
              </th>
            ))}
            <th>Ghi chú dòng</th>
          </tr>
        </thead>
        <tbody>
          {d.hang.length === 0 && (
            <tr>
              <td colSpan={nCot} className="mut o-rong">
                {d.loai === 'giao' ? (
                  <>
                    <b>Điểm này chưa có phương án mở.</b> Thêm khoản ở dòng &ldquo;＋ Dòng
                    ngoài phương án&rdquo; bên dưới — lưu là tự tạo phương án.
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
                    Nhận khoản chưa ghi giao thì thêm dòng ngoài phương án.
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
  cot: { f: 'qty' | 'defect' | 'signed'; t: string }[]
}) {
  const v = d.oCua(h.key)
  const x = d.n(h)
  const vuot = d.vuot(h)
  const den = d.denCua(h)
  return (
    <tr className={cx('d', vuot > 0 && 'gc-vuot')}>
      <td className="ma">{h.lsx_code}</td>
      <td className="ma">{h.product_code}</td>
      <td>
        {h.cluster_name ?? 'Cả SP'}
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
          <td key={c.f} className="r ed">
            <input
              id={c === cot[0] ? `gc-q-${h.key}` : undefined}
              className="sx-cell num"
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
      <td className="ed">
        <input
          className="sx-cell"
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

/** Dòng ngoài phương án (Q2): chọn lệnh → mã → cụm → khoảng, thêm vào lưới. */
function DongMoi({ d, nCot }: { d: GhiCtx; nCot: number }) {
  const m = d.moi
  const sp = m.phamVi?.find((x) => x.product_code === m.ma)
  return (
    <tr className="gc-moi">
      <td colSpan={nCot}>
        <div className="gc-moi-r">
          <b>＋ Dòng ngoài phương án</b>
          <select
            value={m.lsx}
            onChange={(e) => m.chonLsx(e.target.value)}
            aria-label="Lệnh"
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
          <button type="button" className="sx-btn" onClick={m.them}>
            Thêm dòng
          </button>
          {m.loi && <span className="stop">{m.loi}</span>}
        </div>
      </td>
    </tr>
  )
}
