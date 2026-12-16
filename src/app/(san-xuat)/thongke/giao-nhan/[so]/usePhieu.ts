'use client'

import { useMemo, useState, useTransition } from 'react'
import { api, apiErrorText } from '@/lib/api'
import { cumKey, gopDong, nhomCum, raiTheoGiao, type Muc } from '@/lib/pgt-gop'
import { useRouterBao } from '@/lib/tai-trang'
import { tachNhan, vuongNhan, type DongNhan } from '@/lib/pgt-nhan'
import { num } from '../giao-nhan.shared'
import type { PgtDetail } from '@/modules/dept/production/transfer-docs.service'

/**
 * State + xử lý trang CHI TIẾT PHIẾU GIAO (B2, bản vẽ C3CFrTWY… mục C, duyệt
 * 02/12/2026). Tổ nhận gõ SL nhận ngay trên dòng; chênh bắt lý do; Thống kê
 * NHẬN HỘ thì bắt tên người nhận thật (Q2). Huỷ / đảo hỏi lý do tại chỗ.
 */
/** Ô nhận của một mục: Đạt · Lỗi · lý do lỗi · ghi chú (B2, C1–C2 12/12/2026). */
export type NhanO = { received: string; loi: string; ly_do: string; reason: string }
export type Chan = { msg: string; o: string }
export const oNhan = (id: string) => `pn-${id}`
export const oGiao = (id: string) => `pg-g-${id}`
/** Id ô theo loại vướng của lib/pgt-nhan. */
const oVuong = (id: string, o: 'dat' | 'loi' | 'ly_do' | 'ghi_chu') =>
  o === 'dat' ? oNhan(id) : o === 'ghi_chu' ? `${oNhan(id)}-ld` : `${oNhan(id)}-${o}`

/**
 * Rải Đạt + Lỗi gõ ở MỤC xuống dòng thật (mỗi đợt một dòng): Đạt lấp theo số
 * giao từng dòng, Lỗi lấp phần còn trống; dư dồn dòng cuối (thừa).
 */
function raiNhan(parts: { id: string; qty: number }[], dat: number, loi: number) {
  const d = raiTheoGiao(parts, dat)
  const l = raiTheoGiao(
    parts.map((x) => ({ id: x.id, qty: Math.max(0, x.qty - (d[x.id] ?? 0)) })),
    loi,
  )
  return { d, l }
}

