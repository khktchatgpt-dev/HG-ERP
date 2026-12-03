'use client'

import { useMemo, useState } from 'react'
import { demViec, VIEC_KEYS, type ViecKey } from '@/lib/lsx-viec-can-lam'
import { donSeTre } from '@/lib/lsx-don-tre'
import { isPoStatus, PO_STATUS_LABEL } from '@/lib/po-status'
import { normalizeSearch } from '@/lib/search-text'
import type { LsxSupplyDetail } from '@/modules/dept/supply/lsx-supply.service'
import { conLai, tongTheoDvt } from './lenh.shared'

/** Giá trị ô lọc "Phụ trách" cho các đơn chưa có người theo. */
export const CHUA_GIAO = '__chua_giao__'

const dem1 = <T>(xs: T[], key: (x: T) => string) => {
  const m = new Map<string, number>()
  for (const x of xs) m.set(key(x), (m.get(key(x)) ?? 0) + 1)
  return m
}

/**
 * State của màn một lệnh: bộ lọc lưới đơn (việc cần làm, trạng thái, NCC, phụ
 * trách, ô tìm) và phần xem sản phẩm. "Việc cần làm", cột "sẽ trễ" và chân lưới
 * đều từ `demViec` — một hàm, một số. Các ô chọn chỉ liệt kê giá trị CÓ trên
 * lệnh này, kèm số đơn, nên chọn xong không bao giờ ra 0 dòng bất ngờ.
 */
export function useLenh(lsx: LsxSupplyDetail, today: string) {
  const moc = lsx.materials_due_at ?? lsx.ship_date
  const con = conLai(moc, today)
  const [viec, setViec] = useState<ViecKey | null>(null)
  const [trangThai, setTrangThai] = useState('')
  const [ncc, setNcc] = useState('')
  const [pt, setPt] = useState('')
  const [q, setQ] = useState('')
  const [moSp, setMoSp] = useState(false)
  const [spXem, setSpXem] = useState<string | null>(null)

  const dem = useMemo(() => demViec(lsx.pos, moc), [lsx.pos, moc])

  const opts = useMemo(() => {
    const tt = [...dem1(lsx.pos, (p) => p.status)].map(([v, n]) => ({
      v,
      n,
      label: isPoStatus(v) ? PO_STATUS_LABEL[v] : v,
    }))
    const nc = [...dem1(lsx.pos, (p) => p.supplier_name)]
      .map(([v, n]) => ({ v, n, label: v }))
      .sort((a, b) => a.label.localeCompare(b.label, 'vi'))
    const ph = [...dem1(lsx.pos, (p) => p.assignee_name ?? CHUA_GIAO)]
      .map(([v, n]) => ({ v, n, label: v === CHUA_GIAO ? 'Chưa giao ai' : v }))
      .sort((a, b) => a.label.localeCompare(b.label, 'vi'))
    return { tt, nc, ph }
  }, [lsx.pos])

  const dons = useMemo(() => {
    const tk = normalizeSearch(q).split(/\s+/).filter(Boolean)
    return lsx.pos.filter(
      (p) =>
        (!viec || dem[viec].ids.has(p.id)) &&
        (!trangThai || p.status === trangThai) &&
        (!ncc || p.supplier_name === ncc) &&
        (!pt || (p.assignee_name ?? CHUA_GIAO) === pt) &&
        tk.every((t) =>
          normalizeSearch(
            `${p.code} ${p.supplier_name} ${p.supplier_doc_no ?? ''} ${p.assignee_name ?? ''}`,
          ).includes(t),
        ),
    )
  }, [lsx.pos, viec, trangThai, ncc, pt, q, dem])

  const veHet = lsx.pos.filter((p) => p.status === 'received').length
  const dangVe = lsx.pos.filter((p) =>
    ['ordered', 'confirmed', 'in_transit', 'partial'].includes(p.status),
  ).length
  const seTre = lsx.pos.filter((p) => donSeTre(p, moc)).length
  const thieuAnh = lsx.products.filter((p) => !p.image_file_id).length

  const coLoc =
    viec !== null || trangThai !== '' || ncc !== '' || pt !== '' || q.trim() !== ''
  const boLoc = () => {
    setViec(null)
    setTrangThai('')
    setNcc('')
    setPt('')
    setQ('')
  }

  return {
    lsx,
    today,
    moc,
    con,
    viec,
    setViec,
    trangThai,
    setTrangThai,
    ncc,
    setNcc,
    pt,
    setPt,
    q,
    setQ,
    moSp,
    setMoSp,
    spXem,
    setSpXem,
    dem,
    opts,
    dons,
    veHet,
    dangVe,
    seTre,
    thieuAnh,
    viecKeys: VIEC_KEYS,
    tongSp: tongTheoDvt(lsx.products),
    coLoc,
    boLoc,
  } as const
}

export type LenhCtx = ReturnType<typeof useLenh>
