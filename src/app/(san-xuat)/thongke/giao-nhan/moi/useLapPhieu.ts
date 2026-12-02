'use client'

import { useEffect, useMemo, useState } from 'react'
import { api, apiErrorText } from '@/lib/api'
import { useRouterBao } from '@/lib/tai-trang'
import { num, type SourceRow } from '../giao-nhan.shared'
import type { LapPhieuPayload } from '@/modules/dept/production/transfer-docs.service'

/**
 * State + xử lý trang LẬP PHIẾU GIAO (B1 bản vẽ C3CFrTWYecbksn1AP3WNSV, duyệt
 * 02/12/2026). Chọn TỔ GIAO → TỔ NHẬN trước (công đoạn theo tổ, sửa được), rồi
 * lệnh; lưới chỉ bày dòng của lệnh đi qua công đoạn giao. Vượt tồn và ngoài lộ
 * trình: cảnh báo, không chặn (Q3). Người giao / nhận gõ tự do, mặc định tổ
 * trưởng (Q4). Gửi xong sang trang chi tiết phiếu vừa lập.
 */

/** Một câu chặn: nói vướng gì + ô phải sửa (bấm câu là nhảy tới ô). */
export type Chan = { msg: string; o: string }

export const oGiao = (i: number) => `pg-o-${i}`