export function usePhieu(p: PgtDetail) {
  const router = useRouterBao()
  const [nhap, setNhap] = useState<Record<string, NhanO>>({})
  const [nguoiNhan, setNguoiNhan] = useState(p.receiver_name ?? p.to_head ?? '')
  const [hoi, setHoi] = useState<{ kind: 'huy' | 'dao'; reason: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [taiLai, startTaiLai] = useTransition()
  const [loi, setLoi] = useState<string | null>(null)
  const [thongBao, setThongBao] = useState<string | null>(null)
  /** Vừa xác nhận nhận ở lượt này → dải kết quả (dòng chênh · phiếu kế tiếp). */
  const [vuaNhan, setVuaNhan] = useState(false)
  /** Tab dưới đầu phiếu: dòng hàng | dòng chênh (B2). */
  const [tab, setTab] = useState<'hang' | 'chenh'>('hang')
  const ban = busy || taiLai
  /** Một dòng mỗi chi tiết / cụm — đợt xuất không bày (03/12/2026). */
  const muc = useMemo(() => gopDong(p.lines), [p.lines])
  /**
   * SỬA SỐ GIAO (03/12/2026, chủ dự án: "giao gì, bao nhiêu là Thống kê quyết").
   * Chỉ khi phiếu còn chờ nhận. Về 0 = bỏ dòng khỏi phiếu; bắt lý do.
   */
  const [suaGiao, setSuaGiao] = useState<{
    so: Record<string, string>
    reason: string
  } | null>(null)
  const batSua = () => {
    setHoi(null)
    setLoi(null)
    setSuaGiao({
      so: Object.fromEntries(muc.map((l) => [l.id, String(l.qty)])),
      reason: '',
    })
  }
  const doiSo = (id: string, v: string) =>
    setSuaGiao((x) => (x ? { ...x, so: { ...x.so, [id]: v } } : x))
  const doiGiao = suaGiao
    ? muc
        .map((l) => ({ l, q: num(suaGiao.so[l.id]) }))
        .filter(({ l, q }) => Math.abs(q - l.qty) > 0.0005)
    : []
  const amGiao = suaGiao ? muc.find((l) => num(suaGiao.so[l.id]) < 0) : undefined
  const chanSua: Chan | null = !suaGiao
    ? null
    : amGiao
      ? { msg: `${amGiao.name}: SL giao không âm`, o: oGiao(amGiao.id) }
      : doiGiao.length === 0
        ? { msg: 'Chưa đổi số mục nào', o: oGiao(muc[0]?.id ?? '') }
        : muc.every((l) => num(suaGiao.so[l.id]) === 0)
          ? { msg: 'Bỏ hết mọi dòng thì Huỷ phiếu', o: oGiao(muc[0]?.id ?? '') }
          : suaGiao.reason.trim().length < 3
            ? { msg: 'Ghi lý do sửa số giao', o: 'pg-ly-do-sua' }
            : null

  const oCua = (id: string, qty: number): NhanO =>
    nhap[id] ?? { received: String(qty), loi: '', ly_do: '', reason: '' }
  const sua = (id: string, qty: number, patch: Partial<NhanO>) => {
    setNhap((n) => ({ ...n, [id]: { ...oCua(id, qty), ...patch } }))
    setLoi(null)
  }
  type MucL = Muc<PgtDetail['lines'][number]>
  /** ĐẠT của mục: đang gõ (chờ nhận) hoặc đã ghi. */
  const nhanSo = (l: MucL) =>
    p.status === 'da_giao' ? num(oCua(l.id, l.qty).received) : (l.received_qty ?? 0)
  const loiSo = (l: MucL) =>
    p.status === 'da_giao'
      ? num(oCua(l.id, l.qty).loi)
      : l.parts.reduce((a, x) => a + (x.defect_qty ?? 0), 0)
  /** Thiếu / Thừa tự tính (C1) — không ai gõ. */
  const tach = (l: MucL) => tachNhan({ qty: l.qty, dat: nhanSo(l), loi: loiSo(l) })
  /** Mục có chênh (Lỗi / Thiếu / Thừa) — giữ tên cũ cho cụm, dải trạng thái. */
  const chenh = (l: MucL) => {
    const t = tach(l)
    return loiSo(l) > 0 ? -loiSo(l) : t.thua > 0 ? t.thua : -t.thieu
  }
  const dongNhan = (l: MucL): DongNhan => {
    const o = oCua(l.id, l.qty)
    return {
      id: l.id,
      name: l.name,
      qty: l.qty,
      dat: num(o.received),
      loi: num(o.loi),
      ly_do_loi: o.ly_do || null,
      ghi_chu: o.reason.trim() || null,
    }
  }
  const vuong = p.can.nhan ? vuongNhan(muc.map(dongNhan)) : []
  const chan: Chan | null = !p.can.nhan
    ? null
    : vuong[0]
      ? { msg: vuong[0].msg, o: oVuong(vuong[0].id, vuong[0].o) }
      : p.se_nhan_ho && !nguoiNhan.trim()
        ? { msg: 'Nhận hộ tổ nhận — ghi tên người nhận hàng', o: 'pn-nguoi' }
        : null
  /** Ô nào đang vướng (tô đỏ đúng ô thanh chốt chỉ tới). */
  const oVuongSet = new Set(vuong.map((v) => oVuong(v.id, v.o)))
  /**
   * NHẬN THEO CỤM (04/12/2026): chi tiết gom dưới dòng cụm, mặc định GẬP.
   * Cụm mở khi người dùng bấm, khi có chi tiết lệch, hoặc khi đang sửa số giao.
   */
  const nhom = useMemo(() => nhomCum(muc), [muc])
  /** Người dùng bấm ▸/▾ thì cú bấm thắng mặc định (lệch = mở). */
  const [mo, setMo] = useState<Map<string, boolean>>(new Map())
  const chenhCum = (ms: typeof muc) => ms.filter((m) => chenh(m) !== 0).length
  const moCum = (key: string, ms: typeof muc) =>
    suaGiao != null || (mo.get(key) ?? chenhCum(ms) > 0)
  const batCum = (key: string, ms: typeof muc) =>
    setMo((x) => new Map(x).set(key, !(x.get(key) ?? chenhCum(ms) > 0)))
  /** Cả cụm về "nhận đủ": bỏ số đã gõ của mọi chi tiết trong cụm. */
  const nhanDuCum = (ms: typeof muc) => {
    const ids = new Set(ms.map((m) => m.id))
    setNhap((n) => Object.fromEntries(Object.entries(n).filter(([k]) => !ids.has(k))))
    setLoi(null)
  }
  const diToi = (o: string) => {
    // Ô nằm trong cụm đang gập → mở cụm trước rồi mới focus.
    const id = o.replace(/^pn-|^pg-g-/, '').replace(/-(ld|loi|ly_do)$/, '')
    const m = muc.find((x) => x.id === id)
    if (m) setMo((x) => new Map(x).set(cumKey(m), true))
    setTimeout(() => {
      const el = document.getElementById(o)
      el?.focus()
      el?.scrollIntoView({ block: 'nearest' })
    })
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
    void goi(
      'Đã xác nhận nhận',
      {
        action: 'nhan',
        receiver_name: nguoiNhan.trim() || null,
        // Số nhận gõ ở MỤC → rải xuống dòng thật (mỗi đợt một dòng), lý do chênh
        // ghi vào dòng nào lệch.
        lines: muc.flatMap((m) => {
          const o = oCua(m.id, m.qty)
          const { d, l: rl } = raiNhan(m.parts, num(o.received), num(o.loi))
          return m.parts.map((l) => ({
            transfer_id: l.id,
            received_qty: d[l.id] ?? 0,
            defect_qty: rl[l.id] ?? 0,
            defect_reason: (rl[l.id] ?? 0) > 0 ? o.ly_do || null : null,
            diff_reason: o.reason.trim() || null,
          }))
        }),
      },
      () => {
        setNhap({})
        setVuaNhan(true)
        startTaiLai(() => router.refresh())
      },
    )
  }
  const luuSua = () => {
    if (!suaGiao) return
    if (chanSua) return diToi(chanSua.o)
    void goi(
      'Đã sửa số giao',
      {
        action: 'sua',
        reason: suaGiao.reason.trim(),
        lines: doiGiao.flatMap(({ l, q }) => {
          const rai = raiTheoGiao(l.parts, q)
          return l.parts
            .filter((x) => Math.abs(rai[x.id] - x.qty) > 0.0005)
            .map((x) => ({ transfer_id: x.id, qty: rai[x.id] }))
        }),
      },
      (r) => {
        setSuaGiao(null)
        setNhap({})
        setThongBao(`Đã sửa số giao ${r.doc_no} — ${doiGiao.length} mục`)
        startTaiLai(() => router.refresh())
      },
    )
  }
  const huy = () =>
    hoi && void goi('Đã huỷ', { action: 'huy', reason: hoi.reason.trim() })
  const dao = () =>
    hoi &&
    void goi('Đã lập phiếu đảo', { action: 'dao', reason: hoi.reason.trim() }, (r) =>
      router.push(`/thongke/giao-nhan/${encodeURIComponent(r.doc_no)}`),
    )

  const tongGiao = muc.reduce((a, l) => a + l.qty, 0)
  const tongNhan = muc.reduce((a, l) => a + nhanSo(l), 0)
  const tongLoi = muc.reduce((a, l) => a + loiSo(l), 0)
  const tongThieu = muc.reduce((a, l) => a + tach(l).thieu, 0)
  const tongThua = muc.reduce((a, l) => a + tach(l).thua, 0)
  /** Một đơn vị thì cộng được; trộn chi tiết + cụm thì chân bảng không cộng (luật B6). */
  const motDv = new Set(muc.map((l) => l.unit)).size === 1

  return {
    p,
    muc,
    nhom,
    moCum,
    batCum,
    chenhCum,
    nhanDuCum,
    oCua,
    sua,
    nhanSo,
    loiSo,
    tach,
    chenh,
    oVuongSet,
    vuaNhan,
    setVuaNhan,
    tab,
    setTab,
    tongLoi,
    tongThieu,
    tongThua,
    nguoiNhan,
    setNguoiNhan,
    hoi,
    setHoi,
    chan,
    diToi,
    xacNhan,
    huy,
    dao,
    suaGiao,
    setSuaGiao,
    batSua,
    doiSo,
    doiGiao,
    chanSua,
    luuSua,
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
