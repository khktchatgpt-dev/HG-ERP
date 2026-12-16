'use client'

import './tu-file.css'
import Link from 'next/link'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { FIELD_LABEL } from '@/lib/lsx-tu-file'
import { isoToVn, maskVnDate, vnToIso } from '@/lib/date-vn'
import { LuoiSoat } from './luoi-soat'
import { fmtDmy, TAB_LABEL, type Tab } from './tu-file.shared'
import { useTuFile, type TuFileCtx } from './useTuFile'

/**
 * TẠO LỆNH TỪ FILE EXCEL (B1 + B3 — khuôn F). Sale tải tờ LSX → bảng soát (khớp hồ sơ
 * từng dòng / SP gốc của chi tiết) → Tạo: mỗi PO một đơn bán + một lệnh NHÁP.
 *
 * Dựng lại KHÔNG kit 16/12/2026 (bản vẽ JB3XxQpmdvofkGMSoeGMmq, bảng "Vẽ lại 16/12",
 * duyệt Q1–Q4): CSS riêng `tu-file.css` (`.lf.lf`, khung chép Kho), khung chốt chiều
 * cao — chỉ lưới cuộn; đầu đơn một dải chip; "Cách đọc cột" là ngăn phải.
 */
export function TuFileScreen() {
  const d = useTuFile()
  const goc = useRef<HTMLDivElement>(null)
  const [cao, setCao] = useState('calc(100dvh - 60px)')
  useLayoutEffect(() => {
    const el = goc.current
    if (!el) return
    const doi = () =>
      setCao(`calc(100dvh - ${Math.round(el.getBoundingClientRect().top)}px)`)
    doi()
    window.addEventListener('resize', doi)
    return () => window.removeEventListener('resize', doi)
  }, [])

  return (
    <div ref={goc} className="lf lf -m-6" style={{ height: cao }}>
      <div className="lf-ph">
        <span className="crumb">
          <Link href="/sales">Bán hàng</Link> ›{' '}
          <Link href="/sales/lsx">Lệnh sản xuất</Link> ›
        </span>
        <h1>Tạo lệnh từ file Excel</h1>
        <div className="lf-ap">
          {d.file && (
            <div>
              <ChonFile d={d} className="lf-btn">
                Chọn file khác
              </ChonFile>
              {d.p && (
                <button
                  type="button"
                  className="lf-btn"
                  aria-pressed={d.showCols}
                  onClick={() => d.setShowCols(!d.showCols)}
                >
                  Cách đọc cột {d.showCols ? '◂' : '▸'}
                </button>
              )}
            </div>
          )}
          <div>
            <Link href="/sales/lsx" className="lf-btn">
              Huỷ
            </Link>
          </div>
        </div>
      </div>

      {d.busy === 'doc' ? (
        <p className="g" style={{ padding: '14px' }}>
          Đang đọc {d.file?.name ?? 'file'}…
        </p>
      ) : !d.file ? (
        <ChuaChon d={d} />
      ) : d.readErr || d.p?.sheet.fatal ? (
        <div className="lf-drop">
          <span className="stop">{d.readErr ?? d.p?.sheet.fatal}</span>
          <span className="g">
            Kiểm tra file có đúng là tờ LSX (sheet LSX đứng đầu), rồi{' '}
            <ChonFile d={d} className="lk">
              chọn lại file
            </ChonFile>
            .
          </span>
        </div>
      ) : (
        d.p && <BangSoat d={d} />
      )}
    </div>
  )
}

function ChonFile({
  d,
  className,
  children,
}: {
  d: TuFileCtx
  className: string
  children: ReactNode
}) {
  return (
    <label className={className}>
      {children}
      <input
        type="file"
        accept=".xlsx"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void d.read(f)
        }}
      />
    </label>
  )
}

function ChuaChon({ d }: { d: TuFileCtx }) {
  const [over, setOver] = useState(false)
  return (
    <div
      className={over ? 'lf-drop on' : 'lf-drop'}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const f = e.dataTransfer.files?.[0]
        if (f) void d.read(f)
      }}
    >
      <ChonFile d={d} className="lf-btn p">
        Chọn file LSX (.xlsx)
      </ChonFile>
      <span className="g">
        hoặc kéo thả vào đây — đọc sheet đầu tiên, lấy kèm ảnh nhúng. File .xls: mở bằng
        Excel, lưu lại thành .xlsx.
      </span>
    </div>
  )
}

