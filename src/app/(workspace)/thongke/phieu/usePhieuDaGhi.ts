'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouterBao } from '@/lib/tai-trang'
import {
  dangLoc,
  demTab,
  gomNgay,
  kyNhanh,
  LOC_RONG,
  locPhieu,
  luaChon,
  PDG_TABS,
  theoTab,
  tongPhieu,
  type PdgChon,
  type PdgLoc,
  type PdgTab,
} from '@/lib/phieu-da-ghi'
import type { CountLevel } from '@/lib/stage-config'
import type { PhieuDaGhiPayload } from '@/modules/dept/production/phieu-da-ghi.service'

/**
 * State + xử lý của màn Phiếu đã ghi. KỲ (từ – đến) đi qua URL và máy chủ; lệnh / công
 * đoạn / tổ / người ghi / ô tìm / tab lọc tại chỗ (gõ là ra) và được chép lên URL bằng
 * `history.replaceState` để gửi link là gửi đúng khung nhìn.
 */
export type PdgInit = { tab: PdgTab; loc: PdgLoc }

export function usePhieuDaGhi(p: PhieuDaGhiPayload, init: PdgInit) {
  const router = useRouterBao()
  const [tab, setTab] = useState<PdgTab>(init.tab)
  const [loc, setLoc] = useState<PdgLoc>(init.loc)
  // Ô ngày gõ dở: chỉ đi khi bấm "Xem" / Enter — gõ từng phím không tải lại màn.
  const [nhapTu, setNhapTu] = useState<string | null>(null)
  const [nhapDen, setNhapDen] = useState<string | null>(null)

  const { labelOf, levelOf, thuTu } = useMemo(() => {
    const label = new Map(p.stages.map((s) => [s.code, s.label]))
    const level = new Map(p.stages.map((s) => [s.code, s.level]))
    return {
      labelOf: (s: string) => label.get(s) ?? s,
      levelOf: (s: string): CountLevel => level.get(s) ?? 'part',
      thuTu: p.stages.map((s) => s.code),
    }
  }, [p.stages])

  const chon = useMemo(() => luaChon(p.rows, labelOf, thuTu), [p.rows, labelOf, thuTu])

  // Bộ lọc HIỆU LỰC: đổi kỳ xong mà lệnh / tổ đang chọn không còn phiếu nào trong kỳ
  // mới thì coi như chưa chọn — không để bảng trống vì một ô lọc vô hình.
  const hl = useMemo<PdgLoc>(() => {
    const co = (ds: PdgChon[], id: string | null) =>
      id && ds.some((x) => x.id === id) ? id : null
    return {
      lsx: co(chon.lsx, loc.lsx),
      stage: co(chon.stage, loc.stage),
      team: co(chon.team, loc.team),
      actor: co(chon.actor, loc.actor),
      tim: loc.tim,
    }
  }, [chon, loc])

  const daLoc = useMemo(() => locPhieu(p.rows, hl), [p.rows, hl])
  // Số trên tab đếm SAU các ô lọc — bấm tab là bảng ra đúng chừng ấy hàng.
  const counts = useMemo(() => demTab(daLoc), [daLoc])
  const bay = useMemo(() => theoTab(daLoc, tab), [daLoc, tab])
  const nhom = useMemo(() => gomNgay(bay), [bay])
  const tong = useMemo(() => tongPhieu(bay, levelOf, labelOf), [bay, levelOf, labelOf])
  const tongKy = useMemo(
    () => ({ n: p.rows.length, lines: p.rows.reduce((a, r) => a + r.n_lines, 0) }),
    [p.rows],
  )

  const nhanh = kyNhanh(p.tu, p.den, p.today)

  /** Tham số chung của URL màn và URL Excel (cùng tên tham số ở route). */
  const thamSo = (o: { tu?: string; den?: string } = {}) => {
    const tu = o.tu ?? p.tu
    const den = o.den ?? p.den
    const q = new URLSearchParams()
    // Kỳ mặc định ("tháng này") không ghi lên URL — link trần luôn là tháng hiện tại.
    if (!kyNhanh(tu, den, p.today).thang_nay) {
      q.set('tu', tu)
      q.set('den', den)
    }
    if (tab !== 'all') q.set('tab', tab)
    if (hl.lsx) q.set('lsx', hl.lsx)
    if (hl.stage) q.set('cd', hl.stage)
    if (hl.team) q.set('to', hl.team)
    if (hl.actor) q.set('nguoi', hl.actor)
    if (hl.tim.trim()) q.set('q', hl.tim.trim())
    return q.toString()
  }
  const url = thamSo()
  const excelHref = `/api/dept/production/phieu-da-ghi?${new URLSearchParams({
    tu: p.tu,
    den: p.den,
    ...Object.fromEntries(new URLSearchParams(url)),
  }).toString()}`

  // Chép khung nhìn lên URL. State PHẢI là null: Next coi state mang cờ nội bộ là lệnh
  // của chính nó và không đồng bộ lại tham số.
  useEffect(() => {
    const dich = url ? `/thongke/phieu?${url}` : '/thongke/phieu'
    if (window.location.pathname !== '/thongke/phieu') return
    if (window.location.search !== (url ? `?${url}` : ''))
      window.history.replaceState(null, '', dich)
  }, [url])

  const diKy = (tu: string, den: string) => {
    setNhapTu(null)
    setNhapDen(null)
    const s = thamSo({ tu, den })
    router.push(s ? `/thongke/phieu?${s}` : '/thongke/phieu')
  }

  const tu = nhapTu ?? p.tu
  const den = nhapDen ?? p.den
  const kyDoi = tu !== p.tu || den !== p.den
  const kyHopLe = /^\d{4}-\d{2}-\d{2}$/.test(tu) && /^\d{4}-\d{2}-\d{2}$/.test(den)

  return {
    p,
    tab,
    setTab,
    tabs: PDG_TABS,
    counts,
    loc: hl,
    datLoc: (o: Partial<PdgLoc>) => setLoc((l) => ({ ...l, ...o })),
    boLoc: () => {
      setLoc(LOC_RONG)
      setTab('all')
    },
    coLoc: dangLoc(hl) || tab !== 'all',
    chon,
    bay,
    nhom,
    tong,
    tongKy,
    labelOf,
    nhanh,
    tu,
    den,
    setTu: setNhapTu,
    setDen: setNhapDen,
    kyDoi,
    kyHopLe,
    xemKy: () => {
      if (kyDoi && kyHopLe) diKy(tu, den)
    },
    homNay: () => diKy(p.today, p.today),
    thangNay: () => diKy(`${p.today.slice(0, 7)}-01`, p.today),
    excelHref,
    mo: (href: string) => router.push(href),
  } as const
}

export type PhieuDaGhiCtx = ReturnType<typeof usePhieuDaGhi>
