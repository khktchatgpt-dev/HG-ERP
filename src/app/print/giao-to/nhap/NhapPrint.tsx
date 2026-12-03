'use client'

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { api, apiErrorText } from '@/lib/api'
import { docBanXemTruoc, PGT_NHAP } from '@/lib/po-print-nhap'
import { GiaoToSheet, type GiaoToPrint } from '../GiaoToSheet'

/** Tab in của phiếu đang lập: đọc bản lập → server dựng như phiếu đã gửi → vẽ. */
export function NhapPrint() {
  const k = useSearchParams().get('k') ?? ''
  const [d, setD] = useState<GiaoToPrint | null>(null)
  const [loi, setLoi] = useState<string | null>(null)

  useEffect(() => {
    const input = docBanXemTruoc(k, PGT_NHAP)
    if (!input) {
      const t = setTimeout(() => setLoi('Không đọc được phiếu đang lập — bấm "Xem trước phiếu in" lại từ màn lập phiếu.'), 0) // prettier-ignore
      return () => clearTimeout(t)
    }
    let gone = false
    api<GiaoToPrint>('/api/dept/production/giao-nhan/xem-truoc', {
      method: 'POST',
      body: input,
    })
      .then((r) => !gone && setD(r))
      .catch((e) => !gone && setLoi(apiErrorText(e)))
    return () => {
      gone = true
    }
  }, [k])

  if (loi) return <p className="p-6 text-[13px] text-black">{loi}</p>
  if (!d) return <p className="p-6 text-[13px] text-black">Đang dựng phiếu…</p>
  return (
    <>
      <p className="mx-auto max-w-3xl bg-amber-50 px-6 py-1.5 text-[12px] text-amber-900 print:hidden">
        Bản xem trước phiếu ĐANG LẬP — chưa gửi, chưa có số phiếu. Gửi phiếu rồi in từ
        trang phiếu để có bản chính thức.
      </p>
      <GiaoToSheet p={d.p} company={d.company} tpl={d.tpl} />
    </>
  )
}