/** Ô ngày nhận gõ dd/mm/yyyy — không dùng ô ngày của trình duyệt (hiện theo ngôn ngữ máy). */
function NgayNhan({ d }: { d: TuFileCtx }) {
  const [text, setText] = useState(isoToVn(d.received))
  const [seen, setSeen] = useState(d.received)
  if (seen !== d.received) {
    setSeen(d.received)
    setText(isoToVn(d.received))
  }
  const sai = text.trim() !== '' && !vnToIso(text)
  return (
    <input
      id="tf-nhan"
      className={sai ? 'm bad' : 'm'}
      style={{ width: 88 }}
      inputMode="numeric"
      placeholder="dd/mm/yyyy"
      value={text}
      title={sai ? 'Ngày chưa đúng dạng dd/mm/yyyy' : undefined}
      onChange={(e) => {
        const v = maskVnDate(e.target.value)
        setText(v)
        const iso = vnToIso(v)
        if (iso || v.trim() === '') {
          setSeen(iso ?? '')
          d.setReceived(iso ?? '')
        }
      }}
    />
  )
}

function BangSoat({ d }: { d: TuFileCtx }) {
  const p = d.p!
  const TABS: Tab[] = ['all', 'ok', 'block', 'review']
  const blocked = d.blockers.length > 0
  const first = d.blockers[0]
  const ok = d.count('ok') + d.count('review')
  return (
    <>
      <div className="lf-chips">
        <div className="lf-chip" title={`${p.file_name} · sheet ${p.sheet_name}`}>
          <span className="k">File</span>
          <span className="m" style={{ fontSize: 12 }}>
            {p.file_name.length > 30 ? `${p.file_name.slice(0, 28)}…` : p.file_name}
          </span>
        </div>
        <div className="lf-chip">
          <label className="k" htmlFor="tf-khach">
            Khách
          </label>
          <select
            id="tf-khach"
            className={p.customer ? undefined : 'bad'}
            style={{ width: 130 }}
            value={p.customer?.id ?? ''}
            onChange={(e) => e.target.value && d.setCustomer(e.target.value)}
          >
            <option value="">— chọn khách —</option>
            {p.customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} · {c.name}
              </option>
            ))}
          </select>
          {!p.customer && p.sheet.head.customer_text && (
            <span className="g" style={{ fontSize: 12 }}>
              tờ ghi “{p.sheet.head.customer_text}”
            </span>
          )}
        </div>
        <div className="lf-chip">
          <label className="k" htmlFor="tf-so">
            Số lệnh
          </label>
          <input
            id="tf-so"
            className={d.lsxCode.trim() ? 'm' : 'm bad'}
            style={{ width: 160 }}
            value={d.lsxCode}
            maxLength={50}
            onChange={(e) => d.setLsxCode(e.target.value)}
          />
        </div>
        <div className="lf-chip">
          <label className="k" htmlFor="tf-nhan">
            Nhận
          </label>
          <NgayNhan d={d} />
        </div>
        <div className="lf-chip">
          <span className="k">Xuất</span>
          <span className="m">{fmtDmy(d.shipDate)}</span>
        </div>
        <div className="lf-chip" title={d.orderCodes.join('\n')}>
          <span className="k">Tờ</span>
          {d.parentCount > 0 && <b>Chi tiết của bộ</b>}
          <span className={d.parentCount > 0 ? 'g' : undefined}>
            {d.parentCount > 0 && '· '}
            {d.orderCodes.length} PO
            {d.parentCount > 0 && ` · ${d.parentCount} SP gốc`}
          </span>
        </div>
      </div>

      <div className="lf-tabs" role="tablist">
        {TABS.map((t) => {
          const n = d.count(t)
          return (
            <button
              key={t}
              type="button"
              role="tab"
              className="lf-tab"
              aria-selected={d.tab === t}
              onClick={() => d.setTab(t)}
            >
              {TAB_LABEL[t]}{' '}
              <span
                className={`m ${n && t === 'block' ? 'stop' : n && t === 'review' ? 'warn' : ''}`}
              >
                {n}
              </span>
            </button>
          )
        })}
        {d.parentCount > 0 && d.tab === 'all' && (
          <span className="r">
            <button type="button" className="lk" onClick={() => d.openAll(true)}>
              Mở hết
            </button>
            <button type="button" className="lk" onClick={() => d.openAll(false)}>
              Gập hết
            </button>
          </span>
        )}
      </div>

      <div className="lf-body">
        <LuoiSoat d={d} />
        {d.showCols && <CachDocCot d={d} />}
      </div>

      <div className="lf-commit">
        <div className="mt">
          <span className="k">Khớp</span>
          <span className="v">
            {ok}/{d.lines.length}
          </span>
        </div>
        <div className="mt">
          <span className="k">Đơn bán</span>
          <span className="v">{d.orderCodes.length}</span>
        </div>
        <div className="mt">
          <span className="k">Lệnh nháp</span>
          <span className="v">1</span>
        </div>
        <div className="why">
          {d.createErr ? (
            <span className="s" style={{ textDecoration: 'none', cursor: 'default' }}>
              {d.createErr}
            </span>
          ) : first ? (
            <Vuong d={d} />
          ) : (
            <span className="s done">
              Đủ điều kiện tạo
              {d.imagesToAttach > 0 &&
                ` · gắn ảnh tờ cho ${d.imagesToAttach} hồ sơ chưa ảnh`}
            </span>
          )}
          {d.lateCount > 0 && !d.createErr && (
            <span className="w">
              {d.shipFix ? (
                <>
                  Đã đổi {d.lateCount} dòng ngày xuất sang năm sau ·{' '}
                  <button
                    type="button"
                    className="lk"
                    onClick={() => d.setShipFix(false)}
                  >
                    Hoàn tác
                  </button>
                </>
              ) : (
                <>
                  {d.lateCount} dòng xuất trước ngày nhận {fmtDmy(d.received || null)} ·{' '}
                  <button type="button" className="lk" onClick={() => d.setShipFix(true)}>
                    Đổi sang năm sau
                  </button>{' '}
                  ·{' '}
                  <button type="button" className="lk" onClick={() => d.setTab('review')}>
                    xem
                  </button>
                </>
              )}
            </span>
          )}
        </div>
        <div className="go">
          <button
            type="button"
            className="lf-btn p"
            onClick={() => (blocked ? first?.go?.() : void d.create())}
            disabled={d.busy === 'tao'}
            aria-disabled={blocked}
          >
            {d.busy === 'tao' ? 'Đang tạo…' : 'Tạo đơn + lệnh nháp'}
          </button>
        </div>
      </div>
    </>
  )
}

