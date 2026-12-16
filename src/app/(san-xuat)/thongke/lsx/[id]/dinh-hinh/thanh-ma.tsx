'use client'

import { Fragment, useMemo, useState } from 'react'
import { gopDoan, soSeBay } from '@/lib/cay-cum'
import { khoaCum } from '@/lib/khoa-cum'
import { countingOf, shortStageLabel } from '@/lib/stage-config'
import { cayDong, cx, fmt, num, type CayDong, type Draft } from './dinh-hinh.shared'
import type { DinhHinhCtx } from './useDinhHinh'

/**
 * Ba khối trên lưới (bản vẽ 15/12/2026 WScZrpDSyD99QucxpyXKWb, Q1 + Q4):
 *  - ThanhMa: một mã một lúc, ‹ › như Ghi sản lượng; ô chọn có "tất cả"; mỗi mã nói
 *    trạng thái của nó để thống kê biết mã nào còn việc.
 *  - DaiMa: số của mã đang mở + dải "Sổ sẽ bày" — Ghi sản lượng sẽ bày gì ở từng
 *    chặng, đếm bằng lib/cay-cum.soSeBay (đối chiếu 0 ô lệch với loadEntrySheet).
 *  - GanCum: đang tick nhiều chi tiết → "Cụm mới [tên] × [n] / SP" hoặc vào cụm có sẵn.
 */

type TrangThai = 'chua' | 'roi' | 'xong'
function trangThai(c: CayDong, n: number): TrangThai {
  if (n === 0) return 'chua'
  return c.cum.length > 0 && c.roi.length > 0 ? 'roi' : 'xong'
}
const NHAN: Record<TrangThai, string> = {
  chua: ' · chưa có bảng',
  roi: ' · có khung rời',
  xong: '',
}

