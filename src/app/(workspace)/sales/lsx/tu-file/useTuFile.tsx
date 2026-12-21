'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useToast } from '@/components/ui/Toast'
import {
  fixShipYear,
  isBlocking,
  matchLines,
  mode,
  orderCodeOf,
  shipBeforeReceived,
  type TuFileCreated,
  type TuFilePreview,
} from '@/lib/lsx-tu-file'
import { gocDomId, gocKey, inTab, rowDomId, type Tab } from './tu-file.shared'

/** Một lý do chặn nút Tạo — `go` nhảy tới chỗ gỡ (câu chặn BẤM ĐƯỢC). */
export type Blocker = { text: string; go?: () => void; href?: string }

async function post<T>(url: string, file: File, data: unknown): Promise<T> {
  const fd = new FormData()
  fd.append('file', file)
  fd.append('data', JSON.stringify(data ?? {}))
  const res = await fetch(url, { method: 'POST', body: fd })
  if (res.status === 401) {
    window.location.href = '/login'
    throw new Error('Phiên đăng nhập hết hạn')
  }
  const body = (await res.json().catch(() => null)) as
    (T & { error?: string; issues?: { message?: string }[] }) | null
  if (!res.ok) {
    const issues = body?.issues?.map((i) => i.message).filter(Boolean) ?? []
    throw new Error(issues.join(' · ') || body?.error || `Lỗi ${res.status}`)
  }
  return body as T
}

/**
 * State + xử lý màn "Tạo lệnh từ file Excel" (B1). Hai nhịp như nhập báo giá: đọc
 * (máy chủ khớp, không ghi) → Sale soát, chọn hồ sơ tay → Tạo (gửi lại file). Khớp
 * lại tại trình duyệt bằng CÙNG `matchLines` máy chủ dùng lúc tạo.
 *
 * B3 (16/12/2026): dòng chi tiết của bộ gom dưới hàng SP gốc; Sale chọn hồ sơ gốc MỘT
 * lần cho cả nhóm (`chosenParent`); "đổi sang năm sau" cho dòng ngày xuất trước ngày
 * nhận chỉ khi Sale bấm (`shipFix`, máy chủ tính lại bằng cùng `fixShipYear`).
 */
