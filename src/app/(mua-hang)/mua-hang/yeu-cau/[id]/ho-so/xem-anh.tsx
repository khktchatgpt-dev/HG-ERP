'use client'

import { useEffect, useRef } from 'react'

/** Một ảnh trong danh sách xem: đường dẫn + chú thích (mã SP, tên). */
export type AnhXem = { src: string; ma: string; ten: string; stt: number }

/**
 * XEM ẢNH LỚN trên màn Hồ sơ lệnh — bấm ảnh nhỏ ở bảng là mở, ← → chuyển sang sản
 * phẩm kế bên (chỉ những dòng CÓ ảnh), Esc hoặc bấm nền để đóng. Không thư viện:
 * một lớp phủ cố định, ảnh co vừa khung nhìn, chú thích mã SP + thứ tự.
 */
export function XemAnh({
  ds,
  vt,
  onDoi,
  onDong,
}: {
  ds: AnhXem[]
  /** Vị trí đang xem trong `ds`; null = đóng. */
  vt: number | null
  onDoi: (i: number) => void
  onDong: () => void
}) {
  const nutDong = useRef<HTMLButtonElement>(null)
  const mo = vt != null && ds[vt] != null

  // Mở: đưa tiêu điểm vào nút đóng, đóng: trả về chỗ cũ.
  useEffect(() => {
    if (!mo) return
    const truoc = document.activeElement
    nutDong.current?.focus()
    return () => {
      if (truoc instanceof HTMLElement) truoc.focus()
    }
  }, [mo])

  useEffect(() => {
    if (!mo) return
    const tren = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDong()
      else if (e.key === 'ArrowLeft' && vt! > 0) onDoi(vt! - 1)
      else if (e.key === 'ArrowRight' && vt! < ds.length - 1) onDoi(vt! + 1)
    }
    window.addEventListener('keydown', tren)
    return () => window.removeEventListener('keydown', tren)
  }, [mo, vt, ds.length, onDoi, onDong])

  if (!mo) return null
  const a = ds[vt!]
  const nut =
    'flex h-10 w-10 items-center justify-center rounded-full border border-white/30 bg-black/50 text-xl text-white hover:bg-black/70 disabled:opacity-30'
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Ảnh sản phẩm ${a.ma}`}
      className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-black/80 p-4"
      onClick={onDong}
    >
      <button
        ref={nutDong}
        type="button"
        aria-label="Đóng (Esc)"
        className={`${nut} absolute top-4 right-4`}
        onClick={onDong}
      >
        ✕
      </button>
      <div
        className="flex max-h-full w-full max-w-[1100px] items-center justify-center gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Ảnh trước (←)"
          className={nut}
          disabled={vt! <= 0}
          onClick={() => onDoi(vt! - 1)}
        >
          ‹
        </button>
        <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- ảnh ngoài, không biết trước kích thước */}
          <img
            src={a.src}
            alt={a.ma}
            className="h-[75vh] w-full max-w-[880px] rounded-[3px] bg-white object-contain"
          />
          <div className="text-center text-sm text-white">
            <b className="font-mono">{a.ma}</b>
            {a.ten && <span> · {a.ten}</span>}
            <span className="text-white/70">
              {' '}
              · dòng {a.stt} · ảnh {vt! + 1}/{ds.length}
            </span>
          </div>
        </div>
        <button
          type="button"
          aria-label="Ảnh sau (→)"
          className={nut}
          disabled={vt! >= ds.length - 1}
          onClick={() => onDoi(vt! + 1)}
        >
          ›
        </button>
      </div>
    </div>
  )
}