/** Câu chặn đầu tiên — MỘT dòng, bấm được (nhảy tới chỗ gỡ); còn vướng khác thì đếm. */
function Vuong({ d }: { d: TuFileCtx }) {
  const b = d.blockers[0]
  const more = d.blockers.length - 1
  const all = d.blockers.map((x) => x.text).join('\n')
  const text = `${b.text}${more > 0 ? ` (+${more} vướng khác)` : ''} ›`
  if (b.href)
    return (
      <Link href={b.href} className="s" title={all}>
        {text}
      </Link>
    )
  return (
    <button type="button" className="s" title={all} onClick={b.go}>
      {text}
    </button>
  )
}

function CachDocCot({ d }: { d: TuFileCtx }) {
  const p = d.p!
  const read = p.sheet.columns.filter((c) => c.field && c.field !== 'skip').length
  return (
    <aside className="lf-fb" aria-label="Cách đọc cột của tờ">
      <h2>
        <span>
          Cách đọc cột · {read}/{p.sheet.columns.length}
        </span>
        <button
          type="button"
          className="lk"
          aria-label="Đóng"
          onClick={() => d.setShowCols(false)}
        >
          ✕
        </button>
      </h2>
      <p className="g" style={{ margin: 0, padding: '6px 12px', fontSize: 12 }}>
        Hàng tiêu đề {p.sheet.header_row} · sheet “{p.sheet_name}”
      </p>
      <table>
        <tbody>
          {p.sheet.columns.map((c) => (
            <tr key={c.col}>
              <td>{c.header}</td>
              <td className={!c.field || c.field === 'skip' ? 'warn' : 'g'}>
                {c.field ? FIELD_LABEL[c.field] : 'Không đọc'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </aside>
  )
}
