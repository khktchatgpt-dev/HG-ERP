'use client'

import { useMemo, useState, useTransition } from 'react'
import { api, apiErrorText } from '@/lib/api'
import { useRouterBao } from '@/lib/tai-trang'
import { coLoi, soDaDoi, type NcrSeverity } from '@/lib/bien-ban-loi'
import { laborHours, parseCrew, productivity } from '@/lib/gio-cong'
import { ghiSanLuongHref } from '@/lib/ghi-href'
import { phieuHref, phieuNgayHref, tenNgan } from '@/lib/phieu-da-ghi'
import { scaleKg } from '@/lib/so-da-ghi'
import {
  dauDoi,
  dauGoc,
  dauProblem,
  doiXoaDong,
  dongDoi,
  dongProblem,
  dsPhieuHref,
  giaoVuong,
  soSau,
  vuotPhaiLam,
  xoaVuong,
  type TpChange,
  type TpDau,
  type TpDauField,
  type TpDong,
  type TpDongField,
  type TpDongGui,
  type TpLine,
} from '@/lib/trang-phieu'
import type { PhieuPayload } from '@/modules/dept/production/phieu.service'

export type TabPhieu = 'dong' | 'lich_su'

/** id ô — id dòng là uuid từ máy chủ nên server / client ra cùng một chuỗi. */
export const oDau = (f: TpDauField) => `tp-dau-${f}`
export const oDong = (lineId: string, f: TpDongField) => `tp-${lineId}-${f}`

const r2 = (n: number) => Math.round(n * 100) / 100

/**
 * State + xử lý của TRANG PHIẾU (bản vẽ 08/12/2026 WufCimq4…, Artboard C). Số đã tính ở
 * máy chủ; hook giữ ô đang gõ (đầu phiếu + dòng) và dòng chờ xoá, so với phiếu bằng
 * `lib/trang-phieu` rồi gửi MỘT lượt "Lưu thay đổi".
 *
 * Ô đang gõ chỉ giữ thứ ĐÃ ĐỤNG (`dauSua`, `drafts`) chứ không chép cả phiếu vào state:
 * sau `router.refresh()` số mới của phiếu tự hiện, không phải đồng bộ lại.
 */
