import Link from 'next/link'

/**
 * Hai cách xem của Sổ công đoạn (01/12/2026): Tổng quan (lệnh × công đoạn) và
 * Theo ngày — tờ công đoạn như sổ Excel. Dải tab đầu trang cả hai màn, để lưới
 * Excel không bị "mất" sau khi trang đầu đổi thành Tổng quan.
 */
export function CachXem({ on, theoNgayHref }: { on: 'tong' | 'ngay'; theoNgayHref?: string }) {
  const tabs = [
    { key: 'tong', label: 'Tổng quan · lệnh × công đoạn', href: '/thongke/so-cong-doan' },
    {
      key: 'ngay',
      label: 'Theo ngày · tờ công đoạn như Excel',
      href: theoNgayHref ?? '/thongke/so-cong-doan/thang',
    },
  ] as const
  return (
    <nav className="sx-tabs" aria-label="Cách xem Sổ công đoạn">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className="sx-tab"
          aria-current={on === t.key ? 'page' : undefined}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  )
}
