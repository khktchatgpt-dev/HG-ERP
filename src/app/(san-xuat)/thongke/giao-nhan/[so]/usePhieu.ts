'use client'

import { useState, useTransition } from 'react'
import { api, apiErrorText } from '@/lib/api'
import { useRouterBao } from '@/lib/tai-trang'
import { num } from '../giao-nhan.shared'
import type { PgtDetail } from '@/modules/dept/production/transfer-docs.service'

/**
 * State + xử lý trang CHI TIẾT PHIẾU GIAO (B2, bản vẽ C3CFrTWY… mục C, duyệt
 * 02/12/2026). Tổ nhận gõ SL nhận ngay trên dòng; chênh bắt lý do; Thống kê
 * NHẬN HỘ thì bắt tên người nhận thật (Q2). Huỷ / đảo hỏi lý do tại chỗ.
 */
export type NhanO = { received: string; reason: string }
export type Chan = { msg: string; o: string }
export const oNhan = (id: string) => `pn-${id}`

export function usePhieu(p: PgtDetail) {
  const router = useRouterBao()
  const [nhap, setNhap] = useState<Record<string, NhanO>>({})
  const [nguoiNhan, setNguoiNhan] = useState(p.receiver_name ?? p.to_head ?? '')
  const [hoi, setHoi] = useState<{ kind: 'huy' | 'dao'; reason: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [taiLai, startTaiLai] = useTransition()
  const [loi, setLoi] = useState<string | null>(null)
  const [thongBao, setThongBao] = useState<string | null>(null)
  const ban = busy || taiLai

  const oCua = (id: string, qty: number): NhanO =>
    nhap[id] ?? { received: String(qty), reason: '' }
  const sua = (id: string, qty: number, patch: Partial<NhanO>) => {
    setNhap((n) => ({ ...n, [id]: { ...oCua(id, qty), ...patch } }))
    setLoi(null)
  }
  const nhanSo = (l: PgtDetail['lines'][number]) =>
    p.status === 'da_giao' ? num(oCua(l.id, l.qty).received) : (l.received_qty ?? 0)
  const chenh = (l: PgtDetail['lines'][number]) =>
    Math.round((nhanSo(l) - l.qty) * 100) / 100

  const thieuLyDo = p.lines.find(
    (l) => chenh(l) !== 0 && !oCua(l.id, l.qty).reason.trim(),
  )
  const amSo = p.lines.find((l) => nhanSo(l) < 0)
  const chan: Chan | null = !p.can.nhan
    ? null
    : amSo
      ? { msg: `${amSo.name}: SL nhận không âm`, o: oNhan(amSo.id) }
      : thieuLyDo
        ? {
            msg: `${thieuLyDo.name}: nhận ${nhanSo(thieuLyDo)} khác giao ${thieuLyDo.qty} — ghi lý do chênh`,
            o: `${oNhan(thieuLyDo.id)}-ld`,
          }
        : p.se_nhan_ho && !nguoiNhan.trim()
          ? { msg: 'Nhận hộ tổ nhận — ghi tên người nhận hàng', o: 'pn-nguoi' }
          : null
  const diToi = (o: string) => {
    const el = document.getElementById(o)
    el?.focus()
    el?.scrollIntoView({ block: 'nearest' })
  }

  const goi = async (
    label: string,
    body: Record<string, unknown>,
    sau?: (r: { doc_no: string }) => void,
  ) => {
    if (ban) return
    setBusy(true)
    setLoi(null)
    try {
      const r = await api<{ doc_no: string }>(`/api/dept/production/giao-nhan/${p.id}`, {
        method: 'POST',
        body,
      })
      setHoi(null)
      if (sau) sau(r)
      else {
        setThongBao(`${label} ${r.doc_no}`)
        startTaiLai(() => router.refresh())
      }
    } catch (e) {
      setLoi(apiErrorText(e, 'Không thực hiện được'))
    } finally {
      setBusy(false)
    }
  }

  const xacNhan = () => {
    if (chan) return diToi(chan.o)
    void goi('Đã xác nhận nhận', {
      action: 'nhan',
      receiver_name: nguoiNhan.trim() || null,
      lines: p.lines.map((l) => {
        const o = oCua(l.id, l.qty)
        return {
          transfer_id: l.id,
          received_qty: num(o.received),
          diff_reason: o.reason.trim() || null,
        }
      }),
    })
  }
  const huy = () =>
    hoi && void goi('Đã huỷ', { action: 'huy', reason: hoi.reason.trim() })
  const dao = () =>
    hoi &&
    void goi('Đã lập phiếu đảo', { action: 'dao', reason: hoi.reason.trim() }, (r) =>
      router.push(`/thongke/giao-nhan/${encodeURIComponent(r.doc_no)}`),
    )

  const tongGiao = p.lines.reduce((a, l) => a + l.qty, 0)
  const tongNhan = p.lines.reduce((a, l) => a + nhanSo(l), 0)
  /** Một đơn vị thì cộng được; trộn chi tiết + cụm thì chân bảng không cộng (luật B6). */
  const motDv = new Set(p.lines.map((l) => l.unit)).size === 1

  return {
    p,
    oCua,
    sua,
    nhanSo,
    chenh,
    nguoiNhan,
    setNguoiNhan,
    hoi,
    setHoi,
    chan,
    diToi,
    xacNhan,
    huy,
    dao,
    busy: ban,
    taiLai,
    loi,
    thongBao,
    setThongBao,
    tongGiao,
    tongNhan,
    motDv,
  } as const
}

export type PhieuCtx = ReturnType<typeof usePhieu>