export function usePhieu(p: PhieuPayload) {
  const router = useRouterBao()
  const { doc, lines } = p
  const [tab, setTab] = useState<TabPhieu>('dong')
  const [dauSua, setDauSua] = useState<Partial<TpDau>>({})
  const [drafts, setDrafts] = useState<Record<string, TpDong>>({})
  const [xoa, setXoa] = useState<Set<string>>(() => new Set())
  /** Dòng vừa bấm Xoá lần một — bấm lần nữa mới đánh dấu xoá. */
  const [xoaCho, setXoaCho] = useState<string | null>(null)
  const [xoaPhieuCho, setXoaPhieuCho] = useState(false)
  const [lyDoSua, setLyDoSua] = useState('')
  const [busy, setBusy] = useState(false)
  // Lượt tải lại sau Lưu mất vài giây: giữ cờ chờ tới khi số mới về, khoá ô + nút.
  const [taiLai, startTaiLai] = useTransition()
  const [loi, setLoi] = useState<string | null>(null)
  const [thongBao, setThongBao] = useState<string | null>(null)

  const suaDuoc = p.quyen.sua
  const khoa = busy || taiLai
  const tenTo = (id: string | null) => p.teams.find((t) => t.id === id)?.name ?? ''
  const labelOf = (c: string) => p.defect_labels[c]

  // ── So bản đang gõ với phiếu ──────────────────────────────────────────────
  const dau: TpDau = useMemo(() => ({ ...dauGoc(doc), ...dauSua }), [doc, dauSua])
  const kq = useMemo(() => {
    const d = dauDoi(doc, dau, (id) => p.teams.find((t) => t.id === id)?.name ?? '')
    const edits: TpDongGui[] = []
    const doi: TpChange[] = d.doi.map(({ nhan, truoc, sau }) => ({ nhan, truoc, sau }))
    const doiO = new Set<string>(d.doi.map((x) => oDau(x.field)))
    for (const l of lines) {
      if (xoa.has(l.id)) {
        doi.push(doiXoaDong(l.name, l))
        continue
      }
      const x = dongDoi(l, drafts[l.id], (c) => p.defect_labels[c])
      if (!x.gui) continue
      edits.push(x.gui)
      doi.push(...x.doi)
      if (x.gui.qty !== undefined) doiO.add(oDong(l.id, 'qty'))
      if (x.gui.defect_qty !== undefined) doiO.add(oDong(l.id, 'defect'))
      if (x.gui.rework_qty !== undefined) doiO.add(oDong(l.id, 'rework'))
      if (x.gui.text !== undefined) doiO.add(oDong(l.id, 'text'))
    }
    return { dauGui: d.gui, edits, doi, doiO }
  }, [doc, dau, lines, drafts, xoa, p.teams, p.defect_labels])
  const dirty = kq.doi.length > 0
  const daDoi = (id: string) => kq.doiO.has(id)

  /** Vì sao CHƯA lưu được — câu bấm được, nhảy tới đúng ô. Một câu, lỗi đầu tiên. */
  const chan: { msg: string; id: string | null; lineId?: string } | null = (() => {
    if (!dirty) return null
    if (Object.keys(kq.dauGui).length) {
      const v = dauProblem(dau, p.today)
      if (v) return { msg: v.msg, id: oDau(v.field) }
    }
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]
      if (xoa.has(l.id)) continue
      const v = dongProblem(l, drafts[l.id], labelOf)
      if (v)
        return {
          msg: `dòng ${i + 1} ${v.msg}`,
          id: oDong(l.id, v.field),
          lineId: l.id,
        }
    }
    if (lines.length > 0 && xoa.size >= lines.length)
      return { msg: 'xoá hết dòng là xoá phiếu — dùng nút Xoá phiếu', id: null }
    return null
  })()

  // ── Số bày trên lưới: theo ô đang gõ ─────────────────────────────────────
  const dongXem = (l: TpLine) => {
    const s = soSau(l, drafts[l.id], labelOf)
    const qty = s.qty ?? l.qty
    const kg = qty !== l.qty ? scaleKg(l.kg, l.qty, qty, l.dm_kg) : l.kg
    const done = l.done_ma == null ? null : r2(l.done_ma - l.qty + qty)
    return { s, qty, kg, done, vuot: vuotPhaiLam(l, qty) }
  }
  const tong = useMemo(() => {
    let qty = 0
    let defect = 0
    let rework = 0
    let kg = 0
    let coKg = false
    let n = 0
    const vuot: string[] = []
    for (const l of lines) {
      if (xoa.has(l.id)) continue
      const s = soSau(l, drafts[l.id], (c) => p.defect_labels[c])
      const q = s.qty ?? l.qty
      const k = q !== l.qty ? scaleKg(l.kg, l.qty, q, l.dm_kg) : l.kg
      n++
      qty += q
      defect += s.defect ?? l.defect
      rework += s.rework ?? l.rework
      if (k != null) {
        kg += k
        coKg = true
      }
      // Hai dòng của cùng một chi tiết (ghi thêm, hay máy chia sang dòng lệnh sau) cho
      // cùng một câu vượt — nói một lần.
      const v = vuotPhaiLam(l, q)
      if (v && !vuot.includes(v.text)) vuot.push(v.text)
    }
    return {
      n,
      qty: r2(qty),
      defect: r2(defect),
      rework: r2(rework),
      kg: coKg ? r2(kg) : null,
      vuot,
    }
  }, [lines, drafts, xoa, p.defect_labels])
  const gioCong = laborHours(
    parseCrew({ shift: dau.shift, workers: dau.workers, hours: dau.hours }),
  )
  const nangSuat = tong.kg == null ? null : productivity(tong.kg, gioCong)
  /** Tên SP của phiếu cho chân bảng — một SP thì tên, nhiều thì đếm. */
  const tenSp = (() => {
    const ds = [
      ...new Set(lines.map((l) => l.product_name ?? l.product_code ?? '')),
    ].filter(Boolean)
    return ds.length === 1 ? ds[0] : ds.length > 1 ? `${ds.length} mã hàng` : ''
  })()

  // ── Gõ ───────────────────────────────────────────────────────────────────
  const setDau = (f: TpDauField, v: string) => {
    setThongBao(null)
    setLoi(null)
    setDauSua((x) => ({ ...x, [f]: v }))
  }
  const setO = (id: string, f: TpDongField, v: string) => {
    setThongBao(null)
    setLoi(null)
    setDrafts((ds) => ({ ...ds, [id]: { ...ds[id], [f]: v } }))
  }
  /** Xoá dòng hai nhịp: Xoá → Xoá? → (đánh dấu) → Bỏ xoá. Lưu mới xoá thật. */
  const xinXoa = (id: string) => {
    setThongBao(null)
    setLoi(null)
    if (xoa.has(id)) {
      setXoa((s) => {
        const n = new Set(s)
        n.delete(id)
        return n
      })
      return
    }
    if (xoaCho !== id) {
      setXoaCho(id)
      return
    }
    setXoaCho(null)
    setXoa((s) => new Set(s).add(id))
  }
  const boSua = () => {
    setDauSua({})
    setDrafts({})
    setXoa(new Set())
    setXoaCho(null)
    setLyDoSua('')
    setLoi(null)
  }
  const toiO = (id: string | null) => {
    if (!id) return
    if (tab !== 'dong' && !id.startsWith('tp-dau-')) setTab('dong')
    // Đổi tab xong lưới mới có mặt — chờ một nhịp vẽ rồi mới đưa con trỏ tới.
    setTimeout(() => {
      const el = document.getElementById(id) as HTMLInputElement | null
      el?.scrollIntoView({ block: 'center' })
      el?.focus()
      el?.select?.()
    }, 0)
  }

  // ── Lưu ──────────────────────────────────────────────────────────────────
  const luu = async () => {
    if (khoa || !dirty) return
    if (chan) {
      // Nút Lưu vẫn bấm được: bấm là nhảy tới ô đang chặn (bản vẽ).
      toiO(chan.id)
      return
    }
    setBusy(true)
    setLoi(null)
    setThongBao(null)
    try {
      const n = kq.doi.length
      await api(`/api/dept/production/phieu/${doc.id}`, {
        method: 'PUT',
        body: {
          dau: kq.dauGui,
          edits: kq.edits,
          deletes: [...xoa],
          reason: lyDoSua.trim() || undefined,
        },
      })
      setThongBao(`Đã lưu ${n} thay đổi`)
      // Cùng một transition với lượt tải lại: ô đang gõ chỉ biến mất khi số mới đã về,
      // không nháy về số cũ trong lúc chờ.
      startTaiLai(() => {
        router.refresh()
        setDauSua({})
        setDrafts({})
        setXoa(new Set())
        setXoaCho(null)
        setLyDoSua('')
      })
    } catch (e) {
      setLoi(apiErrorText(e, 'Không lưu được thay đổi'))
    } finally {
      setBusy(false)
    }
  }

  // ── Biên bản lỗi (NCR, 0307) — dời từ Sổ theo ngày ───────────────────────
  const ncrMoi = p.ncr[0] ?? null
  const ncr = ncrMoi
    ? {
        ...ncrMoi,
        doi: ncrMoi.cancelled_at
          ? null
          : soDaDoi(
              ncrMoi.lines,
              lines.map((l) => ({ id: l.id, defect: l.defect, rework: l.rework })),
            ),
      }
    : null
  const ncrHieuLuc = ncr && !ncr.cancelled_at ? ncr : null
  const coLoiDong = lines.some(coLoi)
  const [lap, setLap] = useState<{
    detector: string
    description: string
    severity: NcrSeverity | null
  } | null>(() =>
    // `?lap=1` (lối tắt từ Ghi sản lượng): mở sẵn — chỉ khi phiếu có lỗi và chưa có
    // biên bản còn hiệu lực.
    p.lap_san && coLoiDong && !ncrHieuLuc
      ? { detector: '', description: '', severity: null }
      : null,
  )
  const [huy, setHuy] = useState<{ id: string; reason: string } | null>(null)
  const moLap = () => {
    setHuy(null)
    setLap((x) => (x ? null : { detector: '', description: '', severity: null }))
  }
  const moHuy = (id: string) => {
    setLap(null)
    setHuy((x) => (x?.id === id ? null : { id, reason: '' }))
  }
  const lapNcr = async () => {
    if (!lap || khoa) return
    // Mở thẻ in NGAY trong cú bấm — đợi API xong mới mở thì trình duyệt chặn popup.
    const w = window.open('', '_blank')
    setBusy(true)
    setLoi(null)
    try {
      const res = await api<{ id: string; code: string }>('/api/dept/production/ncr', {
        method: 'POST',
        body: {
          doc_id: doc.id,
          detector: lap.detector.trim() || null,
          description: lap.description.trim() || null,
          severity: lap.severity,
        },
      })
      if (w) w.location.href = `/print/ncr/${res.id}`
      setLap(null)
      setThongBao(
        w
          ? `Đã lập biên bản ${res.code} — trang in mở ở thẻ mới`
          : `Đã lập biên bản ${res.code} — trình duyệt chặn thẻ mới, bấm "In biên bản" để in`,
      )
      startTaiLai(() => router.refresh())
    } catch (e) {
      w?.close()
      setLoi(apiErrorText(e, 'Không lập được biên bản'))
    } finally {
      setBusy(false)
    }
  }
  const huyNcr = async () => {
    if (!huy || khoa || huy.reason.trim().length < 3) return
    setBusy(true)
    setLoi(null)
    try {
      await api(`/api/dept/production/ncr/${huy.id}/huy`, {
        method: 'POST',
        body: { reason: huy.reason.trim() },
      })
      setHuy(null)
      setThongBao('Đã huỷ biên bản — lập lại thì cấp mã mới')
      startTaiLai(() => router.refresh())
    } catch (e) {
      setLoi(apiErrorText(e, 'Không huỷ được biên bản'))
    } finally {
      setBusy(false)
    }
  }
  /** Vì sao chưa lập được biên bản — null = lập được (hoặc không có lỗi để lập). */
  const lapVi = !coLoiDong ? null : dirty ? 'lưu thay đổi trước' : null

  // ── Xoá phiếu ────────────────────────────────────────────────────────────
  const xoaVi = xoaVuong({
    closed: p.closed,
    duocXoa: p.quyen.xoa,
    nguoiGhi: doc.created_by_name ? tenNgan(doc.created_by_name) : null,
    ncr: ncrHieuLuc?.code ?? null,
    giao: giaoVuong(lines),
  })
  const xoaPhieu = async () => {
    if (khoa || xoaVi) return
    if (!xoaPhieuCho) {
      setXoaPhieuCho(true)
      return
    }
    setBusy(true)
    setLoi(null)
    try {
      await api(`/api/dept/production/phieu/${doc.id}`, { method: 'DELETE' })
      router.push(phieuNgayHref(doc.entry_date))
    } catch (e) {
      setXoaPhieuCho(false)
      setLoi(apiErrorText(e, 'Không xoá được phiếu'))
      setBusy(false)
    }
  }

  return {
    p,
    doc,
    lines,
    tab,
    setTab,
    suaDuoc,
    khoa,
    busy,
    taiLai,
    loi,
    thongBao,
    dau,
    setDau,
    drafts,
    setO,
    daDoi,
    xoa,
    xoaCho,
    xinXoa,
    boXoaCho: () => setXoaCho(null),
    dirty,
    doi: kq.doi,
    chan,
    toiO,
    luu,
    boSua,
    lyDoSua,
    setLyDoSua,
    dongXem,
    tong,
    gioCong,
    nangSuat,
    tenSp,
    tenTo,
    labelOf,
    // biên bản lỗi
    ncr,
    ncrHieuLuc,
    coLoiDong,
    lap,
    setLap,
    moLap,
    lapNcr,
    lapVi,
    huy,
    setHuy,
    moHuy,
    huyNcr,
    // xoá phiếu
    xoaVi,
    xoaPhieuCho,
    boXoaPhieuCho: () => setXoaPhieuCho(false),
    xoaPhieu,
    // đường dẫn
    dsHref: dsPhieuHref(doc.entry_date, p.today),
    lsxHref: `/thongke/lsx/${doc.lsx_id}`,
    inHref: `/print/phieu-sx/${doc.id}`,
    ghiThemHref: ghiSanLuongHref({
      date: doc.entry_date,
      today: p.today,
      team: doc.team_id,
      lsx: doc.lsx_id,
      stage: doc.stage,
      shift: doc.shift,
    }),
    /**
     * Dòng ghi thêm có vào CHÍNH phiếu này không (08/12/2026, Bước 5 — luật ở
     * `lib/phieu-cong`). `null` = có; chuỗi = vì sao số ghi thêm sang phiếu riêng.
     * Màn Ghi sản lượng luôn ghi một ca 1–3, nên phiếu chưa ghi ca cũng không nhận.
     */
    ghiThemRieng: doc.nhap_bu
      ? 'Phiếu nhập bù từ Excel không nhận dòng gõ tay — số ghi thêm vào một phiếu riêng của ngày này'
      : doc.shift == null
        ? 'Phiếu chưa ghi ca — chọn ca ở đầu phiếu rồi lưu, không thì số ghi thêm vào một phiếu riêng'
        : null,
    keHref: {
      truoc: p.ke.truoc ? phieuHref(p.ke.truoc) : null,
      sau: p.ke.sau ? phieuHref(p.ke.sau) : null,
    },
  } as const
}

export type PhieuCtx = ReturnType<typeof usePhieu>
