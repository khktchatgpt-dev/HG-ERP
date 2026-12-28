import type { ReactNode } from 'react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { CHU_NGAY, duongMa } from '../production/chung'

/** Vùng cuộn của bảng trên máy tính; hàng tiêu đề dính vào chính khung này. */
export const Khung = ({ children }: { children: ReactNode }) => (
  <div className="min-h-0 flex-1 max-md:hidden [&>.k-gridwrap]:h-full [&>.k-gridwrap]:overflow-auto">
    {children}
  </div>
)

const LK = cn(CHU_NGAY, 'text-[var(--act-text)] hover:underline')

export const LkLenh = ({
  id,
  code,
  dam,
}: {
  id: string
  code: string
  dam?: boolean
}) => (
  <Link href={`/exec/production/${id}`} className={cn(LK, dam && 'font-semibold')}>
    {code}
  </Link>
)
export const LkMa = ({ id, ma }: { id: string; ma: string }) => (
  <Link href={duongMa(id, ma)} className={LK}>
    {ma}
  </Link>
)
