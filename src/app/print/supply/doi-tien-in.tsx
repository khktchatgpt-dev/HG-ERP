/** Nút đổi tiền trên tờ in — chỉ hiện trên màn, không ra giấy. */
export function DoiTien({
  href,
  dang,
  goc,
}: {
  href: string
  dang: 'vnd' | 'goc'
  goc: string
}) {
  const noi = href.includes('?') ? '&' : '?'
  return (
    <div className="mb-3 flex items-center gap-2 text-sm text-zinc-600 print:hidden">
      Tính tiền trên tờ in
      <span className="inline-flex overflow-hidden rounded-md border border-zinc-300">
        {(
          [
            ['vnd', 'VND theo tỷ giá'],
            ['goc', goc],
          ] as const
        ).map(([k, label]) => (
          <a
            key={k}
            href={`${href}${noi}tien=${k}`}
            aria-current={dang === k ? 'true' : undefined}
            className={`px-3 py-1.5 ${
              dang === k ? 'bg-sky-600 font-medium text-white' : 'hover:bg-zinc-50'
            }`}
          >
            {label}
          </a>
        ))}
      </span>
    </div>
  )
}