export function ThanhMa({ d }: { d: DinhHinhCtx }) {
  const { linesHien, byLine, editable } = d
  const tt = useMemo(
    () =>
      new Map(
        linesHien.map((l) => {
          const rs = byLine.get(l.id) ?? []
          return [l.id, trangThai(cayDong(rs), rs.length)] as const
        }),
      ),
    [linesHien, byLine],
  )
  const dem = (x: TrangThai) => [...tt.values()].filter((v) => v === x).length
  const i = linesHien.findIndex((l) => l.id === d.spLoc)
  const sang = (b: number) => {
    const n = linesHien[i + b]
    if (n) d.setSpLoc(n.id)
  }
  const ma = linesHien[i]
  return (
    <div className="sx-hc sx-thanhma">
      <span className="c on">
        Mã hàng
        <button
          type="button"
          className="nav"
          disabled={i <= 0}
          onClick={() => sang(-1)}
          aria-label="Mã trước"
        >
          ‹
        </button>
        <select
          value={d.spLoc}
          onChange={(e) => d.setSpLoc(e.target.value)}
          aria-label="Chọn mã hàng"
        >
          <option value="">tất cả ({linesHien.length} mã)</option>
          {linesHien.map((l) => (
            <option key={l.id} value={l.id}>
              {l.product_code}
              {NHAN[tt.get(l.id) ?? 'xong']}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="nav"
          disabled={i < 0 || i >= linesHien.length - 1}
          onClick={() => sang(1)}
          aria-label="Mã sau"
        >
          ›
        </button>
        {ma && (
          <span className="mut" title={ma.product_name}>
            {ma.product_name} · {i + 1}/{linesHien.length}
          </span>
        )}
      </span>
      <span className="mut">
        {linesHien.length} mã: {dem('xong')} xong
        {dem('roi') > 0 && (
          <>
            {' '}
            · <b className="w">{dem('roi')} có khung rời</b>
          </>
        )}
        {dem('chua') > 0 && (
          <>
            {' '}
            · <b className="w">{dem('chua')} chưa có bảng</b>
          </>
        )}
      </span>
      <span className="sp" />
      {editable && (
        <button
          type="button"
          className="sx-btn sm vien"
          disabled={!d.lineThem}
          title={
            d.lineThem ? 'Thêm một dòng chi tiết vào mã đang mở' : 'Chọn một mã trước'
          }
          onClick={() => d.lineThem && d.addRow(d.lineThem)}
        >
          + Chi tiết
        </button>
      )}
      <button type="button" className="sx-btn sm vien" onClick={d.toggleMore}>
        {d.more ? 'Ẩn cột quy cách' : 'Cột quy cách'}
      </button>
    </div>
  )
}

/** Số của mã đang mở + dải "Sổ sẽ bày". Ẩn khi đang xem "tất cả" hoặc mã chưa có bảng. */
export function DaiMa({ d }: { d: DinhHinhCtx }) {
  const { p } = d
  const l = d.linesHien.find((x) => x.id === d.spLoc)
  const rs = l ? (d.byLine.get(l.id) ?? []) : []
  // React Compiler ghi nhớ sẵn — không useMemo tay (preserve-manual-memoization).
  const counting = countingOf(p.stageCfg)
  const doan = gopDoan(
    soSeBay(
      rs.map((r) => ({
        key: r.key,
        kind: r.kind,
        cluster: r.cluster.trim() || null,
        name: r.name,
        group_code: r.group_code || null,
        qty_per_unit: num(r.qty_per_unit),
        first_stage: r.first_stage,
        final_stage: r.final_stage,
        stages: r.stages,
      })),
      { counting, thuTu: p.stageCfg.map((s) => s.code) },
    ),
  )
  if (!l || rs.length === 0) return null
  const cay = d.cayTheoLine.get(l.id) ?? cayDong(rs)
  const g = d.dotCua(l.id)
  const trongCum = cay.cum.reduce((a, n) => a + n.con.length, 0)
  const kg = rs.reduce((a, r) => a + (num(r.dm_kg) ?? 0) * (num(r.qty_per_unit) ?? 0), 0)
  const soCum = new Map(
    cay.cum.map((n) => [khoaCum(n.asm.cluster || n.asm.name), n.asm.qty_per_unit.trim()]),
  )
  const nhan = (c: string) =>
    shortStageLabel(p.stageCfg.find((s) => s.code === c)?.label ?? c)
  const le = doan.find((x) => x.le > 0)
  const ganLe = () => {
    const el = document.querySelector<HTMLElement>('tr.grp2.vang')
    el?.scrollIntoView({ block: 'center' })
  }
  const dvi = (x: (typeof doan)[number]) =>
    [
      x.chiTiet > 0 && `${fmt(x.chiTiet)} chi tiết`,
      x.cum > 0 && `${fmt(x.cum)} cụm`,
      x.bo > 0 && '1 bộ',
    ]
      .filter(Boolean)
      .join(' + ')
  return (
    <>
      <div className="sx-fact sx-dai-ma">
        <div>
          <span className="d">Phải làm</span>
          <span className="v">
            {fmt(g.sl)} <small>{l.unit}</small>
          </span>
        </div>
        <div>
          <span className="d">Cụm</span>
          <span className="v">{cay.cum.length}</span>
        </div>
        <div>
          <span className="d">Chi tiết trong cụm</span>
          <span className="v">{trongCum}</span>
        </div>
        <div>
          <span className="d">Khung rời</span>
          <span className={cx('v', cay.cum.length > 0 && cay.roi.length > 0 && 'w')}>
            {cay.roi.length}
          </span>
        </div>
        <div>
          <span className="d">Ngoài khung</span>
          <span className="v">{cay.ngoai.length}</span>
        </div>
        <div>
          <span className="d">Σ kg / bộ</span>
          <span className="v">{fmt(Math.round(kg * 100) / 100)}</span>
        </div>
      </div>
      <div className={cx('sx-sosebay', le && 'w')} role="status">
        <b>Sổ sẽ bày:</b>
        {doan.length === 0 && (
          <span className="mut">
            không dòng nào vào sổ — mã chỉ có hàng mua, hoặc chưa chọn nhóm vật tư
          </span>
        )}
        {doan.map((x, k) => (
          <Fragment key={x.stages.join()}>
            {k > 0 && <span className="mui">→</span>}
            <span className="chang">
              <span className="cd">{x.stages.map(nhan).join(' · ')}</span>{' '}
              <span className="sl">{dvi(x)}</span>
              {x.cum > 0 && x.tenCum.length > 0 && (
                <span className="mut">
                  {' '}
                  (
                  {x.tenCum
                    .map((t) => {
                      const n = soCum.get(khoaCum(t))
                      return n ? `${t} ×${n}` : t
                    })
                    .join(', ')}
                  )
                </span>
              )}
            </span>
          </Fragment>
        ))}
        {le && (
          <span className="canh">
            {le.le} chi tiết khung chưa vào cụm sẽ hiện lẻ ở {nhan(le.stages[0])} cạnh
            dòng cụm{' '}
            <button type="button" className="lnk" onClick={ganLe}>
              Xem {le.le} dòng ›
            </button>
          </span>
        )}
      </div>
    </>
  )
}

/**
 * Đang tick chi tiết: tạo cụm mới cho cả nhóm (tên + số cụm / SP một lần — Q2 bản vẽ
 * 15/12) hoặc đưa vào cụm có sẵn của mã, hoặc về rời.
 */
export function GanCum({ d }: { d: DinhHinhCtx }) {
  const [ten, setTen] = useState('')
  const [so, setSo] = useState('1')
  const chon: Draft[] = d.rowsHien.filter((r) => d.chon.has(r.key))
  const coLine = new Set(chon.map((r) => r.production_order_line_id))
  const daCo = [
    ...new Set(
      d.rowsHien
        .filter((r) => r.kind === 'assembly' && coLine.has(r.production_order_line_id))
        .map((r) => (r.cluster || r.name).trim()),
    ),
  ]
  const soHop = (num(so) ?? 0) > 0
  const trung = daCo.find((x) => khoaCum(x) === khoaCum(ten))
  return (
    <form
      className="sx-note sx-gancum"
      onSubmit={(e) => {
        e.preventDefault()
        if (!ten.trim() || !soHop) return
        d.ganCum(ten, trung ? undefined : so)
        setTen('')
        setSo('1')
      }}
    >
      <b>Đã chọn {d.chon.size}</b>
      <label>
        Cụm mới{' '}
        <input
          value={ten}
          onChange={(e) => setTen(e.target.value)}
          placeholder="vd Cụm tay"
          aria-label="Tên cụm mới"
        />
      </label>
      <label>
        ×{' '}
        <input
          className="so"
          value={so}
          onChange={(e) => setSo(e.target.value)}
          inputMode="decimal"
          aria-label="Số cụm trên một SP"
        />{' '}
        / SP
      </label>
      <button type="submit" className="sx-btn sm p" disabled={!ten.trim() || !soHop}>
        {trung ? `Vào ${trung}` : 'Tạo'}
      </button>
      {daCo.length > 0 && (
        <label>
          hoặc{' '}
          <select
            value=""
            onChange={(e) => e.target.value && d.ganCum(e.target.value)}
            aria-label="Đưa vào cụm có sẵn"
          >
            <option value="">vào cụm…</option>
            {daCo.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
      )}
      <button type="button" className="sx-btn sm vien" onClick={() => d.ganCum('')}>
        Về rời
      </button>
      <button type="button" className="lnk mut" onClick={d.boChon}>
        Bỏ chọn
      </button>
      {!soHop && <span className="blk">Số cụm / SP phải &gt; 0</span>}
    </form>
  )
}
