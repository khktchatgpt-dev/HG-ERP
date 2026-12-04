'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { DanhSachThang as Data } from '@/modules/dept/accounting/cong-no-thang.service'
import { monthTotals, type MonthRow } from '@/lib/cong-no-thang'
import { Khung, mm, money } from './bang-tinh.shared'

/**
 * MÀN 1 — CÔNG NỢ NCC CỦA MỘT THÁNG (khuôn C, bản vẽ bản 3 duyệt 31/10/2026).
 *
 * Mỗi NCC một dòng, ba số của tháng — đúng dòng "Tổng cộng T10/2026" Kế toán
 * chốt trong sổ Excel. Bấm tên NCC mở sổ riêng của NCC đó (Màn 2). Không còn dư
 * đầu / đã trả / dư cuối / điều khoản / công tắc: chủ dự án chấm "nhiều số thừa".
 *
 * Mọi tháng có sẵn trong trang, nên ‹ › đổi tháng TỨC THÌ (không tải lại); URL
 * vẫn ghi `?ky=` để gửi link cho nhau.
 *
 * Cột "Có hoá đơn" + tab "Còn phiếu chưa có hoá đơn" (0306, bản vẽ
 * XrJg473jDFvKXHZfKAX6vA bản 2): đếm PHIẾU NHẬP, không đếm phiếu đảo — cùng số
 * `in_docs`/`invoiced` của `monthRows` mà sổ một NCC đếm ở dòng tháng.
 */

