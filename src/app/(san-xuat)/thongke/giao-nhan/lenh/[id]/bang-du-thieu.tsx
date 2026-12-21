'use client'

import Link from 'next/link'
import { Fragment, useEffect, useMemo, useState } from 'react'
import {
  BAC_NHAN,
  cayDuThieu,
  congSo,
  theoCongDoan,
  type DtDong,
  type DtSo,
} from '@/lib/du-thieu'
import type { TrangLenhPayload } from '@/modules/dept/production/transfer-docs.service'
import { bacCot, ChuGiaiDt, ODuThieu } from '../../o-du-thieu'
import { cx, fmt } from '../../giao-nhan.shared'

type Chon = { key: string; ten: string; stage: string; so: DtSo[]; n: number }

/**
 * TAB ĐỦ / THIẾU của trang lệnh (B1, bản vẽ CDbbzH7k… khung 4–5, duyệt A1/A4
 * 12/12/2026). Mã → cụm → chi tiết × công đoạn; ô = còn thiếu (cần − đã nhận đạt, C3),
 * cần theo TỔNG ĐƠN của mã (Q5 — gộp mọi đợt). Bấm ô: khung "Vì sao" dưới bảng
 * bày phép tính nguyên văn. Số từ `trangLenh.du_thieu` — cùng `tinhNguon` + số dư
 * đầu với Chờ giao, Theo lệnh và lưới Lập phiếu.
 */
