'use client'

import { laCaNhan, tenDiemGon } from '@/lib/lam-ngoai'

/**
 * Tên điểm gia công gọn + nhãn "cá nhân" / "công ty" (UX vòng 1, U-3 — bản vẽ
 * X4XzD4mFanXSSnZUo61DKR). Tên đầy đủ trong chữ di chuột; phiếu in vẫn tên đầy đủ.
 */
export function TenDiem({
  ten,
  du,
  dam,
}: {
  /** Nhãn đang có (tên gọn nếu NCC khai, không thì tên đầy đủ). */
  ten: string
  /** Tên đầy đủ trong danh mục NCC — nhãn cá nhân / công ty đọc từ đây. */
  du?: string
  dam?: boolean
}) {
  const gon = tenDiemGon(ten)
  const full = du ?? ten
  return (
    <span className="gc-ten" title={full}>
      {dam ? <b>{gon}</b> : gon}{' '}
      <span className="gc-loai">{laCaNhan(full) ? 'cá nhân' : 'công ty'}</span>
    </span>
  )
}

/** id điểm → tên đầy đủ, từ danh sách điểm của payload. */
export const tenDuTheoId = (diem: { id: string; name: string }[]) => {
  const m = new Map(diem.map((d) => [d.id, d.name]))
  return (id: string | null | undefined) => (id ? m.get(id) : undefined)
}