type Loc = 'all' | 'thieu' | 'du'
const thieuHd = (r: MonthRow) => r.invoiced < r.in_docs
const duHd = (r: MonthRow) => r.in_docs > 0 && r.invoiced === r.in_docs
export function DanhSachThang({ data, ky }: { data: Data; ky?: string }) {
  const months = data.months.map((m) => m.month)
  // Tháng trên URL thắng, kể cả tháng chưa có phiếu (bày trạng thái rỗng có lối về tháng gần nhất).
  const [month, setMonth] = useState(ky ?? months[0] ?? '')
  const [q, setQ] = useState('')
  const [loc, setLoc] = useState<Loc>('all')

  const pick = (m: string) => {
    setMonth(m)
    window.history.replaceState(null, '', `?ky=${m}`)
  }
  const i = months.indexOf(month)
  const older = i >= 0 ? months[i + 1] : months[0]
  const newer = i > 0 ? months[i - 1] : undefined

  const all = data.byMonth[month] ?? []
  const needle = q.trim().toLowerCase()
  const rows = all.filter(
    (r) =>
      (!needle || r.supplier_name.toLowerCase().includes(needle)) &&
      (loc === 'all' || (loc === 'thieu' ? thieuHd(r) : duHd(r))),
  )
  const soThieu = all.filter(thieuHd).length
  const soDu = all.filter(duHd).length
  const phieuNhap = all.reduce((s, r) => s + r.in_docs, 0)
  const coHd = all.reduce((s, r) => s + r.invoiced, 0)
  const hdRows = rows.filter((r) => r.currency === 'VND')
  const hdLoc = {
    in: hdRows.reduce((s, r) => s + r.in_docs, 0),
    co: hdRows.reduce((s, r) => s + r.invoiced, 0),
  }
  const totals = monthTotals(rows)
  const vnd = rows.filter((r) => r.currency === 'VND')
  const other = totals.filter((t) => t.currency !== 'VND')
  const tVnd = totals.find((t) => t.currency === 'VND')

  return (
    <Khung>
      <div className="bt-tool">
        <button
          type="button"
          className="bt-btn sq"
          aria-label="Tháng trước"
          disabled={!older}
          onClick={() => older && pick(older)}
        >
          ‹
        </button>
        <select
          className="bt-btn"
          aria-label="Tháng"
          value={month}
          onChange={(e) => pick(e.target.value)}
        >
          {!months.includes(month) && month && (
            <option value={month}>Tháng {mm(month)}</option>
          )}
          {data.months.map((m) => (
            <option key={m.month} value={m.month}>
              Tháng {mm(m.month)}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="bt-btn sq"
          aria-label="Tháng sau"
          disabled={!newer}
          onClick={() => newer && pick(newer)}
        >
          ›
        </button>
        <input
          className="bt-input"
          type="search"
          placeholder="Tìm nhà cung cấp…"
          aria-label="Tìm nhà cung cấp"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="bt-right">
          {all.length > 0 && (
            <a
              className="bt-btn p"
              href={`/api/dept/accounting/cong-no-thang/export?ky=${month}`}
            >
              Xuất Excel tháng {Number(month.slice(5))}
            </a>
          )}
        </div>
      </div>

      {all.length === 0 ? (
        <div className="bt-empty">
          <b>Tháng {mm(month)} chưa có phiếu nhập nào gắn đơn mua.</b>
          {months[0] && (
            <button type="button" className="bt-btn" onClick={() => pick(months[0])}>
              Xem tháng {mm(months[0])}
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="bt-tabs" role="tablist" aria-label="Lọc theo hoá đơn">
            {(
              [
                ['all', 'Tất cả', `${all.length} NCC`],
                ['thieu', 'Còn phiếu chưa có hoá đơn', String(soThieu)],
                ['du', 'Đủ hoá đơn', String(soDu)],
              ] as const
            ).map(([k, label, n]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={loc === k}
                className={loc === k ? 'on' : undefined}
                onClick={() => setLoc(k)}
              >
                {label}
                <span className="n">{n}</span>
              </button>
            ))}
          </div>
          <div className="bt-info">
            Tháng {mm(month)}: {phieuNhap} phiếu nhập, {coHd} phiếu có hoá đơn · tiền gồm
            VAT theo đơn mua · bấm tên nhà cung cấp để mở sổ và ghi hoá đơn
          </div>
          <div className="bt-scroll">
            <table className="xl">
              <thead>
                <tr>
                  <th style={{ width: 48 }}>STT</th>
                  <th>Nhà cung cấp</th>
                  <th style={{ width: 80 }}>Số phiếu</th>
                  <th style={{ width: 170 }}>Thành tiền chưa VAT</th>
                  <th style={{ width: 140 }}>VAT</th>
                  <th style={{ width: 190 }}>Tổng cộng T{mm(month)}</th>
                  <th style={{ width: 140 }}>Có hoá đơn</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="mut">
                      {needle ? (
                        <>
                          Không NCC nào tên chứa “{q.trim()}”
                          {loc !== 'all' ? ' trong tab này' : ''} tháng {mm(month)}.{' '}
                          <button type="button" className="more" onClick={() => setQ('')}>
                            Bỏ tìm
                          </button>
                        </>
                      ) : loc === 'thieu' ? (
                        <>
                          Tháng {mm(month)} không còn phiếu nhập nào chưa có hoá đơn. Xuất
                          Excel để đối chiếu với bảng kê hoá đơn mua vào trên MISA
                          {newer ? (
                            <>
                              , hoặc{' '}
                              <button
                                type="button"
                                className="more"
                                onClick={() => pick(newer)}
                              >
                                sang tháng {mm(newer)}
                              </button>
                            </>
                          ) : null}
                          .
                        </>
                      ) : (
                        <>
                          Tháng {mm(month)} chưa NCC nào đủ hoá đơn — ghi hoá đơn ở sổ
                          từng NCC.{' '}
                          <button
                            type="button"
                            className="more"
                            onClick={() => setLoc('thieu')}
                          >
                            Xem NCC còn thiếu
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                )}
                {vnd.map((r, k) => (
                  <Dong key={r.supplier_id} r={r} stt={k + 1} month={month} />
                ))}
                {other.map((t) => (
                  <GroupOther
                    key={t.currency}
                    t={t}
                    rows={rows.filter((r) => r.currency === t.currency)}
                    month={month}
                  />
                ))}
              </tbody>
              {tVnd && (
                <tfoot>
                  <tr>
                    <td colSpan={2}>
                      Tổng cộng T{mm(month)} · {tVnd.suppliers} NCC
                      {needle || loc !== 'all' ? ' (đang lọc)' : ''}
                    </td>
                    <td className="r">{tVnd.docs}</td>
                    <td className="r">{money(tVnd.net)}</td>
                    <td className="r">{money(tVnd.vat)}</td>
                    <td className="r">{money(tVnd.amount)}</td>
                    <td className="r">
                      {hdLoc.co} / {hdLoc.in} phiếu
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </>
      )}
    </Khung>
  )
}

function Dong({ r, stt, month }: { r: MonthRow; stt: number; month: string }) {
  const c = r.currency
  return (
    <tr className={r.amount < 0 ? 'neg' : undefined}>
      <td className="c">{stt}</td>
      <td className="nw">
        <Link
          className="link"
          href={`/finance/so-cong-no/ncc/${r.supplier_id}?tu=${month}&den=${month}`}
        >
          {r.supplier_name}
        </Link>
        {r.reversals > 0 && <span className="tag">có phiếu đảo</span>}
        {r.unpriced > 0 && <span className="tag">{r.unpriced} dòng chưa giá</span>}
      </td>
      <td className="r">{r.docs}</td>
      <td className="r">{money(r.net, c)}</td>
      <td className="r">{money(r.vat, c)}</td>
      <td className="r">
        {money(r.amount, c)}
        {c !== 'VND' ? ` ${c}` : ''}
      </td>
      <CoHoaDon r={r} />
    </tr>
  )
}

/** "x / y" phiếu nhập có hoá đơn + vạch tiến độ; đủ thì xanh. */
function CoHoaDon({ r }: { r: MonthRow }) {
  if (r.in_docs === 0) return <td className="r mut">—</td>
  const du = r.invoiced === r.in_docs
  return (
    <td className={du ? 'hd-du' : undefined}>
      <span className="hd-bar" aria-hidden="true">
        <i style={{ width: `${Math.round((r.invoiced / r.in_docs) * 100)}%` }} />
      </span>
      <span className={du ? undefined : 'mut'}>
        {r.invoiced} / {r.in_docs}
        {du ? ' ✓' : ''}
      </span>
    </td>
  )
}

/** Nhóm ngoại tệ cuối bảng — tổng riêng, không cộng vào VND. */
function GroupOther({
  t,
  rows,
  month,
}: {
  t: ReturnType<typeof monthTotals>[number]
  rows: MonthRow[]
  month: string
}) {
  return (
    <>
      <tr className="band">
        <td colSpan={7}>Ngoại tệ {t.currency}</td>
      </tr>
      {rows.map((r, k) => (
        <Dong key={r.supplier_id} r={r} stt={k + 1} month={month} />
      ))}
      <tr className="tot">
        <td colSpan={2}>
          Tổng cộng T{mm(month)} · {t.suppliers} NCC ({t.currency})
        </td>
        <td className="r">{t.docs}</td>
        <td className="r">{money(t.net, t.currency)}</td>
        <td className="r">{money(t.vat, t.currency)}</td>
        <td className="r">
          {money(t.amount, t.currency)} {t.currency}
        </td>
        <td className="r">
          {rows.reduce((s, r) => s + r.invoiced, 0)} /{' '}
          {rows.reduce((s, r) => s + r.in_docs, 0)} phiếu
        </td>
      </tr>
    </>
  )
}
