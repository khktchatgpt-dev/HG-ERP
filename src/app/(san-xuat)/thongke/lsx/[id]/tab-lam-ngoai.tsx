'use client'

import { Fragment, useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  canCua,
  gomTheoMa,
  khoang,
  phamViTuLenh,
  xuongLam,
  type PhuongAn,
} from '@/lib/lam-ngoai'
import { cx, dmy, fmt } from './ho-so-lenh.shared'
import { LamNgoaiForm, type Moc } from './lam-ngoai-form'
import type { HoSoLenhCtx } from './useHoSoLenh'

/**
 * TAB "LÀM NGOÀI" của Hồ sơ lệnh (gia công ngoài B1, 17/12/2026 — bản vẽ
 * https://claude.ai/artifact/XjhnTj3ksfKYmBZrchjSDa, duyệt B1-1…B1-7). Trả lời:
 * "SP / cụm nào của lệnh này làm ngoài, ở điểm nào, từ công đoạn nào tới công đoạn nào?"
 * Phương án gom theo MÃ (gộp đợt — B1-3); sau mỗi phạm vi là dòng "Xưởng làm" = phần
 * tổ trong xưởng còn phải làm. Đã giao · Đã nhận · Ở điểm đọc phiếu gia công (B2 bước 3a,
 * cùng lib/gia-cong-so với Sổ gia công).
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
        <table className="sx-tb sx-lnt" style={{ minWidth: 1180 }}>
          <colgroup>
            <col style={{ width: 210 }} />
            <col style={{ width: 200 }} />
            <col style={{ width: 140 }} />
            <col style={{ width: 76 }} />
            <col style={{ width: 84 }} />
            <col style={{ width: 76 }} />
            <col style={{ width: 76 }} />
            <col style={{ width: 76 }} />
            <col style={{ width: 82 }} />
            <col style={{ width: 96 }} />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th>Mã · SP / cụm</th>
              <th>Khoảng công đoạn</th>
              <th>Điểm</th>
              <th className="r">Cần</th>
              <th className="r">Làm ngoài</th>
              <th className="r">Đã giao</th>
              <th className="r">Đã nhận</th>
              <th className="r">Ở điểm</th>
              <th>Hạn điểm</th>
              <th>Đơn gia công</th>
              <th>Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            {nhom.map(({ pv, plans: ps }) => {
              const phamViCo = [...new Set(ps.map((x) => x.cluster_name))]
              return (
                <Fragment key={pv.product_code}>
                  <tr className="grp">
                    <td colSpan={11}>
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
                    return (
                      <Fragment key={cluster ?? ''}>
                        {dong.map((x, i) => (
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
                              {cluster ?? 'Cả SP'}
                              {qpu != null && <span className="mut"> ×{fmt(qpu)}</span>}
                              {x.auto_created && <span className="mut"> · tự tạo</span>}
                              {ln.nhan_tu[x.id] && (
                                <span className="mut">
                                  {' '}
                                  · nhận từ {ln.nhan_tu[x.id].join(', ')}
                                </span>
                              )}
                            </td>
                            <td>
                              <span className="sx-lnk">
                                {khoang(stages, x.stage_from, x.stage_to).map((c) => (
                                  <i key={c}>{nhanCd(c)}</i>
                                ))}
                              </span>
                            </td>
                            <td>{x.supplier_name}</td>
                            <td className="r num">
                              {i === 0 && can != null ? fmt(can) : ''}
                            </td>
                            <td className="r num">
                              {x.qty != null ? (
                                fmt(x.qty)
                              ) : (
                                <span className="mut">thực tế</span>
                              )}
                            </td>
                            <SoO n={ln.so[x.id]?.giao} />
                            <SoO
                              n={ln.so[x.id]?.dat}
                              title={
                                ln.so[x.id]?.loi_ve
                                  ? `+ ${fmt(ln.so[x.id].loi_ve)} lỗi về`
                                  : undefined
                              }
                            />
                            <SoO n={ln.so[x.id]?.o_diem} b />
                            <td className="num">
                              {x.due_date ? (
                                dmy(x.due_date)
                              ) : (
                                <span className="empty">—</span>
                              )}
                            </td>
                            <td className="num">
                              {x.po_code ?? <span className="empty">—</span>}
                            </td>
                            <td className="mut" title={x.note ?? undefined}>
                              {x.note}
                            </td>
                          </tr>
                        ))}
                        <tr className="xl">
                          <td colSpan={3}>
                            <span className="mut">
                              {cluster ?? 'Cả SP'} — xưởng làm phần còn lại
                            </span>
                          </td>
                          <td></td>
                          <td className="r num">{xuong != null ? fmt(xuong) : ''}</td>
                          <td colSpan={6} className="mut">
                            {xuong == null
                              ? 'theo số thực giao — chưa có phiếu giao'
                              : giaoNgoai > 0 && dong.some((x) => x.qty == null)
                                ? 'cần − đã giao ngoài'
                                : ''}
                          </td>
                        </tr>
                      </Fragment>
                    )
                  })}
                </Fragment>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={11}>
                {fmt(ln.plans.length)} phương án · {fmt(diemDung.length)} điểm
                <span className="mut" style={{ fontWeight: 400 }}>
                  {' '}
                  · “Cần” của cụm = SL SP × số cụm/SP, không cộng dọc giữa các cụm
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

/** Ô số của phiếu gia công: 0 / chưa có phiếu thì gạch nhạt, âm (lệch) tô đỏ. */
function SoO({ n, b, title }: { n?: number; b?: boolean; title?: string }) {
  return (
    <td className={cx('r num', b && 'b', n != null && n < 0 && 'stop')} title={title}>
      {n ? fmt(n) : <span className="empty">—</span>}
    </td>
  )
}
