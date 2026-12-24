'use client'

import { useMemo, useState } from 'react'
import {
  conPhaiDat,
  demVtl,
  khoaTimVtl,
  khongDauVtl,
  locCua,
  NGUON_HO_SO,
  tienToChung,
  xepVatTu,
  type VtlDong,
  type VtlNgoai,
  type VtlSpTom,
  type VtlVatTu,
} from '@/lib/vat-tu-theo-lenh'
import type { KhungLenh } from '@/modules/dept/supply/khung-lenh.service'
import { ghiUrl, laToKhac, type LenhGon, type Xem } from '../vtl.shared'

/** Khoá tìm của tờ Khung: bỏ dấu; "×" thành "x", phẩy thập phân thành chấm (20x40x0.75). */
const khoaKhung = (s: string) => khongDauVtl(s).replace(/×/g, 'x').replace(/,/g, '.')

export type LenhProps = {
  lenh: LenhGon
  dsLenh: LenhGon[]
  sp: VtlSpTom[]
  dong: VtlDong[]
  vatTu: VtlVatTu[]
  ngoai: VtlNgoai[]
  /** Tổng khung theo quy cách của lệnh (bảng chi tiết của Thống kê) — tờ Khung. */
  khung: KhungLenh
  /** Sắt, nhôm, inox đã đặt cho lệnh, gom theo mã — tờ Khung. */
  donKhung: VtlNgoai[]
  dongKhongSp: number
  capNhat: string
  /** Tờ mở đầu: id sản phẩm, hoặc 'lenh' | 'ngoai' | 'khung'. */
  toDau: string
  xemDau: Xem | null
  /** Người xem được sửa bảng kê mua — chỉ để bày lối "Sửa ở Bảng kê mua" trên dòng. */
  duocSua: boolean
}

/**
 * Số đếm của một nhóm vật tư trên tờ sản phẩm (đếm trên MỌI dòng của nhóm). `hs`: số
 * dòng dựng từ định mức hồ sơ — 0 là nhóm của bảng kê mua, bằng `n` là nhóm của hồ sơ.
 */
export type DemNhom = { n: number; phaiDat: number; choVe: number; hs: number }

/**
 * Toàn bộ state + phép lọc của trang THEO DÕI (bản vẽ 5, duyệt 23/12/2026): trang chỉ
 * XEM — số của lệnh (cần · đã đặt · đã về · còn phải đặt). Việc rà và sửa bảng kê nằm ở
 * trang Bảng kê mua (`bang-ke/useBangKe.ts`). Đổi tờ là việc của trình duyệt (không tải
 * lại máy chủ) — như bấm sang sheet khác của file Excel; tờ và ô lọc ghi lên URL.
 */
