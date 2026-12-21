'use client'

import { Fragment, useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  canCua,
  gomTheoMa,
  khoang,
  phamViTuLenh,
  tenDiemGon,
  xuongLam,
  type PhuongAn,
} from '@/lib/lam-ngoai'
import { cx, fmt } from './ho-so-lenh.shared'
import { LamNgoaiForm, type Moc } from './lam-ngoai-form'
import type { HoSoLenhCtx } from './useHoSoLenh'

/**
 * TAB "LÀM NGOÀI" của Hồ sơ lệnh (gia công ngoài B1, 17/12/2026 — bản vẽ
 * https://claude.ai/artifact/XjhnTj3ksfKYmBZrchjSDa, duyệt B1-1…B1-7). Trả lời:
 * "SP / cụm nào của lệnh này làm ngoài, ở điểm nào, từ công đoạn nào tới công đoạn nào?"
 * Phương án gom theo MÃ (gộp đợt — B1-3). UX vòng 1 (21/12, bản vẽ X4XzD4mFanXSSnZUo61DKR,
 * duyệt U-1): "Cần" và "Xưởng làm" là ô gộp dọc trên các phương án cùng cụm (bỏ dòng
 * "xưởng làm phần còn lại"); năm số Giao · Đạt về · Lỗi về · Chuyển đi · Ở điểm cộng ra
 * được, đọc phiếu gia công (cùng lib/gia-cong-so với Sổ gia công). Khoảng là chữ, không ô.
 */
