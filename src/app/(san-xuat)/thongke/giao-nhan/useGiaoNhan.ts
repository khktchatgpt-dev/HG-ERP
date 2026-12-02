'use client'

import { useMemo, useState } from 'react'
import { useRouterBao } from '@/lib/tai-trang'
import { DS_TABS, trongTab, type Chieu, type DsTab } from '@/lib/pgt-list'
import type { Payload, Row } from './giao-nhan.shared'

/**
 * State màn DANH SÁCH phiếu giao tổ (B3, 02/12/2026). Kỳ + lệnh đổi là tải lại
 * máy chủ (URL); tổ / chiều / tab / tìm lọc tại chỗ bằng `trongTab` — cùng hàm
 * cho số trên tab và hàng bày ra. Nhận / huỷ / đảo làm ở trang phiếu.
 */
export function useGiaoNhan(p: Payload, gui: string | null = null) {
  const router = useRouterBao()
  const [teamId, setTeamId] = useState<string>(p.me?.team_id ?? '')
  const [chieu, setChieu] = useState<Chieu>('ca')
  const [tab, setTab] = useState<DsTab>(
    p.me
      ? 'cho_nhan'
      : p.rows.some((r) => r.status === 'da_giao')
        ? 'cho_nhan'
        : 'tat_ca',
  )
  const [tim, setTim] = useState('')
  const [thongBao, setThongBao] = useState<string | null>(
    gui ? `Đã gửi phiếu ${gui} — chờ tổ nhận xác nhận` : null,
  )

  const team = p.teams.find((t) => t.id === teamId) ?? null
  const teamName = (id: string | null) => p.teams.find((t) => t.id === id)?.name ?? '—'
  const stageLabel = (c: string | null) =>
    c ? (p.stages.find((s) => s.code === c)?.label ?? c) : '—'

  const khop = useMemo(() => {
    const q = tim.trim().toLowerCase()
    if (!q) return p.rows
    return p.rows.filter((r) =>
      `${r.doc_no} ${r.lsx_code} ${r.customer_name} ${r.noi_dung} ${r.created_by_name ?? ''}`
        .toLowerCase()
        .includes(q),
    )
  }, [p.rows, tim])

  const tabs = useMemo(
    (): readonly DsTab[] => (teamId ? DS_TABS : DS_TABS.filter((t) => t !== 'da_giao')),
    [teamId],
  )
  const counts = useMemo(() => {
    const out = {} as Record<DsTab, number>
    for (const t of DS_TABS)
      out[t] = khop.filter((r) => trongTab(r, t, teamId || null, chieu)).length
    return out
  }, [khop, teamId, chieu])
  const tabDung = tabs.includes(tab) ? tab : 'tat_ca'
  const rows = useMemo(
    () => khop.filter((r) => trongTab(r, tabDung, teamId || null, chieu)),
    [khop, tabDung, teamId, chieu],
  )

  /** Đổi kỳ / lệnh → URL mới, máy chủ tải lại (lớp chờ chặn bấm đôi). */
  const doiLoc = (patch: { tu?: string; den?: string; lsx?: string | null }) => {
    const k = { tu: p.ky.tu, den: p.ky.den, lsx: p.ky.lsx, ...patch }
    const qs = new URLSearchParams({ tu: k.tu, den: k.den })
    if (k.lsx) qs.set('lsx', k.lsx)
    router.replace(`/thongke/giao-nhan?${qs}`)
  }
  const moPhieu = (r: Row) =>
    router.push(`/thongke/giao-nhan/${encodeURIComponent(r.doc_no)}`)

  /** Cũ hơn kỳ mà vẫn hiện vì còn chờ nhận — nói ra, đừng để người xem tưởng lọc hỏng. */
  const ngoaiKy = rows.filter((r) => r.entry_date < p.ky.tu).length

  return {
    p,
    teamId,
    setTeamId,
    team,
    teamName,
    stageLabel,
    chieu,
    setChieu,
    tab: tabDung,
    setTab,
    tabs,
    counts,
    rows,
    tim,
    setTim,
    doiLoc,
    moPhieu,
    ngoaiKy,
    thongBao,
    setThongBao,
  } as const
}

export type GiaoNhanCtx = ReturnType<typeof useGiaoNhan>
