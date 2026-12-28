import Link from 'next/link'

const THE = [
  { id: 'nay', href: '/mua-hang/ton', label: 'Tồn hiện nay' },
  { id: 'ky', href: '/mua-hang/ton/nhap-xuat', label: 'Nhập xuất theo kỳ' },
] as const

/**
 * Hai thẻ của mục TỒN KHO (29/12/2026, chủ dự án: "sao không tích hợp vào phần tồn kho
 * của cung ứng luôn"). Một mục menu, hai trang: số HIỆN NAY để quyết mua, số THEO KỲ để
 * biết đã nhập / dùng bao nhiêu — cột và mốc thời gian khác nhau nên không chung bảng.
 */
export function TheTon({ dang }: { dang: (typeof THE)[number]['id'] }) {
  return (
    <nav
      aria-label="Cách xem tồn kho"
      className="flex shrink-0 gap-5 border-b border-[var(--line)] bg-[var(--surface-card)] px-4"
    >
      {THE.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          aria-current={t.id === dang ? 'page' : undefined}
          className={`-mb-px border-b-2 py-2 text-[13px] font-semibold whitespace-nowrap ${t.id === dang ? 'border-[var(--act)] text-[var(--act-text)]' : 'border-transparent text-[var(--ink-2)] hover:text-[var(--ink)]'}`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  )
}
