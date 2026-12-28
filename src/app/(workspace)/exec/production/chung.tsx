import type { ReactNode } from 'react'
import Image from 'next/image'
import { Ico } from '@/components/kit'
import { cn } from '@/lib/utils'
import { NGAY_TOI_HAN, type GdsxVuong } from '@/lib/gd-san-xuat'

/** Mảnh dùng chung của các màn sản xuất Ban Giám đốc. */

/** Đường tới trang Chi tiết một mã; mã SP có thể chứa dấu gạch chéo, khoảng trắng. */
export const duongMa = (lsxId: string, ma: string) =>
  `/exec/production/${lsxId}/${encodeURIComponent(ma)}`

/** Đường tới trang Sản lượng theo ngày; bỏ trống ngày thì mở ngày gần nhất có sổ. */
export function duongTheoNgay(x: {
  tu?: string
  den?: string
  lenh?: string
  ma?: string
}) {
  const q = new URLSearchParams(Object.entries(x).filter(([, v]) => v))
  return `/exec/san-luong/theo-ngay?${q}`
}

export const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 })

/** `dd/mm`; khác năm nay thì kèm hai số cuối của năm. */
export function ngayGon(iso: string, today: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return y === today.slice(0, 4) ? `${d}/${m}` : `${d}/${m}/${y.slice(2)}`
}

/** Ký hiệu nhạt thay cho số không có, kèm câu giải thích khi rê chuột. */
export const Mo = ({ children, title }: { children: ReactNode; title: string }) => (
  <span className="text-[var(--ink-empty)]" title={title}>
    {children}
  </span>
)

/** Phông thường, số thẳng cột. Phông số (mono) thiếu chữ "ễ" nên đừng dùng cho câu "trễ". */
export const CHU_NGAY = 'font-[family-name:var(--font-sans)] tabular-nums'

/** "trễ 29 ngày" · "hôm nay" · "còn 8 ngày" tới hạn xuất. */
export function ConLai({ con }: { con: number | null }) {
  if (con == null) return <Mo title="Lệnh chưa có hạn xuất">–</Mo>
  return (
    <span className={cn(CHU_NGAY, 'inline-flex items-center gap-1.5 whitespace-nowrap')}>
      <i
        aria-hidden
        className={cn(
          'size-2 shrink-0',
          con < 0
            ? 'bg-[var(--stop)]'
            : con <= NGAY_TOI_HAN
              ? 'bg-[var(--warn)]'
              : 'bg-[var(--done)]',
        )}
      />
      <span className={cn(con < 0 && 'text-[var(--stop)]')}>
        {con < 0 ? `trễ ${-con} ngày` : con === 0 ? 'hôm nay' : `còn ${con} ngày`}
      </span>
    </span>
  )
}

/** Đang vướng, dạng "Phòng: việc" trên một hàng. */
export function Vuong({ ds }: { ds: readonly GdsxVuong[] }) {
  return (
    <span className={cn(CHU_NGAY, 'text-k-body flex flex-wrap gap-x-5 gap-y-0.5')}>
      {ds.map((v) => (
        <span key={v.text}>
          <span className="text-[var(--ink-3)]">{v.phong}:</span> {v.text.toLowerCase()}
        </span>
      ))}
    </span>
  )
}

/** Câu phải soát lại trong sổ. */
export const Soat = ({ children }: { children: ReactNode }) => (
  <span className={cn(CHU_NGAY, 'text-[var(--warn)]')}>{children}</span>
)

/** Phần trăm kèm vạch ngắn trong cùng một dòng, như ô dữ liệu của bảng tính. */
export function PhanTram({ pt }: { pt: number }) {
  const du = pt >= 100
  return (
    <span className={cn(CHU_NGAY, 'inline-flex items-center justify-end gap-1.5')}>
      <span aria-hidden className="h-2 w-7 shrink-0 bg-[var(--track)]">
        <span
          className="block h-full"
          style={{
            width: `${Math.min(Math.max(pt, 0), 100)}%`,
            background: du ? 'var(--done)' : 'var(--viz-1)',
          }}
        />
      </span>
      <span className={cn('min-w-[38px] text-right', du && 'text-[var(--done)]')}>
        {pt}%
      </span>
    </span>
  )
}

/** Ảnh sản phẩm nhỏ; tên mã luôn đứng cạnh nên ảnh ẩn với trình đọc màn hình. */
export function AnhNho({ src, co = 40 }: { src: string | undefined; co?: number }) {
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center overflow-hidden border border-[var(--hair)] bg-white text-[var(--line-faint)]"
      style={{ width: co, height: co }}
    >
      {src ? (
        <Image
          src={src}
          alt=""
          width={co}
          height={co}
          className="size-full object-contain"
        />
      ) : (
        <Ico name="vattu" size={Math.round(co * 0.45)} />
      )}
    </span>
  )
}

/** Nút mở / thu các dòng con (mặc định là cụm của một mã). */
export function NutMo({
  mo,
  ten,
  con = 'từng cụm',
  onBat,
}: {
  mo: boolean
  ten: string
  con?: string
  onBat: () => void
}) {
  return (
    <button
      type="button"
      aria-expanded={mo}
      aria-label={`${mo ? 'Thu gọn' : 'Xem'} ${con} của ${ten}`}
      onClick={onBat}
      className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-[var(--radius)] text-[var(--ink-2)] hover:bg-[var(--act-wash)]"
    >
      <Ico name="sau" size={14} className={cn(mo && 'rotate-90')} />
    </button>
  )
}

/**
 * Mực đậm cho khu màn sản xuất của Giám đốc (chủ dự án 28/12/2026: "màu chữ xám khó nhìn
 * quá"). Đè ba bậc chữ phụ của kit trong phạm vi màn; chữ nhạt nhất vẫn trên 7:1 nền trắng.
 */
export const MucDam = ({ children }: { children: ReactNode }) => (
  <div className="contents [--ink-2:#2b3240] [--ink-3:#3f4756] [--ink-empty:#4a5261] [--ink-label:#12161f]">
    {children}
  </div>
)
