'use client'

import { Fragment, useEffect, useRef, useState } from 'react'
import { khoaCum } from '@/lib/khoa-cum'
import { componentRoute, isPurchasedGroup } from '@/lib/stage-route'
import { shortStageLabel } from '@/lib/stage-config'
import { chuanHoaO } from '@/lib/so-o-luoi'
import {
  SL_CUM_SAU,
  SL_CUM_W,
  cellId,
  cx,
  fmt,
  num,
  type Draft,
  type EditCol,
} from './dinh-hinh.shared'
import type { DinhHinhCtx } from './useDinhHinh'

/**
 * TAB CHI TIẾT — lưới dạng CÂY (bản vẽ 15/12/2026
 * https://claude.ai/artifact/WScZrpDSyD99QucxpyXKWb, Q2–Q3): dòng CỤM là đầu khối, chi
 * tiết của nó thụt vào bên dưới; khung rời, thành phẩm, ngoài khung xếp sau. Cột Cụm là
 * ô CHỌN (cụm có sẵn của mã · rời · + Cụm mới…) — chọn cụm chưa có thì máy tạo luôn dòng
 * CỤM (useDinhHinh.vaoCum). "SL / SP" gõ được; "SL / cụm" máy suy (SL/SP ÷ số cụm/SP).
 * Hàng 26px, đầu / chân dính, bàn phím + dán đi theo đúng thứ tự cây (`order`).
 */
