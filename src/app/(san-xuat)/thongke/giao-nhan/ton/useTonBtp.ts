'use client'

import { useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import {
  dinhCot,
  nhomCongDoan,
  tang1,
  tang2,
  type HangTon,
  type SpTon,
  type TonDong,
  type TonXem,
} from '@/lib/ton-btp'
import type { LuanChuyenPayload } from '@/modules/dept/production/transfer-docs.service'

export type TonBtpProps = {
  ton: TonDong[]
  stages: LuanChuyenPayload['stages']
  teams: LuanChuyenPayload['teams']
  lsx: LuanChuyenPayload['lsx']
  sp: SpTon[]
  phieuCho: Record<string, number>
  today: string
}

const GOC = '/thongke/giao-nhan/ton'

/**
 * State màn Tồn BTP ba tầng (bản vẽ 69sM3sD119keYVSkNBLa7e, duyệt Q1–Q6
 * 10/12/2026). Tầng đọc từ URL (`?lsx=` → tầng 2, `&sp=` → tầng 3, `cd` tô cột,
 * `xem=ton` đổi số) — Q5: mỗi tầng một link, nút lùi trình duyệt về tầng trên.
 * Đổi tầng bằng `history.pushState(null, …)`: Next đồng bộ `useSearchParams`
 * mà KHÔNG tải lại máy chủ (dữ liệu cả ba tầng đã có sẵn). State PHẢI null.
 */
export function useTonBtp(p: TonBtpProps) {
  const sp = useSearchParams()
  const lsxId = sp.get('lsx')
  const spCode = lsxId ? sp.get('sp') : null
  const cdRaw = sp.get('cd')
  const cd = cdRaw && p.stages.some((s) => s.code === cdRaw) ? cdRaw : null
  const xem: TonXem = sp.get('xem') === 'ton' ? 'ton' : 'cho_giao'
  const tang: 1 | 2 | 3 = !lsxId ? 1 : !spCode ? 2 : 3

  const [tim, setTim] = useState('')
  const [chon, setChon] = useState<Set<string>>(new Set())
  const [gap, setGap] = useState<Set<string>>(new Set())
  // Đổi mã SP / lệnh thì dòng đã tick không còn nghĩa (điều chỉnh state theo URL).
  const [noiCu, setNoiCu] = useState(`${lsxId}|${spCode}`)
  if (noiCu !== `${lsxId}|${spCode}`) {
    setNoiCu(`${lsxId}|${spCode}`)
    setChon(new Set())
    setGap(new Set())
    setTim('')
  }

  /** Link của một tầng (giữ `xem`, đổi phần còn lại). */
  const url = (q: { lsx?: string | null; sp?: string | null; cd?: string | null }) => {
    const x = new URLSearchParams()
    if (q.lsx) x.set('lsx', q.lsx)
    if (q.lsx && q.sp) x.set('sp', q.sp)
    if (q.cd) x.set('cd', q.cd)
    if (xem === 'ton') x.set('xem', 'ton')
    return x.size ? `${GOC}?${x}` : GOC
  }
  const di = (href: string) => window.history.pushState(null, '', href)
  const doiXem = (v: TonXem) => {
    const x = new URLSearchParams(sp.toString())
    if (v === 'ton') x.set('xem', 'ton')
    else x.delete('xem')
    window.history.replaceState(null, '', x.size ? `${GOC}?${x}` : GOC)
  }

  const stageCodes = useMemo(() => p.stages.map((s) => s.code), [p.stages])
  const nhanCd = (c: string) => p.stages.find((s) => s.code === c)?.label ?? c

  // ── Tầng 1 · lệnh × công đoạn ──
  const lenhOf = useMemo(() => new Map(p.lsx.map((l) => [l.id, l])), [p.lsx])
  // Q1 bản vẽ v2: lệnh xếp theo hạn xuất (trễ lên đầu) — cùng hàm với file Excel.
  const { hangs: t1, cols: cot1 } = useMemo(
    () => tang1(p.ton, p.lsx, stageCodes, xem),
    [p.ton, p.lsx, stageCodes, xem],
  )
  /** Q2: ô lớn nhất từng cột — mẫu số vạch dữ liệu (tính trên đủ hàng, không theo ô tìm). */
  const dinh1 = useMemo(() => dinhCot(t1), [t1])
  /** Lệnh đang chạy không còn số ở tầng 1 — gom một hàng gập. */
  const lenhHet = useMemo(() => {
    const co = new Set(t1.map((h) => h.key))
    return p.lsx.filter((l) => !l.closed && !co.has(l.id))
  }, [p.lsx, t1])

  // ── Tầng 2 · một lệnh: mã SP × công đoạn ──
  const lenh = (lsxId && lenhOf.get(lsxId)) || null
  const {
    rows: dongLenh,
    hangs: t2,
    cols: cot2,
  } = useMemo(
    () => tang2(p.ton, lsxId ?? '', stageCodes, xem),
    [p.ton, lsxId, stageCodes, xem],
  )
  const dinh2 = useMemo(() => dinhCot(t2), [t2])
  /** Q4: tên + SL đơn của từng mã SP trong lệnh. */
  const spLenh = useMemo(
    () => new Map(p.sp.filter((s) => s.lsx_id === lsxId).map((s) => [s.product_code, s])),
    [p.sp, lsxId],
  )

  // ── Tầng 3 · một mã SP: chi tiết / cụm theo công đoạn ──
  const dongSp = useMemo(
    () => dongLenh.filter((d) => d.product_code === spCode),
    [dongLenh, spCode],
  )
  const nhom = useMemo(
    () => nhomCongDoan(dongSp, stageCodes, xem),
    [dongSp, stageCodes, xem],
  )

  const q = tim.trim().toLowerCase()
  const locHang = (hs: HangTon[], phu: (h: HangTon) => string) =>
    q ? hs.filter((h) => `${h.nhan} ${phu(h)}`.toLowerCase().includes(q)) : hs
  const khopDong = (d: TonDong) =>
    !q || `${d.cum} ${d.name} ${d.spec ?? ''}`.toLowerCase().includes(q)

  /** ‹ › đổi sang hàng kế bên ở tầng trên mà không lên tầng đó. */
  const keBen = (hs: HangTon[], key: string | null, buoc: -1 | 1) => {
    const i = hs.findIndex((h) => h.key === key)
    return i < 0 ? null : (hs[i + buoc]?.key ?? null)
  }

  // ── Tick dòng tầng 3 → Lập phiếu giao (Q4) ──
  const latChon = (keys: string[]) =>
    setChon((s) => {
      const x = new Set(s)
      const het = keys.every((k) => x.has(k))
      for (const k of keys) {
        if (het) x.delete(k)
        else x.add(k)
      }
      return x
    })
  const dongChon = dongSp.filter((d) => chon.has(d.key))
  const cdChon = [...new Set(dongChon.map((d) => d.stage))]
  const chanLap =
    cdChon.length > 1
      ? `Một phiếu chỉ giao từ một công đoạn — đang chọn ${cdChon.map(nhanCd).join(' và ')}, bỏ tick một bên`
      : null
  /** Lập phiếu mở sẵn lệnh + công đoạn + tổ (công đoạn chỉ một tổ) + dòng đã tick. */
  const lapHref = (o: { lsx?: string | null; cd?: string | null; ct?: string[] }) => {
    const x = new URLSearchParams()
    if (o.lsx) x.set('lsx', o.lsx)
    if (o.cd) {
      x.set('cd', o.cd)
      const ts = p.teams.filter((t) => t.stage_code === o.cd)
      if (ts.length === 1) x.set('tu', ts[0].id)
    }
    for (const c of o.ct ?? []) x.append('ct', c)
    return x.size ? `/thongke/giao-nhan/moi?${x}` : '/thongke/giao-nhan/moi'
  }
  const lapPhieu =
    tang === 3 && dongChon.length && !chanLap
      ? lapHref({ lsx: lsxId, cd: cdChon[0], ct: dongChon.map((d) => d.ct) })
      : lapHref({ lsx: lsxId, cd })

  const latGap = (k: string) =>
    setGap((s) => {
      const x = new Set(s)
      if (x.has(k)) x.delete(k)
      else x.add(k)
      return x
    })

  return {
    ...p,
    tang,
    lsxId,
    spCode,
    cd,
    xem,
    doiXem,
    url,
    di,
    nhanCd,
    tim,
    setTim,
    t1: locHang(t1, (h) => lenhOf.get(h.key)?.customer_name ?? ''),
    dinh1,
    lenhOf,
    t1All: t1,
    cot1,
    lenhHet,
    lenh,
    t2: locHang(t2, (h) => {
      const s = spLenh.get(h.key)
      return s ? `${s.name} ${s.customer_code ?? ''}` : ''
    }),
    dinh2,
    spLenh,
    dongSp,
    t2All: t2,
    cot2,
    dongLenh,
    nhom,
    khopDong,
    keBen,
    chon,
    latChon,
    dongChon,
    chanLap,
    lapPhieu,
    gap,
    latGap,
  } as const
}

export type TonBtpCtx = ReturnType<typeof useTonBtp>
