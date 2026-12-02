'use client'

import { useMemo, useState } from 'react'
import { donSeTre } from '@/lib/lsx-don-tre'
import { searchMatcher } from '@/lib/search-text'
import {
  MEETING_LEVEL,
  MEETING_LEVELS,
  type MeetingRiskLevel,
} from '@/lib/supply-meeting'
import type { SupplyScope } from '@/lib/supply-scope'
import { useScopePref } from '@/lib/use-scope-pref'
import { mocCuaLenh, type YcTab, type YeuCauRow } from './yeu-cau.shared'

/**
 * Toàn bộ state của màn Lệnh sản xuất (Cung ứng): phạm vi, tab, ô tìm, lệnh đang
 * bung ra. Thứ tự lọc: phạm vi (Của tôi / Cả phòng) → tab + ô tìm. Số trên tab đếm
 * trên tập ĐÃ qua phạm vi nên bấm tab nào thấy đúng chừng ấy dòng.
 */
export function useYeuCau(
  allRows: YeuCauRow[],
  meId: string,
  defaultScope: SupplyScope,
  urlScope: SupplyScope | null,
  initialMuc: string | null,
) {
  const [q, setQ] = useState('')
  // `?muc=cung-ung` là đường từ ô số của Bàn làm việc vào đây.
  const [tab, setTab] = useState<YcTab>(() =>
    initialMuc === 'cung-ung'
      ? 'toi'
      : MEETING_LEVELS.includes(initialMuc as MeetingRiskLevel)
        ? (initialMuc as MeetingRiskLevel)
        : 'all',
  )
  const [scope, setScope] = useScopePref('yeu-cau', meId, defaultScope, urlScope)
  const [mo, setMo] = useState<Set<string>>(() => new Set())

  const mineCount = allRows.filter((r) => r.mine).length
  const rows = useMemo(
    () => (scope === 'toi' ? allRows.filter((r) => r.mine) : allRows),
    [allRows, scope],
  )

  /** Số đơn "sẽ trễ" của từng lệnh — một hàm (`donSeTre`) cho cột, dòng bung và tổng. */
  const seTre = useMemo(() => {
    const m = new Map<string, number>()
    for (const r of allRows) {
      const moc = mocCuaLenh(r)
      m.set(r.id, r.pos.filter((p) => donSeTre(p, moc)).length)
    }
    return m
  }, [allRows])

  const dem = useMemo(() => {
    const c: Record<string, number> = { all: rows.length, toi: 0 }
    for (const r of rows) {
      c[r.level] = (c[r.level] ?? 0) + 1
      if (r.owner === 'Cung ứng') c.toi++
    }
    return c
  }, [rows])

  const kept = useMemo(() => {
    const tim = searchMatcher(q)
    return (
      rows
        .filter((r) => {
          if (tab === 'toi' && r.owner !== 'Cung ứng') return false
          if (tab !== 'toi' && tab !== 'all' && r.level !== tab) return false
          return tim([r.code, r.customer_name, ...r.order_codes])
        })
        // KHẨN XẾP TRƯỚC, cùng mức thì MỐC GẦN trước — đúng thứ tự ba trang Họp
        // và file Excel họp. Xếp theo mã lệnh thì màn này thành danh bạ.
        .sort((a, b) => {
          const d = MEETING_LEVEL[a.level].order - MEETING_LEVEL[b.level].order
          if (d !== 0) return d
          const da = a.materials_due_at ?? a.ship_date ?? '9999'
          const db = b.materials_due_at ?? b.ship_date ?? '9999'
          return da < db ? -1 : da > db ? 1 : 0
        })
    )
  }, [rows, q, tab])

  const tong = useMemo(() => {
    let linesDone = 0
    let linesTotal = 0
    const t = { don: 0, chuaGui: 0, dangMo: 0, quaHen: 0, seTre: 0 }
    for (const r of kept) {
      t.don += r.posTotal
      t.chuaGui += r.posUnsent
      t.dangMo += r.posOpen
      t.quaHen += r.posLate
      t.seTre += seTre.get(r.id) ?? 0
      for (const p of r.pos) {
        linesDone += p.lines_done
        linesTotal += p.lines_total
      }
    }
    return { ...t, linesDone, linesTotal }
  }, [kept, seTre])

  const nhanTab =
    tab === 'all'
      ? 'tất cả'
      : tab === 'toi'
        ? 'Cung ứng đang giữ'
        : MEETING_LEVEL[tab].label.toLowerCase()

  const latMo = (id: string) =>
    setMo((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const tatCaMo = kept.length > 0 && kept.every((r) => mo.has(r.id))
  const moHet = () => setMo(tatCaMo ? new Set() : new Set(kept.map((r) => r.id)))

  const coLoc = tab !== 'all' || q.trim() !== ''
  const boLoc = () => {
    setQ('')
    setTab('all')
  }

  return {
    q,
    setQ,
    tab,
    setTab,
    scope,
    setScope,
    mineCount,
    rows,
    allRows,
    dem,
    kept,
    seTre,
    tong,
    nhanTab,
    mo,
    latMo,
    tatCaMo,
    moHet,
    coLoc,
    boLoc,
  } as const
}

export type YeuCauCtx = ReturnType<typeof useYeuCau>