export function TabLamNgoai({ d }: { d: HoSoLenhCtx }) {
  const { data, p } = d
  const ln = p.lamNgoai
  const router = useRouter()
  const [moc, setMoc] = useState<Moc | null>(null)
  const [locDiem, setLocDiem] = useState('')
  const [, startRefresh] = useTransition()

  const phamVi = useMemo(() => phamViTuLenh(data.lines), [data.lines])
  const stages = ln?.stages ?? data.stages
  const nhanCd = (c: string) => stages.find((s) => s.code === c)?.label ?? c
  const plans = useMemo(
    () => (ln?.plans ?? []).filter((x) => !locDiem || x.supplier_id === locDiem),
    [ln, locDiem],
  )
  const nhom = useMemo(() => gomTheoMa(phamVi, plans), [phamVi, plans])
  if (!ln)
    return (
      <div className="sx-err">Không tải được phương án làm ngoài — tải lại trang.</div>
    )

  const diemDung = [
    ...new Map(ln.plans.map((x) => [x.supplier_id, x.supplier_name])).entries(),
  ]
  const xong = (msg: string, giuMo?: boolean) => {
    d.setThongBao(msg)
    if (!giuMo) setMoc(null)
    startRefresh(() => router.refresh())
  }
  const moSua = (pa: PhuongAn) => ln.can_edit && setMoc({ kieu: 'sua', pa })

  const bang =
    ln.plans.length === 0 ? (
      <div className="sx-rong">
        <b>Lệnh này chưa có phần nào làm ngoài</b>
        <p>Mọi công đoạn do tổ trong xưởng làm.</p>
        {ln.can_edit && !moc && (
          <button
            type="button"
            className="sx-btn p"
            onClick={() => setMoc({ kieu: 'them' })}
          >
            + Thêm phương án
          </button>
        )}
      </div>
    ) : (
      <div className="sx-grid">
        <table className="sx-tb sx-lnt" style={{ minWidth: 1210 }}>
          <colgroup>
            <col style={{ width: 170 }} />
            <col style={{ width: 150 }} />
            <col style={{ width: 136 }} />
            <col style={{ width: 56 }} />
            <col style={{ width: 96 }} />
            <col style={{ width: 58 }} />
            <col style={{ width: 62 }} />
            <col style={{ width: 60 }} />
            <col style={{ width: 76 }} />
            <col style={{ width: 82 }} />
            <col style={{ width: 64 }} />
            <col style={{ width: 76 }} />
            <col style={{ width: 84 }} />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th>Mã · cụm</th>
              <th>Khoảng</th>
              <th>Điểm</th>
              <th className="r">Cần</th>
              <th
                className="r"
                title="Phần tổ trong xưởng còn làm = cần − khoán / đã giao ngoài"
              >
                Xưởng làm
              </th>
              <th className="r">Giao</th>
              <th className="r">Đạt về</th>
              <th className="r">Lỗi về</th>
              <th
                className="r"
                title="Hàng chưa làm điểm trả về (phôi lỗi xưởng, thiếu phôi ghép, rút về) — không cộng sản lượng"
              >
                Trả nguyên
              </th>
              <th className="r" title="Chuyển sang điểm khác (gồm cả thiếu khi chuyển)">
                Chuyển đi
              </th>
              <th className="r">Ở điểm</th>
              <th>Hạn</th>
              <th>Đơn GC</th>
              <th>Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            {nhom.map(({ pv, plans: ps }) => {
              const phamViCo = [...new Set(ps.map((x) => x.cluster_name))]
              return (
                <Fragment key={pv.product_code}>
                  <tr className="grp">
                    <td colSpan={14}>
                      <span className="ma">{pv.product_code}</span>
                      <span className="mut" style={{ fontWeight: 400 }}>
                        {' '}
                        · {pv.product_name} · {fmt(pv.qty)} {pv.unit}
                        {pv.dot > 1 && ` · ${pv.dot} đợt`}
                      </span>
                    </td>
                  </tr>
                  {phamViCo.map((cluster) => {
                    const dong = ps.filter((x) => x.cluster_name === cluster)
                    const can = canCua(pv, cluster)
                    // "Làm ngoài" theo thực tế → phần xưởng = cần − Σ đã giao ngoài (Màn 4).
                    const giaoNgoai = dong.reduce(
                      (a, x) => a + (ln.so[x.id]?.giao ?? 0),
                      0,
                    )
                    const xuong =
                      xuongLam(pv, cluster, ln.plans) ??
                      (can != null && giaoNgoai > 0 ? Math.max(0, can - giaoNgoai) : null)
                    const qpu = pv.clusters.find((c) => c.name === cluster)?.qty_per_unit
                    return dong.map((x, i) => {
                      const so = ln.so[x.id]
                      const tu = ln.nhan_tu[x.id]
                      const cd = khoang(stages, x.stage_from, x.stage_to)
                      return (
                        <tr
                          key={x.id}
                          className={cx(
                            'd',
                            moc?.kieu === 'sua' && moc.pa.id === x.id && 'sel',
                          )}
                          tabIndex={ln.can_edit ? 0 : undefined}
                          onClick={() => moSua(x)}
                          onKeyDown={(e) => e.key === 'Enter' && moSua(x)}
                        >
                          <td>
                            {tu ? (
                              <span className="mut">
                                ↳ nhận từ {tu.map(tenDiemGon).join(', ')}
                              </span>
                            ) : (
                              <>
                                {cluster ?? 'Cả SP'}
                                {qpu != null && qpu !== 1 && (
                                  <span className="mut"> ×{fmt(qpu)}</span>
                                )}
                              </>
                            )}
                          </td>
                          <td title={cd.map(nhanCd).join(' → ')}>
                            {nhanCd(x.stage_from)}
                            {x.stage_to !== x.stage_from && <> → {nhanCd(x.stage_to)}</>}
                            {cd.length > 2 && (
                              <span className="mut"> · {cd.length} cđ</span>
                            )}
                          </td>
                          <td title={x.supplier_name}>{tenDiemGon(x.supplier_name)}</td>
                          {i === 0 && (
                            <>
                              <td className="r num" rowSpan={dong.length}>
                                {can != null ? fmt(can) : ''}
                              </td>
                              <td
                                className="r num"
                                rowSpan={dong.length}
                                title={
                                  xuong == null
                                    ? 'Chưa có phiếu giao — xưởng làm theo số thực giao'
                                    : 'Cần − khoán / đã giao ngoài'
                                }
                              >
                                {xuong != null ? (
                                  xuong ? (
                                    fmt(xuong)
                                  ) : (
                                    <span className="mut">0</span>
                                  )
                                ) : (
                                  <span className="empty">?</span>
                                )}
                              </td>
                            </>
                          )}
                          <SoO
                            n={so?.giao}
                            title={
                              x.qty != null ? `Khoán ${fmt(x.qty)}` : 'Khoán theo thực tế'
                            }
                          />
                          <SoO n={so?.dat} />
                          <SoO n={so?.loi_ve} />
                          <SoO n={so?.tra_nguyen} />
                          <SoO n={so?.chuyen_di} />
                          <SoO n={so?.o_diem} b o />
                          <td className="num">
                            {x.due_date ? (
                              ngayNgan(x.due_date, data.today)
                            ) : (
                              <span className="empty">—</span>
                            )}
                          </td>
                          <td className="num" title={x.po_code ?? undefined}>
                            {x.po_code ?? <span className="empty">—</span>}
                          </td>
                          <td className="mut" title={x.note ?? undefined}>
                            {x.note}
                          </td>
                        </tr>
                      )
                    })
                  })}
                </Fragment>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={14}>
                {fmt(ln.plans.length)} phương án · {fmt(diemDung.length)} điểm
                <span className="mut" style={{ fontWeight: 400 }}>
                  {' '}
                  · Ở điểm = Giao − Đạt về − Lỗi về − Trả nguyên − Chuyển đi · “Cần” của
                  cụm = SL SP × số cụm/SP, không cộng dọc giữa các cụm
                </span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    )

  return (
    <>
      <div className="sx-hc">
        {ln.can_edit && ln.plans.length > 0 && (
          <button
            type="button"
            className="sx-btn p"
            onClick={() => setMoc({ kieu: 'them' })}
            aria-disabled={phamVi.length === 0 || undefined}
            title={phamVi.length === 0 ? 'Lệnh chưa có dòng SP' : undefined}
          >
            + Thêm phương án
          </button>
        )}
        {diemDung.length > 1 && (
          <label className="c">
            Điểm
            <select
              value={locDiem}
              onChange={(e) => setLocDiem(e.target.value)}
              aria-label="Lọc điểm"
            >
              <option value="">tất cả</option>
              {diemDung.map(([id, ten]) => (
                <option key={id} value={id}>
                  {ten}
                </option>
              ))}
            </select>
          </label>
        )}
        <span className="mut">
          {ln.chi_xem ??
            'Khai ai làm ngoài phần nào. Bấm một dòng để sửa; xưởng làm phần còn lại.'}
        </span>
      </div>
      <div className={cx('sx-ln', moc && 'mo')}>
        {bang}
        {moc && (
          <LamNgoaiForm
            key={moc.kieu === 'sua' ? moc.pa.id : 'them'}
            moc={moc}
            lsxId={data.lsx.id}
            stages={stages}
            phamVi={phamVi}
            ln={ln}
            onXong={xong}
            onHuy={() => setMoc(null)}
          />
        )}
      </div>
    </>
  )
}

/**
 * Ô số của phiếu gia công. Chưa có phiếu → gạch nhạt; 0 → "0" chữ phụ (không nhạt hơn
 * số khác — bản vẽ UX vòng 1); âm (lệch) tô đỏ. `o` = cột Ở điểm: 0 là đã về hết.
 */
function SoO({
  n,
  b,
  o,
  title,
}: {
  n?: number
  b?: boolean
  o?: boolean
  title?: string
}) {
  return (
    <td className={cx('r num', b && 'b', n != null && n < 0 && 'stop')} title={title}>
      {n == null ? (
        <span className="empty">—</span>
      ) : n === 0 ? (
        <span className={o ? 'ok' : 'mut'}>0</span>
      ) : (
        fmt(n)
      )}
    </td>
  )
}

/** "28/12" trong năm nay, "15/01/27" khác năm — cột hẹp không cắt chữ. */
function ngayNgan(iso: string, today: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return y === today.slice(0, 4) ? `${d}/${m}` : `${d}/${m}/${y.slice(2)}`
}
