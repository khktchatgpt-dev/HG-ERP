'use client'

import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import type { DauDonInfo } from '@/lib/dau-don-mua'

/**
 * Số liệu kèm đầu đơn (đơn chưa về, câu đã dùng, ngày xuất) — đọc lại khi đổi NCC, mẫu
 * hay lệnh. Đọc hỏng thì thôi: đây là phần nhắc, không được cản việc soạn đơn.
 */
export function useDauDonInfo(q: {
  ncc: string
  mau: string | null
  lsx: string
  tru: string | null
}): DauDonInfo | null {
  const { ncc, mau, lsx, tru } = q
  const khoa = new URLSearchParams(
    Object.entries({ ncc, mau: mau ?? '', lsx, tru: tru ?? '' }).filter(([, v]) => v),
  ).toString()
  const [kq, setKq] = useState<{ khoa: string; ncc: string; lsx: string; r: DauDonInfo } | null>(null) // prettier-ignore
  useEffect(() => {
    let con = true
    api<Partial<DauDonInfo>>(`/api/dept/supply/dau-don?${khoa}`)
      .then((r) => {
        if (con && r?.cau) setKq({ khoa, ncc, lsx, r: r as DauDonInfo })
      })
      .catch(() => undefined)
    return () => {
      con = false
    }
  }, [khoa, ncc, lsx])
  if (!kq) return null
  // Đang đọc lại: phần của NCC / lệnh CŨ không được bày cho NCC / lệnh mới.
  return { ...kq.r, ncc: kq.ncc === ncc ? kq.r.ncc : null, lenh: kq.lsx === lsx ? kq.r.lenh : null } // prettier-ignore
}