export function BangDuThieu({
  p,
  lap,
}: {
  p: TrangLenhPayload
  lap: (cd?: string) => string
}) {
  const nhan = (c: string) => p.stages.find((s) => s.code === c)?.label ?? c
  const cot = p.stages.filter((s) => p.du_thieu.some((d) => d.stage === s.code))
  const cay = useMemo(() => cayDuThieu(p.du_thieu), [p.du_thieu])
  const tong = useMemo(
    () =>
      theoCongDoan(
        p.du_thieu,
        cot.map((s) => s.code),
      ),
    // cot suy từ p.du_thieu + p.stages
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p.du_thieu, p.stages],
  )
  const [mo, setMo] = useState<Set<string>>(new Set())
  const [chon, setChon] = useState<Chon | null>(null)
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setChon(null)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [])

  if (!p.du_thieu.length)
    return (
      <div className="sx-grid">
        <div className="sx-rong">
          <b>
            {p.lsx.closed
              ? 'Lệnh đã xong — không còn tính đủ / thiếu'
              : 'Lệnh chưa có bảng chi tiết nên chưa tính được cần bao nhiêu'}
          </b>
          <p>
            {p.lsx.closed
              ? 'Phiếu cũ của lệnh vẫn tra ở tab Phiếu.'
              : `Kỹ thuật chưa nạp định mức cho ${p.lsx.sp} mã. Khi có bảng, ô đủ / thiếu tự hiện.`}
          </p>
          {!p.lsx.closed && (
            <Link className="lnk" href={`/thiet-lap/lo-trinh?lsx=${p.lsx.id}`}>
              Mở Lộ trình công đoạn của lệnh ›
            </Link>
          )}
        </div>
      </div>
    )

  const o = (key: string, ten: string, ds: DtDong[], st: string) => {
    const xs = ds.filter((d) => d.stage === st)
    const so = xs.length ? congSo(xs) : undefined
    return (
      <ODuThieu
        key={st}
        so={so}
        chon={chon?.key === key && chon.stage === st}
        onClick={
          so ? () => setChon({ key, ten, stage: st, so, n: xs.length }) : undefined
        }
      />
    )
  }
  const doi = (k: string) =>
    setMo((s) => {
      const n = new Set(s)
      if (n.has(k)) n.delete(k)
      else n.add(k)
      return n
    })

  return (
    <>
      <ChuGiaiDt />
      <div className="sx-grid">
        <table className="sx-tb sx-dt" style={{ minWidth: 250 + 70 + cot.length * 92 }}>
          <colgroup>
            <col style={{ width: 250 }} />
            <col style={{ width: 70 }} />
            {cot.map((s) => (
              <col key={s.code} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th>Mã · cụm · chi tiết</th>
              <th className="r">SL</th>
              {cot.map((s) => (
                <th key={s.code} className="r" title={s.label}>
                  {s.label}
                  <small>{bacCot([tong[s.code]])}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cay.map((m) => {
              const ten = p.sp_ten[m.product_code] ?? ''
              const moMa = mo.has(m.product_code)
              return (
                <Fragment key={m.product_code}>
                  <tr
                    className={cx('d', moMa && 'cum')}
                    tabIndex={0}
                    aria-expanded={moMa}
                    onClick={() => doi(m.product_code)}
                    onKeyDown={(e) => e.key === 'Enter' && doi(m.product_code)}
                  >
                    <td title={ten}>
                      {moMa ? '▾' : '▸'} <span className="ma">{m.product_code}</span>{' '}
                      <span className="mut">{ten}</span>
                    </td>
                    <td className="r num">{fmt(p.sp_sl[m.product_code] ?? 0)}</td>
                    {cot.map((s) =>
                      o(`m|${m.product_code}`, m.product_code, m.dong, s.code),
                    )}
                  </tr>
                  {moMa &&
                    m.cums.map((c) => {
                      const kc = `c|${m.product_code}|${c.cum}`
                      const coCum = c.dong.some((d) => d.bac === 'cum')
                      const dongCum = coCum
                        ? c.dong.filter((d) => d.bac === 'cum')
                        : c.dong
                      return (
                        <Fragment key={kc}>
                          <tr className="d">
                            <td className="t1" title={c.cum}>
                              ▾ {c.cum}{' '}
                              <span className="mut">
                                {coCum ? 'cụm' : 'chi tiết rời'}
                              </span>
                            </td>
                            <td className="r"></td>
                            {cot.map((s) => o(kc, c.cum, dongCum, s.code))}
                          </tr>
                          {c.cts.map((ct) => {
                            const kt = `${kc}|${ct.name}`
                            return (
                              <tr key={kt}>
                                <td className="t2" title={ct.name}>
                                  {ct.name}
                                </td>
                                <td className="r"></td>
                                {cot.map((s) => o(kt, ct.name, ct.dong, s.code))}
                              </tr>
                            )
                          })}
                        </Fragment>
                      )
                    })}
                </Fragment>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={2}>Còn thiếu cả lệnh</td>
              {cot.map((s) => {
                const x = tong[s.code]?.[0]
                return (
                  <td key={s.code} className="r num">
                    {x ? fmt(x.thieu) : '—'}
                  </td>
                )
              })}
            </tr>
          </tfoot>
        </table>
      </div>

      {chon && (
        <div className="sx-vs" role="region" aria-label="Vì sao ô này">
          <div>
            <h5>
              Vì sao · {nhan(chon.stage)} · {chon.ten}
            </h5>
            {chon.so.map((x) => (
              <div className="eq" key={x.bac}>
                <span className="mut">{BAC_NHAN[x.bac]}:</span> cần <b>{fmt(x.need)}</b> ·
                xong ở {nhan(chon.stage)} <b>{fmt(x.done)}</b> · đã giao đi{' '}
                <b>{fmt(x.shipped)}</b> · tổ sau nhận đạt <b>{fmt(x.nhan)}</b>
                <br />
                còn thiếu = <b className="w">{fmt(x.thieu)}</b>
                {chon.n === 1 && (
                  <span className="mut">
                    {' '}
                    = {fmt(x.need)} − {fmt(x.nhan)}
                  </span>
                )}{' '}
                <span className="mut">
                  = chờ giao {fmt(x.cho)} + chưa làm {fmt(x.chua_lam)}
                  {x.dang_di > 0 && ` + đang đi / chênh ${fmt(x.dang_di)}`}
                  {chon.n > 1 &&
                    ` · cộng từng dòng của ${chon.n} dòng, dư không bù thiếu`}
                </span>
              </div>
            ))}
          </div>
          <div>
            <h5>Số này từ đâu · làm gì tiếp</h5>
            <ol>
              <li>
                Cần = SL mã × định mức, cộng mọi đợt{' '}
                <span className="mut">(không cộng hao hụt)</span>
              </li>
              <li>
                Đã giao = số dư đầu suy từ sổ + phiếu giao sau ngày áp dụng{' '}
                <span className="mut">(trừ phiếu huỷ / đảo)</span>
              </li>
              <li>
                Nhận đạt = phần tổ sau xác nhận ĐẠT{' '}
                <span className="mut">
                  (phiếu chờ nhận, hàng lỗi, thiếu lúc nhận chưa tính — xem Xử lý chênh)
                </span>
              </li>
              {!p.lsx.closed && chon.so.some((x) => x.cho > 0) && (
                <li>
                  <Link className="lnk" href={lap(chon.stage)}>
                    Lập phiếu giao {nhan(chon.stage)} ›
                  </Link>
                </li>
              )}
              <li>
                <button type="button" className="lnk" onClick={() => setChon(null)}>
                  Đóng (Esc)
                </button>
              </li>
            </ol>
          </div>
        </div>
      )}
    </>
  )
}
