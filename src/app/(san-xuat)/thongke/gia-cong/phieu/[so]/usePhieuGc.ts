'use client'

import { useState } from 'react'
import { api, apiErrorText } from '@/lib/api'
import { useRouterBao } from '@/lib/tai-trang'
import { soNhap } from '../../gia-cong.shared'
import type { PhieuChiTiet } from '@/modules/dept/production/gia-cong.service'

/** `tra` · `lyDo` = Trả nguyên + lý do (B3, chỉ phiếu nhận). */
type Dong = {
  qty: string
  defect: string
  signed: string
  tra: string
  lyDo: string
  note: string
  bo: boolean
}
const chuSo = (n: number | null) => (n === null ? '' : String(n))

/** State + xử lý trang phiếu gia công: sửa tại chỗ MỘT lượt lưu (Q9). */
export function usePhieuGc(ct: PhieuChiTiet) {
  const router = useRouterBao()
  const { dau } = ct
  const goc = {
    ngay: dau.entry_date,
    nguoi: dau.partner_name ?? '',
    soGiay: dau.paper_no ?? '',
    ghiChu: dau.note ?? '',
  }
  const dongGoc = (): Record<string, Dong> =>
    Object.fromEntries(
      ct.lines.map((l) => [
        l.id,
        {
          qty: chuSo(l.qty),
          defect: chuSo(l.defect_qty),
          signed: chuSo(l.signed_qty),
          tra: chuSo(l.returned_qty),
          lyDo: l.return_reason ?? '',
          note: l.note ?? '',
          bo: false,
        },
      ]),
    )
  const [dauPhieu, setDauPhieu] = useState(goc)
  const [dong, setDong] = useState<Record<string, Dong>>(dongGoc)
  const [lyDo, setLyDo] = useState('')
  const [tab, setTab] = useState<'dong' | 'lich_su'>('dong')
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)

  const go = (id: string, f: keyof Dong, v: string | boolean) =>
    setDong((x) => ({ ...x, [id]: { ...x[id], [f]: v } }))
  const goDau = (f: keyof typeof goc, v: string) => setDauPhieu((x) => ({ ...x, [f]: v }))

  const doi: string[] = []
  if (dauPhieu.ngay !== goc.ngay) doi.push('ngày')
  if (dauPhieu.nguoi.trim() !== goc.nguoi) doi.push('người của điểm')
  if (dauPhieu.soGiay.trim() !== goc.soGiay) doi.push('số giấy')
  if (dauPhieu.ghiChu.trim() !== goc.ghiChu) doi.push('ghi chú')
  const gocDong = dongGoc()
  let nSua = 0
  let nBo = 0
  for (const l of ct.lines) {
    const a = dong[l.id]
    const b = gocDong[l.id]
    if (a.bo) nBo += 1
    else if (
      soNhap(a.qty) !== l.qty ||
      soNhap(a.defect) !== l.defect_qty ||
      soNhap(a.tra) !== l.returned_qty ||
      a.lyDo !== b.lyDo ||
      a.signed !== b.signed ||
      a.note.trim() !== b.note
    )
      nSua += 1
  }
  if (nSua) doi.push(`${nSua} dòng`)
  if (nBo) doi.push(`bỏ ${nBo} dòng`)

  const conLai = ct.lines.filter((l) => !dong[l.id].bo)
  const chan: string[] = []
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dauPhieu.ngay)) chan.push('Nhập ngày')
  if (!conLai.length)
    chan.push('Phiếu phải còn ít nhất một dòng — muốn bỏ hết thì xoá phiếu')
  for (const l of conLai) {
    const a = dong[l.id]
    if ([a.qty, a.defect, a.tra, a.signed].some((s) => Number.isNaN(soNhap(s))))
      chan.push(`Dòng ${l.plan?.product_code ?? ''}: số gõ sai`)
    else if (soNhap(a.tra) > 0 && !a.lyDo)
      chan.push(`Dòng ${l.plan?.product_code ?? ''}: có Trả nguyên thì chọn lý do trả`)
  }

  const boSua = () => {
    setDauPhieu(goc)
    setDong(dongGoc())
    setLyDo('')
    setLoi(null)
  }

  const luu = async () => {
    if (!doi.length || chan.length || busy) return
    setBusy(true)
    setLoi(null)
    try {
      await api(`/api/dept/production/gia-cong/phieu/${dau.id}`, {
        method: 'PUT',
        body: {
          entry_date: dauPhieu.ngay,
          partner_name: dauPhieu.nguoi.trim() || null,
          paper_no: dauPhieu.soGiay.trim() || null,
          note: dauPhieu.ghiChu.trim() || null,
          reason: lyDo.trim() || null,
          lines: conLai.map((l) => {
            const a = dong[l.id]
            return {
              id: l.id,
              qty: soNhap(a.qty),
              defect_qty: soNhap(a.defect),
              returned_qty: soNhap(a.tra),
              return_reason: soNhap(a.tra) > 0 ? a.lyDo || null : null,
              signed_qty: a.signed.trim() ? soNhap(a.signed) : null,
              note: a.note.trim() || null,
            }
          }),
        },
      })
      router.refresh()
    } catch (e) {
      setLoi(apiErrorText(e))
    } finally {
      setBusy(false)
    }
  }

  /** Xoá HAI NHỊP tại chỗ (UX vòng 1 U2, như Trang phiếu ghi sổ): nhịp một chỉ đổi chữ
   *  nút thành "Bấm lần nữa…", nhịp hai mới gọi máy chủ; rời nút là thôi. */
  const [xoaCho, setXoaCho] = useState(false)
  const xoa = async () => {
    if (busy) return
    if (!xoaCho) {
      setXoaCho(true)
      return
    }
    setBusy(true)
    setLoi(null)
    try {
      await api(`/api/dept/production/gia-cong/phieu/${dau.id}`, { method: 'DELETE' })
      router.push('/thongke/gia-cong?tab=phieu')
    } catch (e) {
      setLoi(apiErrorText(e))
      setBusy(false)
    }
  }

  return {
    ct,
    dau,
    sua: ct.can_edit,
    dauPhieu,
    goDau,
    dong,
    go,
    doi,
    chan,
    lyDo,
    setLyDo,
    tab,
    setTab,
    busy,
    loi,
    luu,
    boSua,
    xoa,
    xoaCho,
    boXoaCho: () => setXoaCho(false),
  } as const
}

export type PhieuGcCtx = ReturnType<typeof usePhieuGc>
