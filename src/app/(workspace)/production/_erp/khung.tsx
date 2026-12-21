'use client'

import './sx.css'
import Link from 'next/link'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

/**
 * KHUNG CHUNG CỦA KHU SẢN XUẤT — lối ERP, viết tay, không kit (B1 cấu hình
 * công đoạn, bản vẽ https://claude.ai/artifact/4VNmsX9hoLFmgic9AGrCci, duyệt
 * 03/11/2026). Cùng cách `warehouse/_erp/khung.tsx` nhưng là đồ riêng của Sản
 * xuất: phòng khác không import, Sản xuất không import của Kho.
 *
 * Tầng: `DauTrang` (+ Action Pane) · `TabNgang` · lưới / vùng thân · `ThanhTT`.
 * Kiểu ở `sx.css`.
 */

/**
 * Gốc của một màn. Huỷ đệm của `<main>` (shell không `bare`) và CHỐT CHIỀU CAO
 * = 100dvh − đỉnh màn, để chỉ vùng thân cuộn — đầu trang, tab, thanh trạng
 * thái đứng yên.
 */
export function SxKhung({
  children,
  label,
  bare = false,
}: {
  children: ReactNode
  label?: string
  /**
   * true = vỏ đã `bare` (nhóm route `(san-xuat)`): `<main>` không đệm nên KHÔNG
   * trừ lề. Chiều cao vẫn phải tự chốt bằng đo đỉnh — `<main>` bare là khối
   * `overflow: auto` chứ không phải cột flex, `flex: 1` trong đó vô nghĩa (đo
   * 03/11: màn cao 3.100px, cuộn cả trang, đầu/chân dính vô hiệu).
   */
  bare?: boolean
}) {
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
    <div
      ref={goc}
      className={bare ? 'sx' : 'sx -m-4 sm:-mx-6 sm:-my-6'}
      style={{ height: cao }}
      aria-label={label}
    >
      {children}
    </div>
  )
}

/** Tầng 1 — "Sản xuất ›" + tên màn + một dòng ngữ cảnh + Action Pane góc phải. */
export function DauTrang({
  crumb = 'Sản xuất',
  back,
  title,
  ctx,
  actions,
}: {
  crumb?: ReactNode
  /** Màn con: lối "‹ nhãn" thay đường dẫn ở khổ hẹp (≤ 839px). Màn gốc của menu bỏ trống. */
  back?: { href: string; label: string }
  title: ReactNode
  /** Một dòng ngữ cảnh cạnh tên — KHÔNG lặp số đã có ở tab / thanh trạng thái. */
  ctx?: ReactNode
  /** Các `ApNhom` — nhóm thao tác dòng trước, nhóm mở màn khác sau, nút chính cuối. */
  actions?: ReactNode
}) {
  return (
    <div className="sx-ph">
      <span className="crumb">{crumb} ›</span>
      {back && <LuiVe href={back.href}>{back.label}</LuiVe>}
      <h1>{title}</h1>
      {ctx && <span className="ctx">{ctx}</span>}
      {actions && (
        <div className="sx-ap" role="toolbar" aria-label="Thao tác">
          {actions}
        </div>
      )}
    </div>
  )
}

/**
 * Lối quay lại màn cha — chỉ HIỆN ở khổ hẹp (≤ 839px), khi đó đường dẫn "Sản xuất ›
 * Cấu hình › …" ẩn đi (B1 bản vẽ "Bản 2 · mọi khổ màn", 22/12/2026). Đặt cạnh
 * `.crumb` trong `.tb3-ph .t`; `DauTrang` tự đặt khi có `back`.
 */
export function LuiVe({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="sx-back">
      ‹ {children}
    </Link>
  )
}

export function ApNhom({ children }: { children: ReactNode }) {
  return <div>{children}</div>
}

/**
 * Một nút của Action Pane. `why` = vì sao đang khoá — nút vẫn nhìn thấy, mờ,
 * nói lý do NGAY CẠNH (không giấu trong tooltip) và trong tên đọc màn hình.
 */
export function ApNut({
  children,
  href,
  onClick,
  primary = false,
  why,
  busy = false,
}: {
  children: ReactNode
  href?: string
  onClick?: () => void
  primary?: boolean
  why?: string | null
  busy?: boolean
}) {
  const cls = primary ? 'sx-btn p' : 'sx-btn'
  if (why)
    return (
      <>
        <span className={cls} aria-disabled="true" role="button" tabIndex={0}>
          {children}
        </span>
        <span className="sx-why">{why}</span>
      </>
    )
  if (href)
    return (
      <Link href={href} className={cls}>
        {children}
      </Link>
    )
  return (
    <button type="button" className={cls} onClick={onClick} aria-busy={busy || undefined}>
      {busy ? 'Đang lưu…' : children}
    </button>
  )
}

/**
 * Một nhóm nút của Action Pane có nhãn nhỏ phía trên (Xem · Liên quan · Tạo…) —
 * dáng Dynamics, dùng trong `.tb3-ap` (Tồn BTP, Lập phiếu, Giao nhận — 10/12/2026).
 */
export function ApNhomNhan({ lb, children }: { lb: string; children: ReactNode }) {
  return (
    <div className="g">
      <span className="lb">{lb}</span>
      <div className="row">{children}</div>
    </div>
  )
}

export type TabMuc = {
  key: string
  label: ReactNode
  on: boolean
  n?: number
  onClick: () => void
  /** Tab chưa dùng được — lý do hiện ở tooltip, tab mờ, không bấm được. */
  off?: string
}

/** Tầng 2 — tab ngang có số (số = đúng số dòng bấm vào thấy). */
export function TabNgang({ tabs, label }: { tabs: TabMuc[]; label: string }) {
  return (
    <div className="sx-tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={t.on}
          aria-disabled={t.off ? true : undefined}
          title={t.off}
          className={t.off ? 'sx-tab off' : 'sx-tab'}
          onClick={t.off ? undefined : t.onClick}
        >
          {t.label}
          {t.n !== undefined && <span className="n">{t.n.toLocaleString('vi-VN')}</span>}
          {t.off && <span className="n">–</span>}
        </button>
      ))}
    </div>
  )
}

/** Tầng cuối — thanh trạng thái: tổng kết bên trái, ngữ cảnh kỹ thuật bên phải. */
export function ThanhTT({ left, right }: { left: ReactNode; right?: ReactNode }) {
  return (
    <div className="sx-sb">
      <span>{left}</span>
      {right && <span className="r">{right}</span>}
    </div>
  )
}

/** Rỗng: nói lý do và việc làm tiếp. */
export function Rong({
  tieuDe,
  lyDo,
  tiep,
}: {
  tieuDe: string
  lyDo: string
  tiep?: ReactNode
}) {
  return (
    <div className="sx-rong">
      <b>{tieuDe}</b>
      <p>{lyDo}</p>
      {tiep}
    </div>
  )
}
