'use client'

import Link from 'next/link'
import { Fragment, useMemo, useState } from 'react'
import { groupForBangKe } from '@/lib/lsx-bang-ke'
import {
  demTinhTrang,
  THU_TU,
  TINH_TRANG,
  tinhTrang,
  type TinhTrang,
} from '@/lib/lsx-bang-ke-gon'
import { partGroupLabel, partGroupRank } from '@/lib/part-groups'
import { normalizeSearch } from '@/lib/search-text'
import type { LsxBangKe } from '@/modules/dept/supply/lsx-bang-ke.service'

const COT: { w?: number; label: string; r?: boolean }[] = [
  { w: 130, label: 'Mã' },
  { label: 'Vật tư' },
  { w: 60, label: 'ĐVT' },
  { w: 90, label: 'Đã đặt', r: true },
  { w: 130, label: 'Chờ duyệt · nháp', r: true },
  { w: 90, label: 'Đã về', r: true },
  { w: 150, label: 'Đơn' },
  { w: 170, label: 'NCC' },
  { w: 100, label: 'Tình trạng' },
]

const so = (x: number) =>
  x > 0 ? x.toLocaleString('vi-VN', { maximumFractionDigits: 3 }) : '—'

const lopTinh = (t: TinhTrang) =>
  TINH_TRANG[t].tone === 'stop'
    ? 'st-x'
    : TINH_TRANG[t].tone === 'warn'
      ? 'st-w'
      : TINH_TRANG[t].tone === 'done'
        ? 'st-d'
        : 'st-n'

/**
 * THEO VẬT TƯ — gộp dòng các đơn của lệnh theo MÃ, chia khối theo loại/nhóm (cùng
 * `groupForBangKe` với file Excel). CHỈ các mã đã có đơn mua: phần cần/thiếu/đủ
 * theo định mức KHÔNG ở đây — nó ở khu Vật tư theo lệnh (tab "Vật tư" của trang lệnh).
 */
export function LuoiVatTu({
  bk,
  canEdit,
  tongDon,
}: {
  bk: LsxBangKe
  canEdit: boolean
  tongDon: number
}) {
  const [loc, setLoc] = useState<TinhTrang | null>(null)
  const [q, setQ] = useState('')

  const coDon = useMemo(() => bk.rows.filter((r) => r.pos.length > 0), [bk.rows])
  const dem = useMemo(() => demTinhTrang(coDon), [coDon])
  const rows = useMemo(() => {
    const tk = normalizeSearch(q).split(/\s+/).filter(Boolean)
    return coDon.filter(
      (r) =>
        (!loc || tinhTrang(r) === loc) &&
        tk.every((t) =>
          normalizeSearch(`${r.material_code} ${r.material_name}`).includes(t),
        ),
    )
  }, [coDon, loc, q])
  const khoi = useMemo(() => groupForBangKe(rows, partGroupLabel, partGroupRank), [rows])

  if (coDon.length === 0)
    return (
      <div className="ln-gw">
        <p style={{ padding: '10px 14px', margin: 0 }}>
          Chưa đơn mua nào của lệnh có dòng hàng, nên chưa có gì để kê.
          {canEdit && (
            <>
              {' · '}
              <Link className="lnk" href={`/mua-hang/don/moi?lsx=${bk.lsx.id}`}>
                Đặt thêm cho lệnh
              </Link>
            </>
          )}
        </p>
      </div>
    )

  return (
    <>
      <div className="ln-fb">
        <span className="seg" role="group" aria-label="Lọc theo tình trạng">
          <button type="button" aria-pressed={loc === null} onClick={() => setLoc(null)}>
            Tất cả {coDon.length} mã
          </button>
          {THU_TU.filter((t) => dem[t] > 0).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={loc === t}
              onClick={() => setLoc(loc === t ? null : t)}
            >
              {TINH_TRANG[t].label} {dem[t]}
            </button>
          ))}
        </span>
        <input
          type="search"
          aria-label="Tìm vật tư"
          placeholder="Tìm mã, tên vật tư…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {(loc !== null || q.trim() !== '') && (
          <button
            type="button"
            className="lnk"
            onClick={() => {
              setLoc(null)
              setQ('')
            }}
          >
            Bỏ lọc
          </button>
        )}
      </div>
      <div className="ln-gw">
        <table className="ln-g" style={{ minWidth: 1220 }}>
          <colgroup>
            {COT.map((c) => (
              <col key={c.label} style={c.w ? { width: c.w } : undefined} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {COT.map((c) => (
                <th key={c.label} className={c.r ? 'r' : undefined}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr className="empty">
                <td colSpan={COT.length}>
                  Không mã nào khớp bộ lọc (lệnh có {coDon.length} mã).
                </td>
              </tr>
            )}
            {khoi.map((k) => (
              <Fragment key={k.name}>
                <tr className="grp">
                  <td colSpan={COT.length}>
                    {k.name} <span className="mut">· {k.rows.length} mã</span>
                  </td>
                </tr>
                {k.subs.map((sub) => (
                  <Fragment key={`${k.name}/${sub.name ?? ''}`}>
                    {sub.name && (
                      <tr className="grp sub">
                        <td colSpan={COT.length}>
                          {sub.name} <span className="mut">· {sub.rows.length} mã</span>
                        </td>
                      </tr>
                    )}
                    {sub.rows.map((r) => {
                      const t = tinhTrang(r)
                      const ncc = [
                        ...new Set(r.pos.map((p) => p.supplier_name).filter(Boolean)),
                      ]
                      const cho = r.pending + r.draft
                      return (
                        <tr key={r.material_id ?? r.material_code}>
                          <td>
                            <span className="mono">{r.material_code}</span>
                          </td>
                          <td
                            title={
                              r.spec ? `${r.material_name} · ${r.spec}` : r.material_name
                            }
                          >
                            {r.material_name}
                            {r.spec && <span className="mut"> · {r.spec}</span>}
                          </td>
                          <td className="mut">{r.unit}</td>
                          <td className="r">{so(r.ordered)}</td>
                          <td className="r">
                            {cho > 0
                              ? `${so(cho)}${r.pending === 0 ? ' nháp' : ''}`
                              : '—'}
                          </td>
                          <td className="r">{so(r.received)}</td>
                          <td
                            title={r.pos
                              .map((p) => `${p.code} · ${so(p.qty_ordered)} ${r.unit}`)
                              .join('\n')}
                          >
                            <Link className="ma" href={`/mua-hang/don/${r.pos[0].id}`}>
                              {r.pos[0].code}
                            </Link>
                            {r.pos.length > 1 && (
                              <span className="mut"> +{r.pos.length - 1} đơn</span>
                            )}
                          </td>
                          <td className="mut" title={ncc.join(', ')}>
                            {ncc[0] ?? '—'}
                            {ncc.length > 1 ? ` +${ncc.length - 1}` : ''}
                          </td>
                          <td className={lopTinh(t)}>{TINH_TRANG[t].label}</td>
                        </tr>
                      )
                    })}
                  </Fragment>
                ))}
              </Fragment>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3}>
                Cộng {rows.length} mã · {tongDon} đơn của lệnh
              </td>
              <td colSpan={6}>
                <span className="sub">
                  không cộng số lượng giữa các mã (khác đơn vị) · “Đã đặt” = đã gửi NCC,
                  chưa về; không gồm nháp, chờ duyệt
                </span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  )
}