export function useLenh(p: LenhProps) {
  const [to, setToS] = useState(p.toDau)
  // Tờ sản phẩm mở "Tất cả" (đọc như tờ Excel); tờ Cả lệnh mở "Còn phải đặt" (việc của người mua).
  const [xemSp, setXemSp] = useState<Xem>(
    !laToKhac(p.toDau) && p.xemDau ? p.xemDau : 'tat_ca',
  )
  const [xemLenh, setXemLenh] = useState<Xem>(
    p.toDau === 'lenh' && p.xemDau ? p.xemDau : 'con',
  )
  const [nhom, setNhom] = useState('')
  const [q, setQ] = useState('')
  const [chon, setChon] = useState<string | null>(null)
  const [qNgoai, setQNgoai] = useState('')
  const [qKhung, setQKhung] = useState('')
  /** Quy cách đang bung chi tiết trên tờ Khung. */
  const [moKhung, setMoKhung] = useState<ReadonlySet<string>>(() => new Set())

  const laSp = !laToKhac(to)
  const xem = to === 'lenh' ? xemLenh : xemSp
  const urlXem = (t: string, x: Xem) =>
    t === 'lenh' ? (x !== 'con' ? x : null) : laToKhac(t) || x === 'tat_ca' ? null : x

  const vtBy = useMemo(() => new Map(p.vatTu.map((v) => [v.key, v])), [p.vatTu])
  const tienTo = useMemo(() => tienToChung(p.sp.map((s) => s.ten)), [p.sp])
  const demLenh = useMemo(() => demVtl(p.vatTu), [p.vatTu])
  const spDang = laSp ? (p.sp.find((s) => s.id === to) ?? null) : null
  /** Lệnh có tờ sản phẩm để mở — số cần từ bảng kê mua hoặc định mức hồ sơ. */
  const coTo = useMemo(() => p.sp.some((s) => s.soDong > 0), [p.sp])
  /** Số sản phẩm có dòng lấy số cần từ định mức hồ sơ (loại bảng kê mua chưa lo). */
  const soSpHs = useMemo(() => p.sp.filter((s) => s.soDong > s.soBk).length, [p.sp])

  // ── tờ sản phẩm ──
  const dongSp = useMemo(
    () => (laSp ? p.dong.filter((d) => d.sp_id === to) : []),
    [p.dong, to, laSp],
  )
  const demNhom = useMemo(() => {
    const m = new Map<string, DemNhom>()
    for (const d of dongSp) {
      const v = vtBy.get(d.vt)
      if (!v) continue
      const c = m.get(d.nhom) ?? { n: 0, phaiDat: 0, choVe: 0, hs: 0 }
      c.n += 1
      if (d.nguonLoai === NGUON_HO_SO) c.hs += 1
      if (conPhaiDat(v.tt)) c.phaiDat += 1
      if (v.tt === 'cho_ve') c.choVe += 1
      m.set(d.nhom, c)
    }
    return m
  }, [dongSp, vtBy])
  const locSp = useMemo(() => {
    const tu = khongDauVtl(q.trim())
    const out = new Map<string, VtlDong[]>()
    for (const d of dongSp) {
      const v = vtBy.get(d.vt)
      if (!v) continue
      if (xemSp !== 'tat_ca' && locCua(v.tt) !== xemSp) continue
      if (nhom && d.nhom !== nhom) continue
      if (
        tu &&
        !`${khongDauVtl(`${d.ten} ${d.quyCach ?? ''}`)} ${khoaTimVtl(v)}`.includes(tu)
      )
        continue
      const list = out.get(d.nhom) ?? []
      list.push(d)
      out.set(d.nhom, list)
    }
    return [...out.entries()]
  }, [dongSp, vtBy, xemSp, nhom, q])
  /** Các dòng đang bày trên tờ sản phẩm, theo đúng thứ tự trên lưới. */
  const dongLoc = useMemo(() => locSp.flatMap(([, ds]) => ds), [locSp])

  // ── tờ Cả lệnh ──
  const xep = useMemo(() => [...p.vatTu].sort(xepVatTu), [p.vatTu])
  const locLenh = useMemo(() => {
    const tu = khongDauVtl(q.trim())
    return xep.filter((v) => {
      if (xemLenh !== 'tat_ca' && locCua(v.tt) !== xemLenh) return false
      if (nhom && v.nhom !== nhom) return false
      return !tu || khoaTimVtl(v).includes(tu)
    })
  }, [xep, xemLenh, nhom, q])

  const dsNhom = useMemo(
    () => [...new Set(laSp ? dongSp.map((d) => d.nhom) : p.vatTu.map((v) => v.nhom))],
    [laSp, dongSp, p.vatTu],
  )

  const locNgoai = useMemo(() => {
    const tu = khongDauVtl(qNgoai.trim())
    if (!tu) return p.ngoai
    return p.ngoai.filter((n) =>
      khongDauVtl(`${n.ma ?? ''} ${n.ten} ${n.nhom} ${n.don.join(' ')}`).includes(tu),
    )
  }, [p.ngoai, qNgoai])

  // ── tờ Khung ──
  const spKhung = useMemo(
    () => new Map(p.khung.sps.map((s) => [s.key, s])),
    [p.khung.sps],
  )
  const soQuyCach = useMemo(
    () => p.khung.tong.nhom.reduce((s, n) => s + n.quyCach.length, 0),
    [p.khung.tong.nhom],
  )
  const tuKhung = khoaKhung(qKhung.trim())
  const locKhung = useMemo(() => {
    if (!tuKhung) return p.khung.tong.nhom
    const chuSp = (k: string) => {
      const s = spKhung.get(k)
      return s ? `${s.code} ${s.ten}` : ''
    }
    return p.khung.tong.nhom
      .map((n) => ({
        ...n,
        quyCach: n.quyCach.filter((q) =>
          khoaKhung(
            [
              n.nhan,
              q.quyCach,
              ...q.sp.map(chuSp),
              ...q.chiTiet.map((c) => `${c.ten} ${c.cum ?? ''}`),
            ].join(' '),
          ).includes(tuKhung),
        ),
      }))
      .filter((n) => n.quyCach.length > 0)
  }, [p.khung.tong.nhom, spKhung, tuKhung])
  const locThieu = useMemo(() => {
    if (!tuKhung) return p.khung.tong.thieu
    return p.khung.tong.thieu.filter((t) => {
      const s = spKhung.get(t.sp)
      return khoaKhung(
        `${t.ten} ${t.cum ?? ''} ${s?.code ?? ''} ${s?.ten ?? ''}`,
      ).includes(tuKhung)
    })
  }, [p.khung.tong.thieu, spKhung, tuKhung])
  const locDonKhung = useMemo(() => {
    if (!tuKhung) return p.donKhung
    return p.donKhung.filter((n) =>
      khoaKhung(`${n.ma ?? ''} ${n.ten} ${n.nhom} ${n.don.join(' ')}`).includes(tuKhung),
    )
  }, [p.donKhung, tuKhung])
  const batMoKhung = (k: string) =>
    setMoKhung((cu) => {
      const m = new Set(cu)
      if (m.has(k)) m.delete(k)
      else m.add(k)
      return m
    })

  /** Chỉ bày chi tiết khi dòng đang chọn CÒN trong lưới — lọc ẩn dòng thì ngăn chi tiết đóng theo. */
  const dongChon = laSp && chon ? (dongLoc.find((d) => d.id === chon) ?? null) : null
  const vtChon = laSp
    ? dongChon
      ? (vtBy.get(dongChon.vt) ?? null)
      : null
    : to === 'lenh' && chon
      ? (locLenh.find((v) => v.key === chon) ?? null)
      : null

  const setTo = (t: string) => {
    setToS(t)
    setNhom('')
    setQ('')
    setChon(null)
    ghiUrl({
      sp: laToKhac(t) ? null : t,
      tab: laToKhac(t) ? t : null,
      xem: urlXem(t, t === 'lenh' ? xemLenh : xemSp),
    })
  }
  const setXem = (x: Xem) => {
    if (to === 'lenh') setXemLenh(x)
    else setXemSp(x)
    ghiUrl({ xem: urlXem(to, x) })
  }

  return {
    ...p,
    to,
    setTo,
    laSp,
    spDang,
    coTo,
    soSpHs,
    tienTo,
    xem,
    setXem,
    nhom,
    setNhom,
    q,
    setQ,
    chon,
    setChon,
    dongChon,
    vtChon,
    vtBy,
    demLenh,
    demNhom,
    dsNhom,
    dongSp,
    locSp,
    dongLoc,
    locLenh,
    qNgoai,
    setQNgoai,
    locNgoai,
    qKhung,
    setQKhung,
    spKhung,
    soQuyCach,
    locKhung,
    locThieu,
    locDonKhung,
    moKhung,
    batMoKhung,
  } as const
}

export type LenhCtx = ReturnType<typeof useLenh>
