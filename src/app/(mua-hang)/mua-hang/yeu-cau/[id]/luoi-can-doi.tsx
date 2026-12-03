'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { KIND_THEO_DINH_MUC } from '@/lib/npl-con-phai-dat'
import { normalizeSearch } from '@/lib/search-text'
import type { LsxBangKe } from '@/modules/dept/supply/lsx-bang-ke.service'

const COT: { w?: number; label: string; r?: boolean }[] = [
  { w: 130, label: 'Mã' },
  { label: 'Vật tư' },
  { w: 60, label: 'ĐVT' },
  { w: 100, label: 'Còn cần', r: true },
  { w: 100, label: 'Khả dụng', r: true },
  { w: 100, label: 'Đã đặt', r: true },
  { w: 100, label: 'Đã về', r: true },
  { w: 120, label: 'Còn phải đặt', r: true },
  { w: 110, label: 'Tình trạng' },
]

const so = (x: number) =>
  x > 0 ? x.toLocaleString('vi-VN', { maximumFractionDigits: 3 }) : '—'

/**
 * CÂN ĐỐI VẬT TƯ — "lệnh này còn phải đặt gì" cho NGŨ KIM + BAO BÌ, tính từ định
 * mức (cùng `loadLsxBangKe` với Kế hoạch mua nên không thể nói khác). Chỉ ĐỌC:
 * lên đơn vẫn ở Kế hoạch mua (chọn NCC, soạn đơn) — chưa gộp vào đây.
 *
 * Khung (nhôm, sắt) và gỗ KHÔNG vào bảng: gỗ giao NCC làm theo mẫu, chi tiết khung
 * chỉ để định hình SP. "Đủ nguồn" = Còn cần − Khả dụng − Đã đặt ≤ 0.
 */
export function LuoiCanDoi({
  bk,
  canEdit,
  soSp,
}: {
  bk: LsxBangKe
  canEdit: boolean
  soSp: number
}) {
  const [chiThieu, setChiThieu] = useState(false)
  const [q, setQ] = useState('')
  const theoDm = useMemo(
    () =>
      bk.rows.filter(
        (r) =>
          r.qty_needed > 0 &&
          (KIND_THEO_DINH_MUC as readonly string[]).includes(r.kind ?? ''),
      ),
    [bk.rows],
  )
  const can = theoDm.filter((r) => r.suggest > 0).length
  const rows = useMemo(() => {
    const tk = normalizeSearch(q).split(/\s+/).filter(Boolean)
    return theoDm.filter(
      (r) =>
        (!chiThieu || r.suggest > 0) &&
        tk.every((t) =>
          normalizeSearch(`${r.material_code} ${r.material_name}`).includes(t),
        ),
    )
  }, [theoDm, chiThieu, q])
  const coDm = bk.products.filter((p) => p.coded_parts > 0).length
  const base = `/mua-hang/bang-ke/${bk.lsx.id}`

  return (
    <>
      <div className="ln-fb">
        <span className="seg" role="group" aria-label="Lọc">
          <button
            type="button"
            aria-pressed={!chiThieu}
            onClick={() => setChiThieu(false)}
          >
            Tất cả {theoDm.length} mã
          </button>
          <button type="button" aria-pressed={chiThieu} onClick={() => setChiThieu(true)}>
            Còn phải đặt {can}
          </button>
        </span>
        <input
          type="search"
          aria-label="Tìm vật tư"
          placeholder="Tìm mã, tên vật tư…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <span className={coDm < soSp ? 'st-w' : 'mut'}>
          {coDm}/{soSp} SP có định mức gắn mã
        </span>
        {canEdit && (
          <Link className="lnk" href={`${base}?buoc=2`}>
            Chọn NCC &amp; lên đơn ở Kế hoạch mua →
          </Link>
        )}
      </div>
      <div className="ln-gw">
        <table className="ln-g" style={{ minWidth: 1100 }}>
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
                  {theoDm.length === 0
                    ? 'Lệnh chưa có định mức ngũ kim / bao bì gắn mã vật tư, nên chưa tính được gì. Chờ Kỹ thuật gắn mã định mức cho sản phẩm.'
                    : `Không mã nào khớp bộ lọc (lệnh có ${theoDm.length} mã).`}
                </td>
              </tr>
            )}
            {rows.map((r) => {
              const daDat = r.ordered + r.pending + r.draft
              return (
                <tr key={r.material_id}>
                  <td className="mono">{r.material_code}</td>
                  <td title={r.material_name}>
                    {r.material_name}
                    {r.spec && <span className="mut"> · {r.spec}</span>}
                  </td>
                  <td className="mut">{r.unit}</td>
                  <td className="r">{so(r.qty_remaining)}</td>
                  <td className="r">{so(r.available)}</td>
                  <td className="r">{so(daDat)}</td>
                  <td className="r">{so(r.received)}</td>
                  <td className={`r ${r.suggest > 0 ? 'st-w' : ''}`}>{so(r.suggest)}</td>
                  <td className={r.suggest > 0 ? 'st-w' : 'st-d'}>
                    {r.suggest > 0 ? 'Còn phải đặt' : 'Đủ nguồn'}
                  </td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3}>
                Cộng {rows.length} mã · {can} còn phải đặt
              </td>
              <td colSpan={6}>
                <span className="sub">
                  chỉ ngũ kim + bao bì; khung và gỗ đặt theo mẫu, không theo định mức ·
                  tính cả định mức chưa Kỹ thuật xác nhận · số lượng không cộng chéo mã
                </span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  )
}