export function useTuFile() {
  const router = useRouter()
  const toast = useToast()
  const [file, setFile] = useState<File | null>(null)
  const [p, setP] = useState<TuFilePreview | null>(null)
  const [busy, setBusy] = useState<'doc' | 'tao' | null>(null)
  const [readErr, setReadErr] = useState<string | null>(null)
  const [createErr, setCreateErr] = useState<string | null>(null)
  const [lsxCode, setLsxCode] = useState('')
  const [received, setReceived] = useState('')
  const [chosen, setChosen] = useState<Record<number, string>>({})
  const [editRow, setEditRow] = useState<number | null>(null)
  const [tab, setTab] = useState<Tab>('all')
  const [chosenParent, setChosenParent] = useState<Record<string, string>>({})
  const [editParent, setEditParent] = useState<string | null>(null)
  const [shipFix, setShipFix] = useState(false)
  /** Ngăn phải 'Cách đọc cột' (Q2 vẽ lại 16/12): đóng sẵn, tự mở khi tờ có cột không đọc. */
  const [showCols, setShowCols] = useState(false)
  /** Mở / gập hàng SP gốc do Sale bấm; chưa bấm thì mở khi nhóm có chỗ cần động vào. */
  const [open, setOpen] = useState<Record<string, boolean>>({})

  async function read(f: File, customerId?: string | null) {
    setBusy('doc')
    setReadErr(null)
    setCreateErr(null)
    try {
      const data = await post<TuFilePreview>('/api/dept/sales/lsx-tu-file', f, {
        customer_id: customerId ?? null,
      })
      setFile(f)
      setP(data)
      setLsxCode(data.lsx_code)
      setReceived(data.received_date ?? '')
      setChosen({})
      setEditRow(null)
      setTab('all')
      setChosenParent({})
      setEditParent(null)
      setShipFix(false)
      setOpen({})
      setShowCols(data.sheet.columns.some((c) => !c.field))
    } catch (e) {
      setFile(f)
      setP(null)
      setReadErr(e instanceof Error ? e.message : 'Không đọc được file')
    } finally {
      setBusy(null)
    }
  }

  const recv = received || null
  /** Dòng tờ ghi ngày xuất trước ngày nhận (Q5) — tính trên tờ GỐC. */
  const lateRows = useMemo(
    () => new Set((p?.sheet.lines ?? []).filter((l) => shipBeforeReceived(l, recv)).map((l) => l.row)), // prettier-ignore
    [p, recv],
  )
  const warnRows = useMemo(
    () => (shipFix ? new Set<number>() : lateRows),
    [shipFix, lateRows],
  )
  const lines = useMemo(() => {
    const raw = p?.sheet.lines ?? []
    return shipFix ? fixShipYear(raw, recv) : raw
  }, [p, shipFix, recv])
  const matches = useMemo(
    () =>
      p
        ? matchLines(lines, p.products, chosen, { learned: p.learned, chosenParent })
        : [],
    [p, lines, chosen, chosenParent],
  )
  const matchOf = useMemo(() => new Map(matches.map((m) => [m.row, m])), [matches])
  const productOf = useMemo(() => new Map((p?.products ?? []).map((x) => [x.id, x])), [p])
  const count = (t: Tab) => matches.filter((m) => inTab(m, t, warnRows.has(m.row))).length
  const parentCount = new Set(matches.map((m) => m.parent).filter(Boolean)).size
  /** Nhóm SP gốc (theo PO) có chỗ cần động vào → mở sẵn. */
  const gocIssue = useMemo(() => {
    const out = new Set<string>()
    for (const l of lines) {
      const m = matchOf.get(l.row)
      if (m?.parent && (isBlocking(m) || warnRows.has(l.row)))
        out.add(gocKey(l.group, m.parent))
    }
    return out
  }, [lines, matchOf, warnRows])
  const isOpen = (gi: number, parent: string) =>
    tab !== 'all' || editParent === parent || (open[gocKey(gi, parent)] ?? gocIssue.has(gocKey(gi, parent))) // prettier-ignore
  function openAll(v: boolean) {
    const all: Record<string, boolean> = {}
    for (const l of lines) {
      const m = matchOf.get(l.row)
      if (m?.parent) all[gocKey(l.group, m.parent)] = v
    }
    setOpen(all)
  }
  const orderCodes = useMemo(
    () =>
      (p?.sheet.groups ?? []).map((g, i, all) =>
        orderCodeOf(g, i, all.length, lsxCode.trim()),
      ),
    [p, lsxCode],
  )
  const shipDate = mode(lines.map((l) => l.ship_date).filter((d): d is string => !!d))
  /** Hồ sơ CHƯA có ảnh sẽ nhận ảnh nhúng trong tờ (Q4). */
  const imagesToAttach = useMemo(() => {
    const ids = new Set<string>()
    for (const m of matches) {
      const pr = m.product_id ? productOf.get(m.product_id) : null
      if (pr && !m.parent && !pr.has_image && p?.image_rows.includes(m.row))
        ids.add(pr.id)
    }
    return ids.size
  }, [matches, productOf, p])

  function goParent(gi: number, parent: string) {
    setTab('all')
    setEditParent(parent)
    setOpen((o) => ({ ...o, [gocKey(gi, parent)]: true }))
    requestAnimationFrame(() => {
      const el = document.getElementById(gocDomId(gi, parent))
      el?.scrollIntoView({ block: 'center' })
      el?.querySelector('select')?.focus()
    })
  }

  function goRow(row: number) {
    setTab('all')
    setEditRow(row)
    requestAnimationFrame(() => {
      const el = document.getElementById(rowDomId(row))
      el?.scrollIntoView({ block: 'center' })
      el?.querySelector('select')?.focus()
    })
  }

  const blockers: Blocker[] = []
  if (p) {
    if (!p.customer)
      blockers.push({
        text: 'Chưa nhận ra khách trên tờ — chọn khách ở đầu trang',
        go: () => document.getElementById('tf-khach')?.focus(),
      })
    if (!lsxCode.trim())
      blockers.push({ text: 'Chưa có số lệnh', go: () => document.getElementById('tf-so')?.focus() }) // prettier-ignore
    else if (p.lsx_taken && lsxCode.trim() === p.lsx_taken.code)
      blockers.push({
        text: `Lệnh ${p.lsx_taken.code} đã có — file điều chỉnh thì mở lệnh đó, không thì sửa ô Số lệnh`,
        href: `/sales/lsx/${p.lsx_taken.id}`,
      })
    const taken = orderCodes.filter((c) => p.orders_taken.includes(c))
    if (taken.length)
      blockers.push({
        text: `Đơn bán ${taken.slice(0, 3).join(', ')}${taken.length > 3 ? '…' : ''} đã có — lệnh này đã được tạo từ file trước đó?`,
      })
    const bad = matches.filter((m) => isBlocking(m) && !m.parent)
    if (bad.length)
      blockers.push({
        text: `Còn ${bad.length} dòng chưa khớp hồ sơ SP — tới hàng ${bad[0].row}`,
        go: () => goRow(bad[0].row),
      })
    const badPart = matches.filter((m) => isBlocking(m) && m.parent)
    if (badPart.length) {
      const first = lines.find((l) => l.row === badPart[0].row)!
      const n = new Set(badPart.map((m) => m.parent)).size
      blockers.push({
        text: `Còn ${n} SP gốc chưa có hồ sơ (${badPart.length} dòng chi tiết) — chọn hồ sơ gốc ở hàng ${first.row}`,
        go: () => goParent(first.group, badPart[0].parent!),
      })
    }
  }

  async function create() {
    if (!file || !p || !p.customer || blockers.length) return
    setBusy('tao')
    setCreateErr(null)
    try {
      const r = await post<TuFileCreated>('/api/dept/sales/lsx-tu-file/tao', file, {
        customer_id: p.customer.id,
        lsx_code: lsxCode.trim(),
        received_date: received || null,
        chosen,
        chosen_parent: chosenParent,
        ship_year_fix: shipFix,
      })
      toast.success(
        `Đã tạo lệnh nháp ${r.lsx_code}`,
        `${r.order_codes.length} đơn bán · ${r.lines} dòng${r.images_attached ? ` · gắn ảnh ${r.images_attached} hồ sơ` : ''}${r.images_failed ? ` · ${r.images_failed} ảnh lỗi` : ''}${r.cum ? ` · ${r.cum.co_cum} chi tiết đã nối cụm${r.cum.cho ? `, ${r.cum.cho} chờ Kỹ thuật chia cụm` : ''}` : ''}. Lệnh CHƯA gửi duyệt.`,
      )
      router.push(`/sales/lsx/${r.lsx_id}`)
    } catch (e) {
      setCreateErr(e instanceof Error ? e.message : 'Tạo không thành công')
      setBusy(null)
    }
  }

  return {
    file,
    p,
    busy,
    readErr,
    createErr,
    lsxCode,
    setLsxCode,
    received,
    setReceived,
    lines,
    matches,
    matchOf,
    productOf,
    count,
    tab,
    setTab,
    editRow,
    setEditRow,
    choose: (row: number, id: string) => {
      setChosen((c) => ({ ...c, [row]: id }))
      setEditRow(null)
    },
    chooseParent: (parent: string, id: string) => {
      setChosenParent((c) => ({ ...c, [parent]: id }))
      setEditParent(null)
    },
    editParent,
    setEditParent,
    parentCount,
    warnRows,
    lateCount: lateRows.size,
    shipFix,
    setShipFix,
    showCols,
    setShowCols,
    isOpen,
    toggleOpen: (gi: number, parent: string) =>
      setOpen((o) => ({ ...o, [gocKey(gi, parent)]: !isOpen(gi, parent) })),
    openAll,
    goRow,
    orderCodes,
    shipDate,
    imagesToAttach,
    blockers,
    read,
    setCustomer: (id: string) => file && read(file, id),
    create,
  } as const
}

export type TuFileCtx = ReturnType<typeof useTuFile>