export function LuoiChiTiet({ d }: { d: DinhHinhCtx }) {
  const { p, cols, lines, byLine, cayTheoLine, editable } = d
  const [moNgoai, setMoNgoai] = useState<ReadonlySet<string>>(new Set())
  /** Cụm đang GẬP (khoá dòng CỤM). Mặc định mở hết. */
  const [gap, setGap] = useState<ReadonlySet<string>>(new Set())
  const lat = (set: typeof setGap, k: string) =>
    set((s) => {
      const n = new Set(s)
      if (n.has(k)) n.delete(k)
      else n.add(k)
      return n
    })
  const nhomLabel = new Map(p.groups.map((g) => [g.code, g.label]))
  /** Cột gõ đứng TRƯỚC "Đi qua" — mọi cột trừ Cụm (Cụm đứng cuối, như bản vẽ). */
  const cot = cols.filter((c) => c.key !== 'cluster')
  const iCum = cols.findIndex((c) => c.key === 'cluster')
  const quaW = 150
  const cumW = cols[iCum]?.width ?? 150
  // Cột Xoá vừa chữ dài nhất của nút ("Xoá cả số?") — đo 10/12/2026.
  const xoaW = 84
  const tickW = 30
  const minW =
    cot.reduce((a, c) => a + (c.width || 60), 0) +
    SL_CUM_W +
    quaW +
    cumW +
    (editable ? xoaW + tickW : 0)
  const dau = editable ? 1 : 0
  const nCols = dau + cot.length + 3 + (editable ? 1 : 0)
  const iDm = cot.findIndex((c) => c.key === 'dm_kg')
  const tickDuoc = (rs: Draft[]) =>
    rs.filter((r) => r.kind === 'part' && !laNgoai(r)).map((r) => r.key)
  const tongKg = d.rowsHien.reduce(
    (a, r) => a + (num(r.dm_kg) ?? 0) * (num(r.qty_per_unit) ?? 0),
    0,
  )
  const labelOf = (c: string) =>
    shortStageLabel(p.stageCfg.find((s) => s.code === c)?.label ?? c)
  const routeText = (r: Draft) => {
    // Ngoài khung KHAI riêng (gỗ đi Gỗ, nệm đi May — 15/11/2026) thì có lộ trình thật.
    if (laNgoai(r)) return null
    const st = componentRoute(undefined, {
      group_code: r.group_code || null,
      stages: r.stages,
      first_stage: r.first_stage,
      final_stage: r.final_stage,
    })
    return st.length ? st.map(labelOf).join(' → ') : '—'
  }

  return (
    <div className="sx-grid">
      <table
        className={cx('sx-tb', 'sx-cay', editable && 'sx-dh')}
        style={{ minWidth: minW }}
      >
        <colgroup>
          {editable && <col style={{ width: tickW }} />}
          {cot.map((c) => (
            <Fragment key={c.key}>
              <col style={c.width ? { width: c.width } : undefined} />
              {c.key === SL_CUM_SAU && <col style={{ width: SL_CUM_W }} />}
            </Fragment>
          ))}
          <col style={{ width: quaW }} />
          <col style={{ width: cumW }} />
          {editable && <col style={{ width: xoaW }} />}
        </colgroup>
        <thead>
          <tr>
            {editable && (
              <th className="c">
                <input
                  type="checkbox"
                  aria-label="Chọn mọi chi tiết đang bày"
                  checked={
                    lines.length > 0 &&
                    lines.every((l) =>
                      tickDuoc(byLine.get(l.id) ?? []).every((k) => d.chon.has(k)),
                    ) &&
                    d.chon.size > 0
                  }
                  onChange={(e) =>
                    d.doiChon(
                      lines.flatMap((l) => tickDuoc(byLine.get(l.id) ?? [])),
                      e.target.checked,
                    )
                  }
                />
              </th>
            )}
            {cot.map((c) => (
              <Fragment key={c.key}>
                <th className={c.kind === 'num' ? 'r' : undefined}>
                  {c.label}
                  {c.required ? ' *' : ''}
                </th>
                {c.key === SL_CUM_SAU && (
                  <th className="r" title="Máy tính: SL / SP ÷ số cụm / SP — chỉ đọc">
                    SL / cụm
                  </th>
                )}
              </Fragment>
            ))}
            <th title="Công đoạn sổ Ghi sản lượng sẽ bày dòng này">Đi qua</th>
            <th>Cụm</th>
            {editable && <th className="c">Xoá</th>}
          </tr>
        </thead>
        <tbody>
          {lines.length === 0 && (
            <tr>
              <td
                colSpan={nCols}
                className="mut"
                style={{ height: 60, textAlign: 'center' }}
              >
                Lệnh chưa có dòng sản phẩm — soạn dòng lệnh trước rồi mới định hình.
              </td>
            </tr>
          )}
          {lines.map((l) => {
            const rs = byLine.get(l.id) ?? []
            const cay = cayTheoLine.get(l.id)!
            const trongCum = cay.cum.reduce((a, n) => a + n.con.length, 0)
            const coCum = cay.cum.length > 0
            const tenCum = cay.cum.map((n) => n.asm.cluster || n.asm.name)
            const mo = moNgoai.has(l.id)
            const g = d.dotCua(l.id)
            const tomTat = [
              ...cay.ngoai
                .reduce((m, r) => {
                  const k = nhomLabel.get(r.group_code) ?? (r.group_code || 'khác')
                  return m.set(k, (m.get(k) ?? 0) + 1)
                }, new Map<string, number>())
                .entries(),
            ]
              .map(([k, n]) => `${k} ${n}`)
              .join(' · ')
            const dong = (
              r: Draft,
              x: Omit<DongProps, 'd' | 'r' | 'route' | 'tenCum'> = {},
            ) => (
              <Dong key={r.key} d={d} r={r} route={routeText(r)} tenCum={tenCum} {...x} />
            )
            return (
              <Fragment key={l.id}>
                <tr className="grp">
                  <td colSpan={Math.min(4, cot.length) + dau} title={l.product_name}>
                    {editable && (
                      <button
                        type="button"
                        className="sx-btn sm vien"
                        style={{ marginRight: 8 }}
                        onClick={() => d.addRow(l.id)}
                        title={`Thêm một dòng chi tiết vào ${l.product_code}`}
                      >
                        + Thêm dòng
                      </button>
                    )}
                    <span className="ma">{l.product_code}</span>
                    <span className="mut" style={{ fontWeight: 400 }}>
                      {' '}
                      · {l.product_name}
                    </span>{' '}
                    {/* Thống kê làm theo TỔNG của mã trên cả lệnh (10/12/2026). */}· ×{' '}
                    {fmt(g.sl)} {l.unit}
                  </td>
                  <td
                    colSpan={nCols - Math.min(4, cot.length) - dau}
                    className={cx(rs.length === 0 && 'warn')}
                  >
                    {rs.length === 0 ? (
                      <span>
                        chưa định hình
                        {!l.has_profile &&
                          ' · SP chưa có định mức — Nạp từ BOM không ra dòng nào'}
                      </span>
                    ) : (
                      <span className="mut" style={{ fontWeight: 400 }}>
                        {cay.cum.length} cụm · {trongCum} trong cụm · {cay.roi.length}{' '}
                        khung rời · {cay.ngoai.length} ngoài khung
                      </span>
                    )}
                  </td>
                </tr>
                {cay.cum.map((n) => {
                  const dongLai = gap.has(n.asm.key)
                  return (
                    <Fragment key={n.asm.key}>
                      {dong(n.asm, {
                        nhanh: 'cum',
                        nCon: n.con.length,
                        mo: !dongLai,
                        onLat: () => lat(setGap, n.asm.key),
                      })}
                      {!dongLai &&
                        n.con.map((x) => dong(x.dr, { nhanh: 'con', slCum: x.slCum }))}
                    </Fragment>
                  )
                })}
                {coCum && cay.roi.length > 0 && (
                  <tr className="grp2 vang">
                    <td colSpan={nCols}>
                      ▾ Khung rời · {cay.roi.length}
                      <span className="mut" style={{ fontWeight: 400 }}>
                        {' '}
                        — chi tiết khung không vào cụm nào thì đi riêng tới Sơn, hiện lẻ ở
                        Hàn cạnh dòng cụm. Cố ý đi riêng thì để nguyên.
                      </span>
                    </td>
                  </tr>
                )}
                {cay.roi.map((r) =>
                  dong(r, {
                    nhanh: coCum ? 'roi' : undefined,
                    moCoi: cay.moCoi.has(r.key),
                  }),
                )}
                {cay.khac.map((r) => dong(r))}
                {cay.ngoai.length > 0 && (
                  <tr className="grp2">
                    <td colSpan={nCols}>
                      <button
                        type="button"
                        className="lnk"
                        aria-expanded={mo}
                        onClick={() => lat(setMoNgoai, l.id)}
                      >
                        {mo ? '▾' : '▸'} Ngoài khung · {cay.ngoai.length} dòng
                      </button>
                      <span className="mut" style={{ fontWeight: 400 }}>
                        {' '}
                        ({tomTat}) — hàng mua, không ghi sổ
                      </span>
                    </td>
                  </tr>
                )}
                {mo && cay.ngoai.map((r) => dong(r))}
              </Fragment>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={dau + iDm + 1}>
              {d.rowsHien.length} dòng · {d.linesHien.length} {d.gomDuoc ? 'nhóm' : 'SP'}{' '}
              · {d.linesHien.filter((l) => (byLine.get(l.id) ?? []).length === 0).length}{' '}
              chưa định hình
            </td>
            <td className="r num" title="Σ kg trên một bộ">
              {fmt(Math.round(tongKg * 100) / 100)}
            </td>
            <td
              colSpan={nCols - dau - iDm - 2}
              className="mut"
              style={{ fontWeight: 400, whiteSpace: 'normal' }}
            >
              Σ kg / bộ = ĐM kg × SL / SP, chỉ dòng có ĐM
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

/** Hàng mua không qua công đoạn (ngũ kim, tấm, bao bì…) — trừ dòng KHAI lộ trình riêng. */
const laNgoai = (r: Draft) =>
  r.kind === 'part' &&
  isPurchasedGroup(r.group_code || null) &&
  !(r.stages && r.stages.length > 0)

type DongProps = {
  d: DinhHinhCtx
  r: Draft
  route: string | null
  /** Tên các cụm của mã — lựa chọn của ô Cụm. */
  tenCum: string[]
  /** Vị trí trên cây: đầu khối cụm · chi tiết trong cụm · khung rời của mã có cụm. */
  nhanh?: 'cum' | 'con' | 'roi'
  slCum?: number | null
  nCon?: number
  mo?: boolean
  onLat?: () => void
  /** Chi tiết mang tên cụm mà mã chưa có dòng CỤM đó. */
  moCoi?: boolean
}

function Dong({ d, r, route, tenCum, nhanh, slCum, nCon, mo, onLat, moCoi }: DongProps) {
  const { cols, editable, p } = d
  const rIdx = d.rowIdx.get(r.key) ?? 0
  const laCum = r.kind === 'assembly'
  // Dòng CỤM không mang kg (kg nằm ở chi tiết) — không tô "nghi ngờ".
  const frameNoKg = r.kind === 'part' && r.group_code === 'FRAME' && !r.dm_kg.trim()
  const hoi = d.xoaCho === r.key
  const coSo = d.coSo(r)
  const nhapVao = d.biNhap.get(r.key)
  const dauTen = nhapVao
    ? {
        text: 'nhập',
        tone: 'b',
        title: `Trùng cụm + tên với dòng "${nhapVao.name}" (dòng không bị đổi tên) — Lưu nhập dòng này vào dòng kia: SL / SP, kg, nhóm… theo dòng kia; số đã ghi giữ nguyên.`,
      }
    : undefined
  const ngoai = laNgoai(r)
  const iCum = cols.findIndex((c) => c.key === 'cluster')
  const oGo = (c: EditCol, cIdx: number) => {
    const id = cellId(r.key, c.key)
    const err = d.errCells.has(id)
    const warn = c.key === 'dm_kg' && frameNoKg
    // Số cụm / SP máy điền sẵn 1 — viền "kiểm lại" tới khi người gõ.
    const kiem = c.key === 'qty_per_unit' && d.cumMoi.has(r.key)
    const value = String(r[c.key] ?? '')
    const laTen = c.key === 'name'
    return (
      <td
        key={c.key}
        className={cx(
          'ed',
          c.kind === 'num' && 'r',
          laTen && 'n',
          err ? 'err' : warn ? 'warn' : kiem && 'kiem',
        )}
        title={
          err
            ? (d.errMsg.get(id) ?? 'Ô bắt buộc')
            : kiem
              ? 'Máy điền sẵn 1 cụm / SP — kiểm lại (vd tay trái + phải là 2)'
              : warn
                ? 'Nhóm khung sắt/nhôm thường có ĐM kg — trống thì sổ không tính được khối lượng'
                : c.key === 'qty_per_unit' && laCum
                  ? 'Số cụm này trên một bộ'
                  : undefined
        }
      >
        {laTen && laCum ? (
          <span className="sx-cumten">
            <button
              type="button"
              className="tg"
              aria-expanded={mo}
              aria-label={`${mo ? 'Gập' : 'Mở'} cụm ${r.name}`}
              onClick={onLat}
            >
              {mo ? '▾' : '▸'}
            </button>
            <span className="pill b">CỤM</span>
            <O
              id={id}
              col={c}
              value={value}
              groups={p.groups}
              disabled={!editable}
              onCommit={(v) => d.doiTenCum(r.key, v)}
              cell={`${rIdx}:${cIdx}`}
              onKeyDown={d.onCellKey(rIdx, cIdx)}
              onPaste={d.onCellPaste(rIdx, cIdx)}
              ariaLabel={`Tên cụm dòng ${rIdx + 1}`}
              placeholder={err ? 'tên?' : undefined}
            />
          </span>
        ) : (
          <O
            id={id}
            col={c}
            value={value}
            suffix={laTen ? dauTen : undefined}
            groups={p.groups}
            disabled={!editable}
            onCommit={(v) => d.patch(r.key, { [c.key]: v } as Partial<Draft>)}
            cell={`${rIdx}:${cIdx}`}
            onKeyDown={d.onCellKey(rIdx, cIdx)}
            onPaste={d.onCellPaste(rIdx, cIdx)}
            ariaLabel={`${c.label} dòng ${rIdx + 1}`}
            placeholder={
              err
                ? laTen
                  ? 'tên?'
                  : '> 0'
                : c.key === 'qty_per_unit' && r.cum_chua_khai
                  ? 'chưa có'
                  : undefined
            }
          />
        )}
      </td>
    )
  }
  const cumNay = nhanh === 'con' ? r.cluster.trim() : ''
  return (
    <tr
      className={cx(
        'd',
        hoi && 'xoa',
        laCum && 'cum',
        nhanh === 'con' && 'con',
        nhanh === 'roi' && 'vang',
      )}
      title={
        nhanh === 'roi'
          ? 'Khung rời trong mã đã có cụm — sẽ hiện lẻ ở Hàn cạnh dòng cụm. Chọn cụm ở cột Cụm nếu nó thuộc một cụm.'
          : undefined
      }
    >
      {editable && (
        <td className="ck">
          {r.kind === 'part' && !ngoai && (
            <input
              type="checkbox"
              checked={d.chon.has(r.key)}
              onChange={(e) => d.doiChon([r.key], e.target.checked)}
              aria-label={`Chọn dòng ${r.name || rIdx + 1}`}
            />
          )}
        </td>
      )}
      {cols.map((c, cIdx) =>
        c.key === 'cluster' ? null : (
          <Fragment key={c.key}>
            {oGo(c, cIdx)}
            {c.key === SL_CUM_SAU && (
              <td
                className="r num mut"
                title={nhanh === 'con' ? 'SL / SP ÷ số cụm / SP' : undefined}
              >
                {nhanh === 'con' ? (slCum == null ? '?' : fmt(slCum)) : ''}
              </td>
            )}
          </Fragment>
        ),
      )}
      <td
        className={cx(route == null ? 'out' : 'mut', 'qua')}
        title={
          route == null
            ? 'hàng mua, không qua công đoạn'
            : cumNay
              ? `${route} → vào ${cumNay}`
              : route
        }
      >
        {route ?? 'hàng mua'}
        {cumNay && route && <> → vào {cumNay}</>}
      </td>
      <td className={cx('ed', moCoi && 'warn')}>
        {laCum ? (
          <span className="mut" style={{ paddingLeft: 6 }}>
            {nCon} chi tiết
          </span>
        ) : ngoai ? (
          <span className="mut" title="Hàng mua không vào cụm" style={{ paddingLeft: 6 }}>
            —
          </span>
        ) : (
          <OCum
            id={cellId(r.key, 'cluster')}
            value={r.cluster}
            tenCum={tenCum}
            moCoi={!!moCoi}
            disabled={!editable}
            onChon={(v) => d.patch(r.key, { cluster: v })}
            cell={`${rIdx}:${iCum}`}
            onKeyDown={d.onCellKey(rIdx, iCum)}
            ariaLabel={`Cụm của dòng ${r.name || rIdx + 1}`}
          />
        )}
      </td>
      {editable && (
        <td className="xo">
          <button
            type="button"
            className={cx('sx-xo', hoi && 'hoi')}
            onClick={() => d.xinXoa(r.key)}
            aria-label={
              hoi
                ? `Bấm lần nữa để xoá hẳn dòng ${r.name || rIdx + 1}`
                : `Xoá dòng ${r.name || rIdx + 1}`
            }
            title={
              coSo
                ? hoi
                  ? 'Bấm lần nữa để bỏ dòng — khi Lưu sẽ xoá luôn số đã ghi của dòng này (Hoàn tác được tới khi Lưu)'
                  : 'Dòng đã có số (sổ sản lượng, gia công hoặc phiếu giao) — xoá sẽ xoá luôn số đó, sẽ hỏi lại'
                : hoi
                  ? 'Bấm lần nữa để bỏ dòng khỏi bản nháp (vẫn Hoàn tác được tới khi Lưu)'
                  : laCum
                    ? 'Xoá dòng CỤM — chi tiết giữ tên cụm, sẽ hỏi lại'
                    : 'Xoá dòng — sẽ hỏi lại'
            }
          >
            {hoi ? (coSo ? 'Xoá cả số?' : 'Xoá?') : coSo ? 'Xoá + số' : 'Xoá'}
          </button>
        </td>
      )}
    </tr>
  )
}

const MOI = '__cum_moi__'

/**
 * Ô CỤM — CHỌN, không gõ tự do (Q2): "— rời —", các cụm đang có của mã, "+ Cụm mới…"
 * (chọn thì ô đổi thành ô gõ tên; Enter / rời ô là tạo). Dán tên cụm vẫn đi đường dán
 * của lưới (useDinhHinh.onCellPaste).
 */
function OCum(p: {
  id: string
  value: string
  tenCum: string[]
  moCoi: boolean
  disabled: boolean
  onChon: (v: string) => void
  cell: string
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => void
  ariaLabel: string
}) {
  const [go, setGo] = useState(false)
  const [ten, setTen] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (go) ref.current?.focus()
  }, [go])
  const k = khoaCum(p.value)
  const dangChon = k ? (p.tenCum.find((t) => khoaCum(t) === k) ?? p.value.trim()) : ''
  const chot = () => {
    setGo(false)
    const t = ten.trim()
    setTen('')
    if (t) p.onChon(t)
  }
  if (go)
    return (
      <input
        ref={ref}
        id={p.id}
        className="sx-cell"
        value={ten}
        placeholder="tên cụm mới — Enter"
        onChange={(e) => setTen(e.target.value)}
        onBlur={chot}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            chot()
          } else if (e.key === 'Escape') {
            setTen('')
            setGo(false)
          }
        }}
        aria-label={`${p.ariaLabel} — tên cụm mới`}
      />
    )
  return (
    <select
      id={p.id}
      className="sx-cell"
      value={dangChon}
      disabled={p.disabled}
      data-cell={p.cell}
      onKeyDown={p.onKeyDown}
      aria-label={p.ariaLabel}
      title={p.moCoi ? 'Mã chưa có dòng CỤM này — Lưu sẽ nhắc tạo' : undefined}
      onChange={(e) => {
        if (e.target.value === MOI) setGo(true)
        else p.onChon(e.target.value)
      }}
    >
      <option value="">— rời —</option>
      {p.tenCum.map((t) => (
        <option key={t} value={t}>
          {t}
        </option>
      ))}
      {p.moCoi && dangChon && !p.tenCum.includes(dangChon) && (
        <option value={dangChon}>{dangChon} (chưa có dòng CỤM)</option>
      )}
      {!p.disabled && <option value={MOI}>+ Cụm mới…</option>}
    </select>
  )
}

/** Một ô gõ: giữ chữ tại chỗ, chốt lúc rời ô; `key` theo giá trị để nhận đổi từ ngoài (dán, nạp). */
function O(p: {
  id: string
  col: EditCol
  value: string
  prefix?: string
  /** Nhãn nhỏ SAU ô gõ (ô tên: "nhập" = Lưu sẽ nhập vào dòng trùng tên) — tooltip nói rõ. */
  suffix?: { text: string; tone: string; title: string }
  groups: { code: string; label: string }[]
  disabled: boolean
  onCommit: (v: string) => void
  cell: string
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => void
  onPaste: (e: React.ClipboardEvent<HTMLInputElement>) => void
  ariaLabel: string
  placeholder?: string
}) {
  return <OInner key={p.value} {...p} />
}

function OInner(p: Parameters<typeof O>[0]) {
  const [v, setV] = useState(p.value)
  if (p.col.kind === 'select') {
    return (
      <select
        id={p.id}
        className="sx-cell"
        value={p.value}
        disabled={p.disabled}
        onChange={(e) => p.onCommit(e.target.value)}
        data-cell={p.cell}
        onKeyDown={p.onKeyDown}
        aria-label={p.ariaLabel}
      >
        <option value="">— nhóm? —</option>
        {p.groups.map((g) => (
          <option key={g.code} value={g.code}>
            {g.label}
          </option>
        ))}
      </select>
    )
  }
  return (
    <span style={{ display: 'flex', alignItems: 'center' }}>
      {p.prefix && (
        <span className="pill b" style={{ marginLeft: 6 }}>
          {p.prefix}
        </span>
      )}
      <input
        id={p.id}
        className={cx('sx-cell', p.col.kind === 'num' && 'num')}
        type="text"
        inputMode={p.col.kind === 'num' ? 'decimal' : undefined}
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => {
          // Ô số viết lại theo cách máy hiểu (gõ "1.390" thấy ngay 1390) — đọc nhầm
          // thì người gõ thấy liền, không đợi tới số sai trên sổ (15/11/2026).
          const out = p.col.kind === 'num' ? chuanHoaO(v) : v
          if (out !== p.value) p.onCommit(out)
          else if (out !== v) setV(out)
        }}
        disabled={p.disabled}
        placeholder={p.placeholder}
        data-cell={p.cell}
        onKeyDown={p.onKeyDown}
        onPaste={p.onPaste}
        aria-label={p.ariaLabel}
      />
      {p.suffix && (
        <span
          className={cx('pill', p.suffix.tone)}
          style={{ marginRight: 4, flex: 'none' }}
          title={p.suffix.title}
        >
          {p.suffix.text}
        </span>
      )}
    </span>
  )
}
