'use client'

import type { ReactNode } from 'react'
import type { PoField } from '@/lib/po-fields'

/**
 * KHUNG CỦA BẢNG DÒNG HÀNG LÚC SOẠN / SỬA (27/12/2026) — viết tay, không qua kit: một
 * thanh trắng mang tên bảng + công cụ, dưới là lưới. Lớp gốc `.bdh` là phạm vi của
 * `bang-dong.css`; chế độ xem không có lớp này nên giữ nguyên hình cũ.
 */
export function KhungDong({
  soDong,
  thieu,
  congCu,
  children,
}: {
  soDong: number
  thieu: number
  congCu: ReactNode
  children: ReactNode
}) {
  return (
    <section id="dong-hang" className="bdh" aria-label="Dòng đơn hàng">
      <div className="bdh-dau">
        <h2>Dòng đơn hàng</h2>
        {soDong > 0 && <span className="bdh-dem">{soDong} dòng</span>}
        {thieu > 0 && <span className="bdh-dem thieu">{thieu} dòng thiếu số</span>}
        <div className="bdh-cc">{congCu}</div>
      </div>
      {children}
    </section>
  )
}

/* ── BỀ RỘNG CỘT ────────────────────────────────────────────────────────────
   Lưới soạn chia cột CỐ ĐỊNH như bảng tính: gõ dài hay hiện dòng nhắc dưới ô không làm
   cột bên cạnh nhảy. Cột tên vật tư nhận phần còn lại. */

export const COT = {
  chon: 32,
  stt: 32,
  thuocSp: 100,
  ten: 190,
  dvt: 68,
  sl: 84,
  gia: 92,
  tien: 108,
  ghiChu: 116,
  lenh: 96,
  daNhan: 76,
} as const

/** Bề rộng cột thông số: đủ cho tiêu đề một dòng, chữ rộng hơn số. */
export function rongO(f: PoField): number {
  const tieuDe = Math.ceil(f.label.length * 6.5) + 20
  return Math.max(tieuDe, f.compact ? 64 : f.kind === 'text' ? 104 : 84)
}

/** Tổng bề rộng tối thiểu — hẹp hơn chừng này thì lưới cuộn ngang. */
export function rongLuoi(
  fields: readonly PoField[],
  co: {
    gia2: boolean
    giaVnd: boolean
    lenh: boolean
    daNhan: boolean
    thuocSp: boolean
  },
): number {
  const c = COT
  return (
    c.chon +
    c.stt +
    (co.thuocSp ? c.thuocSp : 0) +
    c.ten +
    c.dvt +
    c.sl +
    c.gia +
    c.tien +
    c.ghiChu +
    fields.reduce((t, f) => t + rongO(f), 0) +
    (co.gia2 ? c.gia : 0) +
    (co.giaVnd ? c.gia : 0) +
    (co.lenh ? c.lenh : 0) +
    (co.daNhan ? c.daNhan : 0)
  )
}