export function useLapPhieu(p: LapPhieuPayload) {
  const router = useRouterBao()
  const team = (id: string) => p.teams.find((t) => t.id === id) ?? null
  const stageLabel = (c: string | null | undefined) =>
    c ? (p.stages.find((s) => s.code === c)?.label ?? c) : '—'

  const tuMacDinh = p.me?.team_id ?? ''
  const [tuTo, setTuTo] = useState(tuMacDinh)
  const [tuCd, setTuCd] = useState(team(tuMacDinh)?.stage_code ?? '')
  const [denTo, setDenTo] = useState('')
  const [denCd, setDenCd] = useState('')
  const [lsxId, setLsxId] = useState(p.lsx_chon ?? '')
  const [ngay, setNgay] = useState(p.today)
  const [nguoiGiao, setNguoiGiao] = useState(team(tuMacDinh)?.head ?? '')
  const [nguoiNhan, setNguoiNhan] = useState('')
  const [note, setNote] = useState('')

  const [nguon, setNguon] = useState<SourceRow[] | null>(null)
  const [nguonLoi, setNguonLoi] = useState<string | null>(null)
  const [giao, setGiao] = useState<Record<string, string>>({})
  const [ghiChu, setGhiChu] = useState<Record<string, string>>({})
  const [sp, setSp] = useState('')
  const [cum, setCum] = useState('')
  const [dot, setDot] = useState('')
  const [loc, setLoc] = useState('')
  const [chiConTon, setChiConTon] = useState(true)
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)

  // Tải nguồn mỗi khi (lệnh, công đoạn giao) đổi. Đổi thì số đã gõ không còn nghĩa.
  useEffect(() => {
    if (!lsxId || !tuCd) return
    let huy = false
    api<SourceRow[]>(
      `/api/dept/production/giao-nhan/nguon?lsx=${lsxId}&stage=${encodeURIComponent(tuCd)}`,
    )
      .then((rows) => !huy && setNguon(rows))
      .catch((e) => !huy && setNguonLoi(apiErrorText(e, 'Không tải được dòng của lệnh')))
    return () => {
      huy = true
    }
  }, [lsxId, tuCd])
  const datLaiNguon = () => {
    setNguon(null)
    setNguonLoi(null)
    setGiao({})
    setGhiChu({})
    setSp('')
    setCum('')
    setDot('')
  }

  /** Tổ nhận gợi ý = tổ phụ trách công đoạn kế tiếp hay gặp nhất; >1 tổ (Sơn) thì không đoán. */
  const keTiep = useMemo(() => {
    const dem = new Map<string, number>()
    for (const r of nguon ?? []) {
      if (r.next_stage) dem.set(r.next_stage, (dem.get(r.next_stage) ?? 0) + 1)
    }
    return [...dem].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  }, [nguon])
  const toKeTiep = useMemo(
    () => (keTiep ? p.teams.filter((t) => t.stage_code === keTiep && t.id !== tuTo) : []),
    [keTiep, p.teams, tuTo],
  )

  const chonDenTo = (id: string) => {
    setDenTo(id)
    setDenCd(team(id)?.stage_code ?? '')
    setNguoiNhan(team(id)?.head ?? '')
    setLoi(null)
  }
  // Chưa chọn tổ nhận mà gợi ý đúng MỘT tổ → điền sẵn (điều chỉnh state theo dữ liệu).
  const [goiYDaDien, setGoiYDaDien] = useState<string | null>(null)
  if (!denTo && toKeTiep.length === 1 && goiYDaDien !== toKeTiep[0].id) {
    setGoiYDaDien(toKeTiep[0].id)
    chonDenTo(toKeTiep[0].id)
  }

  const chonTuTo = (id: string) => {
    setTuTo(id)
    const st = team(id)?.stage_code ?? ''
    if (st !== tuCd) datLaiNguon()
    setTuCd(st)
    setNguoiGiao(team(id)?.head ?? '')
    if (denTo === id) chonDenTo('')
    setGoiYDaDien(null)
  }
  const chonTuCd = (st: string) => {
    if (st !== tuCd) datLaiNguon()
    setTuCd(st)
    setGoiYDaDien(null)
  }
  const chonLenh = (id: string) => {
    if (id !== lsxId) datLaiNguon()
    setLsxId(id)
    // state null: Next coi state có cờ nội bộ là lệnh của nó (bẫy 05/11).
    window.history.replaceState(null, '', id ? `?lsx=${id}` : location.pathname)
  }

  // ── Lưới ────────────────────────────────────────────────────────────────
  const dsSp = useMemo(
    () => [...new Set((nguon ?? []).map((r) => r.product_code))],
    [nguon],
  )
  const dsCum = useMemo(
    () => [
      ...new Set(
        (nguon ?? [])
          .filter((r) => !sp || r.product_code === sp)
          .map((r) => r.cluster ?? (r.kind === 'assembly' ? r.name : ''))
          .filter(Boolean),
      ),
    ],
    [nguon, sp],
  )
  const dsDot = useMemo(
    () => [...new Set((nguon ?? []).map((r) => r.dot ?? '').filter(Boolean))],
    [nguon],
  )
  const cumOf = (r: SourceRow) => r.cluster ?? (r.kind === 'assembly' ? r.name : '')
  const hien = useMemo(() => {
    const q = loc.trim().toLowerCase()
    return (nguon ?? []).filter(
      (r) =>
        (!sp || r.product_code === sp) &&
        (!cum || cumOf(r) === cum) &&
        (!dot || r.dot === dot) &&
        (!chiConTon || r.on_hand > 0 || num(giao[r.component_id]) > 0) &&
        (!q ||
          `${r.product_code} ${r.cluster ?? ''} ${r.name} ${r.spec ?? ''}`
            .toLowerCase()
            .includes(q)),
    )
  }, [nguon, sp, cum, dot, loc, chiConTon, giao])
  const giaoHetTon = () =>
    setGiao((g) => {
      const x = { ...g }
      for (const r of hien) if (r.on_hand > 0) x[r.component_id] = String(r.on_hand)
      return x
    })
  const xoaSo = () => setGiao({})

  const dongGiao = useMemo(
    () => (nguon ?? []).filter((r) => num(giao[r.component_id]) > 0),
    [nguon, giao],
  )
  /** Tổng theo ĐƠN VỊ — chi tiết và cụm không cộng dọc (luật B6). */
  const tongTheoDv = useMemo(() => {
    const m = new Map<string, number>()
    for (const r of dongGiao) {
      const dv = r.unit ?? (r.kind === 'assembly' ? 'cụm' : 'cái')
      m.set(dv, (m.get(dv) ?? 0) + num(giao[r.component_id]))
    }
    return [...m]
  }, [dongGiao, giao])
  const vuotTon = dongGiao.filter((r) => num(giao[r.component_id]) - r.on_hand > 0.001)
  const ngoaiLoTrinh = dongGiao.filter(
    (r) => r.next_stage && denCd && r.next_stage !== denCd,
  )
  const lacTuyen = (r: SourceRow) => !!(r.next_stage && denCd && r.next_stage !== denCd)

  const chan: Chan | null = !tuTo
    ? { msg: 'Chọn tổ giao', o: 'pg-tu' }
    : !tuCd
      ? { msg: 'Tổ giao chưa gắn công đoạn — chọn công đoạn giao', o: 'pg-tu-cd' }
      : !lsxId
        ? { msg: 'Chọn lệnh', o: 'pg-lenh' }
        : !denTo
          ? {
              msg:
                toKeTiep.length > 1
                  ? `${stageLabel(keTiep)} có ${toKeTiep.length} tổ — chọn ${toKeTiep.map((t) => t.name).join(' hay ')}`
                  : 'Chọn tổ nhận',
              o: 'pg-den',
            }
          : denTo === tuTo
            ? { msg: 'Tổ nhận trùng tổ giao', o: 'pg-den' }
            : !denCd
              ? {
                  msg: 'Tổ nhận chưa gắn công đoạn — chọn công đoạn nhận',
                  o: 'pg-den-cd',
                }
              : denCd === tuCd
                ? { msg: 'Công đoạn nhận phải khác công đoạn giao', o: 'pg-den-cd' }
                : ngay > p.today
                  ? { msg: 'Ngày giao chưa tới', o: 'pg-ngay' }
                  : dongGiao.length === 0
                    ? { msg: 'Chưa gõ số giao ở dòng nào', o: oGiao(0) }
                    : dongGiao.length > 1000
                      ? { msg: 'Quá 1.000 dòng — tách thành hai phiếu', o: oGiao(0) }
                      : null
  const diToi = (o: string) => {
    const el = document.getElementById(o)
    el?.focus()
    el?.scrollIntoView({ block: 'nearest' })
  }

  const gui = async () => {
    if (chan || busy) return
    setBusy(true)
    setLoi(null)
    try {
      const r = await api<{ doc_no: string; warnings: string[] }>(
        '/api/dept/production/giao-nhan',
        {
          method: 'POST',
          body: {
            production_order_id: lsxId,
            from_stage: tuCd,
            from_team_id: tuTo,
            to_stage: denCd,
            to_team_id: denTo,
            entry_date: ngay,
            note: note.trim() || null,
            giver_name: nguoiGiao.trim() || null,
            receiver_name: nguoiNhan.trim() || null,
            lines: dongGiao.map((x) => ({
              component_id: x.component_id,
              qty: num(giao[x.component_id]),
              note: ghiChu[x.component_id]?.trim() || null,
            })),
          },
        },
      )
      // Sang thẳng trang phiếu vừa lập (B2): in phiếu ngay, hoặc tổ nhận nhận tại chỗ.
      router.push(`/thongke/giao-nhan/${encodeURIComponent(r.doc_no)}`)
    } catch (e) {
      setLoi(apiErrorText(e, 'Không gửi được phiếu'))
      setBusy(false)
    }
  }

  return {
    p,
    stageLabel,
    team,
    tuTo,
    chonTuTo,
    tuCd,
    chonTuCd,
    denTo,
    chonDenTo,
    denCd,
    setDenCd,
    keTiep,
    toKeTiep,
    lsxId,
    chonLenh,
    ngay,
    setNgay,
    nguoiGiao,
    setNguoiGiao,
    nguoiNhan,
    setNguoiNhan,
    note,
    setNote,
    nguon: lsxId && tuCd ? nguon : [],
    nguonLoi,
    giao,
    setGiao,
    ghiChu,
    setGhiChu,
    sp,
    setSp,
    cum,
    setCum,
    dsSp,
    dsCum,
    dot,
    setDot,
    dsDot,
    loc,
    setLoc,
    chiConTon,
    setChiConTon,
    hien,
    giaoHetTon,
    xoaSo,
    dongGiao,
    tongTheoDv,
    vuotTon,
    ngoaiLoTrinh,
    lacTuyen,
    chan,
    diToi,
    busy,
    loi,
    gui,
  } as const
}

export type LapPhieuCtx = ReturnType<typeof useLapPhieu>
