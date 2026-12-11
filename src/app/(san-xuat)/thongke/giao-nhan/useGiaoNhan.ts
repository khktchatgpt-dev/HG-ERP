'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import { api, apiErrorText } from '@/lib/api'
import { useRouterBao } from '@/lib/tai-trang'
import { DS_TABS, trongTab, type Chieu } from '@/lib/pgt-list'
import { mucCuaTab } from '@/lib/pgt-muc'
import { dsTheoLenh, trongChipTL, CHIP_TL, type ChipTL } from '@/lib/pgt-theo-lenh'
import type { ChoGiao, Payload, Row, Tab } from './giao-nhan.shared'

/**
 * State màn DANH SÁCH phiếu giao tổ (B3, 02/12/2026). Kỳ + lệnh đổi là tải lại
 * máy chủ (URL); tổ / chiều / tab / tìm lọc tại chỗ bằng `trongTab` — cùng hàm
 * cho số trên tab và hàng bày ra. Nhận / huỷ / đảo làm ở trang phiếu.
 */
export function useGiaoNhan(
  p: Payload,
  gui: string | null = null,
  tabDau: Tab | null = null,
) {
  const router = useRouterBao()
  const [teamId, setTeamId] = useState<string>(p.me?.team_id ?? '')
  const [chieu, setChieu] = useState<Chieu>('ca')
  // Q1 (bản vẽ KjjNMh9p…, 03/12/2026): Thống kê + quản lý mở vào Chờ giao (việc
  // phải làm), tổ trưởng — bên nhận — mở vào Chờ nhận.
  const [tab, setTabState] = useState<Tab>(
    tabDau ??
      (p.vai === 'to_truong'
        ? 'cho_nhan'
        : p.vai === 'quan_ly'
          ? 'theo_lenh'
          : 'cho_giao'),
  )
  // URL chưa mang `muc` (vào từ link cũ / tab theo vai): ghi một lần để mục menu
  // sáng đúng tab đang mở — không thì "Phiếu giao" sáng khi tổ trưởng mở Chờ nhận.
  useEffect(() => {
    const u = new URL(window.location.href)
    if (u.searchParams.get('muc')) return
    u.searchParams.set('muc', mucCuaTab(tab))
    window.history.replaceState(null, '', u)
    // chỉ lúc mở trang
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // Điều chỉnh state theo prop: bấm mục menu khác khi đang ở trang.
  const [tabDauCu, setTabDauCu] = useState(tabDau)
  if (tabDau !== tabDauCu) {
    setTabDauCu(tabDau)
    if (tabDau) setTabState(tabDau)
  }
  /**
   * Đổi tab = ghi `?muc=` lên URL để mục menu Luân chuyển BTP sáng theo (GĐ1·2).
   * `replaceState(null, …)`: state null, không thì Next không đồng bộ
   * `useSearchParams` (bẫy B2 05/11/2026).
   */
  const setTab = (t: Tab) => {
    setTabState(t)
    const u = new URL(window.location.href)
    u.searchParams.set('muc', mucCuaTab(t))
    u.searchParams.delete('tab')
    window.history.replaceState(null, '', u)
  }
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

  /**
   * Tab Chờ giao: hàng lệnh × công đoạn. Lọc tổ = tổ GIAO (công đoạn của tổ
   * trùng công đoạn hàng) — không theo kỳ: việc còn treo thì luôn hiện.
   */
  const choGiao = useMemo(() => {
    const q = tim.trim().toLowerCase()
    const cd = team?.stage_code ?? null
    return p.cho_giao.filter(
      (r) =>
        (!teamId || r.stage === cd) &&
        (!q || `${r.lsx_code} ${r.customer_name}`.toLowerCase().includes(q)),
    )
  }, [p.cho_giao, tim, teamId, team])
  /** Tổ làm một công đoạn (Sơn có hai tổ) — tên ghép, cho cột Từ / Đến. */
  const toCua = (stage: string | null) => {
    const ts = p.teams.filter((t) => t.stage_code === stage)
    return ts.length ? ts.map((t) => t.name).join(' / ') : stageLabel(stage)
  }
  /** Lập phiếu mở sẵn lệnh + tổ giao (tổ đang lọc, hoặc tổ DUY NHẤT của công đoạn). */
  const lapPhieu = (r: ChoGiao) => {
    const ts = p.teams.filter((t) => t.stage_code === r.stage)
    const tu =
      teamId && team?.stage_code === r.stage ? teamId : ts.length === 1 ? ts[0].id : ''
    const qs = new URLSearchParams({ lsx: r.lsx_id, cd: r.stage })
    if (tu) qs.set('tu', tu)
    return `/thongke/giao-nhan/moi?${qs}`
  }

  const tabs = useMemo(
    (): readonly Tab[] => [
      'cho_giao',
      ...(teamId ? DS_TABS : DS_TABS.filter((t) => t !== 'da_giao')),
      'theo_lenh',
    ],
    [teamId],
  )
  const counts = useMemo(() => {
    const out = { cho_giao: choGiao.length } as Record<Tab, number>
    for (const t of DS_TABS)
      out[t] = khop.filter((r) => trongTab(r, t, teamId || null, chieu, p.today)).length
    return out
  }, [khop, teamId, chieu, choGiao.length, p.today])
  const tabDung = tabs.includes(tab) ? tab : 'tat_ca'
  const rows = useMemo(
    () =>
      tabDung === 'cho_giao' || tabDung === 'theo_lenh'
        ? []
        : khop.filter((r) => trongTab(r, tabDung, teamId || null, chieu, p.today)),
    [khop, tabDung, teamId, chieu, p.today],
  )

  /**
   * Tab Theo lệnh (bản vẽ 97Zyer67…, duyệt Q1–Q5 04/12/2026): một hàng một lệnh
   * đang chạy, nói bằng chữ vướng gì. Gom từ CHÍNH hàng Chờ giao + phiếu ở trên;
   * không lọc tổ (quản lý nhìn cả xưởng), lọc bằng chip + ô tìm mã / khách.
   */
  const tlAll = useMemo(
    () =>
      dsTheoLenh(
        // Đang lọc một lệnh thì máy chủ chỉ trả phiếu của lệnh đó — bày đúng lệnh đó,
        // đừng để lệnh khác hiện sai là "0 phiếu".
        p.ky.lsx ? p.lsx.filter((l) => l.id === p.ky.lsx) : p.lsx,
        p.cho_giao,
        p.rows,
        p.stages.map((s) => s.code),
        p.today,
      ),
    [p.lsx, p.ky.lsx, p.cho_giao, p.rows, p.stages, p.today],
  )
  const [chipTL, setChipTL] = useState<ChipTL>('vuong')
  const tlTim = useMemo(() => {
    const q = tim.trim().toLowerCase()
    return q
      ? tlAll.filter((r) =>
          `${r.lsx.code} ${r.lsx.customer_name}`.toLowerCase().includes(q),
        )
      : tlAll
  }, [tlAll, tim])
  const chipN = useMemo(
    () =>
      Object.fromEntries(
        CHIP_TL.map((c) => [c, tlTim.filter((r) => trongChipTL(r, c)).length]),
      ) as Record<ChipTL, number>,
    [tlTim],
  )
  const tlRows = useMemo(
    () => tlTim.filter((r) => trongChipTL(r, chipTL)),
    [tlTim, chipTL],
  )

  /** Đổi kỳ / lệnh → URL mới, máy chủ tải lại (lớp chờ chặn bấm đôi). */
  const doiLoc = (patch: { tu?: string; den?: string; lsx?: string | null }) => {
    const k = { tu: p.ky.tu, den: p.ky.den, lsx: p.ky.lsx, ...patch }
    const qs = new URLSearchParams({ tu: k.tu, den: k.den })
    if (k.lsx) qs.set('lsx', k.lsx)
    // Giữ tab đang mở qua lượt tải lại (prop `tabDau` = tab hiện tại → không đổi).
    qs.set('muc', mucCuaTab(tabDung))
    qs.set('tab', tabDung)
    router.replace(`/thongke/giao-nhan?${qs}`)
  }
  const moLapPhieu = (r: ChoGiao) => router.push(lapPhieu(r))
  const moLenh = (id: string) => router.push(`/thongke/giao-nhan/lenh/${id}`)
  const moPhieu = (r: Row) =>
    router.push(`/thongke/giao-nhan/${encodeURIComponent(r.doc_no)}`)

  /**
   * NHẬN ĐỦ HÀNG LOẠT (B2, Q3): chỉ ở tab Chờ / Nhận trễ, chỉ phiếu chờ nhận của
   * tổ đang xem (không chọn tổ = mọi phiếu). Nhận lệch thì mở từng phiếu.
   */
  const [chon, setChon] = useState<Set<string>>(new Set())
  const [tenNhan, setTenNhan] = useState('')
  const [busy, setBusy] = useState(false)
  const [loiNhan, setLoiNhan] = useState<string | null>(null)
  const [, startTaiLai] = useTransition()
  const nhanDuoc = (r: Row) =>
    r.status === 'da_giao' && !r.reverses_doc_id && (!teamId || r.to_team_id === teamId)
  const coChon = tabDung === 'cho_nhan' || tabDung === 'nhan_tre'
  const chonDuoc = coChon ? rows.filter(nhanDuoc) : []
  const daChon = chonDuoc.filter((r) => chon.has(r.id))
  /** Phiếu đã chọn chưa có tên người nhận — nhận hộ phải ghi (luật `act`). */
  const thieuTen = daChon.filter((r) => !r.receiver_name).length
  const boChon = (id: string) =>
    setChon((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const chonHet = (on: boolean) => setChon(new Set(on ? chonDuoc.map((r) => r.id) : []))
  const nhanDu = async () => {
    if (busy || !daChon.length) return
    setBusy(true)
    setLoiNhan(null)
    try {
      const r = await api<{ ok: string[]; loi: { doc_no: string; msg: string }[] }>(
        '/api/dept/production/giao-nhan/nhan-du',
        {
          method: 'POST',
          body: { ids: daChon.map((x) => x.id), receiver_name: tenNhan || null },
        },
      )
      setChon(new Set())
      if (r.ok.length) setThongBao(`Đã nhận đủ ${r.ok.length} phiếu: ${r.ok.join(', ')}`)
      if (r.loi.length) setLoiNhan(r.loi.map((x) => `${x.doc_no}: ${x.msg}`).join(' · '))
      startTaiLai(() => router.refresh())
    } catch (e) {
      setLoiNhan(apiErrorText(e, 'Không nhận được'))
    } finally {
      setBusy(false)
    }
  }
  /** In mọi phiếu lập hôm nay (Q5) — lọc theo tổ đang xem. */
  const inHomNay = `/print/giao-to/ngay?d=${p.today}${teamId ? `&to=${teamId}` : ''}`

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
    choGiao,
    tlAll,
    tlRows,
    chipTL,
    setChipTL,
    chipN,
    coChon,
    chonDuoc,
    daChon,
    chon,
    boChon,
    chonHet,
    nhanDuoc,
    thieuTen,
    tenNhan,
    setTenNhan,
    busy,
    loiNhan,
    nhanDu,
    inHomNay,
    toCua,
    lapPhieu,
    moLapPhieu,
    tim,
    setTim,
    doiLoc,
    moPhieu,
    moLenh,
    ngoaiKy,
    thongBao,
    setThongBao,
  } as const
}

export type GiaoNhanCtx = ReturnType<typeof useGiaoNhan>
