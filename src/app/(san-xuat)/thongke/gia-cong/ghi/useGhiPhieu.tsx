'use client'

import { useMemo, useState } from 'react'
import { api, apiErrorText } from '@/lib/api'
import { useRouterBao } from '@/lib/tai-trang'
import {
  chanPhieu,
  conSauPhieu,
  khoangNoiTiep,
  rutKhoiDiem,
  vuotODiem,
  type CauChan,
  type KieuChuyen,
  type LoaiPhieu,
} from '@/lib/gia-cong-so'
import { tenDiemGon, type PhamVi } from '@/lib/lam-ngoai'
import type { KetQuaGhi } from '@/modules/dept/production/gia-cong.service'
import { fmt, khoangChu, soNhap, type DongSo, type StageLite } from '../gia-cong.shared'

export type Moi = {
  uid: string
  lsx_id: string
  lsx_code: string
  product_code: string
  cluster_name: string | null
  stage_from: string
  stage_to: string
}

/** Một hàng của lưới: phương án có sẵn của điểm, hoặc khoản ngoài phương án. */
export type HangGhi = {
  key: string
  plan_id: string | null
  moi: Moi | null
  lsx_code: string
  product_code: string
  cluster_name: string | null
  stage_from: string
  stage_to: string
  /** Ở điểm hiện tại (0 với khoản mới). */
  con: number
  giao: number
  auto: boolean
}

/** `tra` · `lyDo` = Trả nguyên + lý do (B3, chỉ phiếu nhận). */
type O = {
  qty: string
  defect: string
  signed: string
  tra: string
  lyDo: string
  note: string
}
const O_RONG: O = { qty: '', defect: '', signed: '', tra: '', lyDo: '', note: '' }

export type GhiPhieuProps = {
  today: string
  rows: DongSo[]
  diem: { id: string; label: string; name: string }[]
  stages: StageLite[]
  lenh: { id: string; code: string }[]
  loaiDau: LoaiPhieu
  diemDau: string
}

export function useGhiPhieu(p: GhiPhieuProps) {
  const router = useRouterBao()
  const [loai, setLoaiRaw] = useState<LoaiPhieu>(p.loaiDau)
  const [diem, setDiemRaw] = useState(p.diemDau)
  const [diemDen, setDiemDen] = useState('')
  const [kieu, setKieu] = useState<KieuChuyen>('lam_xong')
  const [ngay, setNgay] = useState(p.today)
  const [nguoi, setNguoi] = useState('')
  const [soGiay, setSoGiay] = useState('')
  const [ghiChu, setGhiChu] = useState('')
  const [o, setO] = useState<Record<string, O>>({})
  const [them, setThem] = useState<Moi[]>([])
  const [hienHet, setHienHet] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)

  const doiUrl = (k: string, v: string) => {
    const u = new URL(window.location.href)
    if (v) u.searchParams.set(k, v)
    else u.searchParams.delete(k)
    window.history.replaceState(null, '', u)
  }
  const setLoai = (v: LoaiPhieu) => {
    setLoaiRaw(v)
    doiUrl('loai', v)
  }
  /** Đổi điểm là đổi cả lưới — số đã gõ cho điểm cũ bỏ đi. */
  const setDiem = (v: string) => {
    setDiemRaw(v)
    setO({})
    setThem([])
    doiUrl('diem', v)
  }

  const cuaDiem = useMemo(
    () =>
      p.rows
        .filter((r) => r.supplier_id === diem)
        .sort(
          (a, b) => b.so.o_diem - a.so.o_diem || a.lsx_code.localeCompare(b.lsx_code),
        ),
    [p.rows, diem],
  )
  // Nhận / chuyển: chỉ bày khoản còn hàng ở điểm (hoặc lệch); "hiện cả" mở phần còn lại.
  const conHang = (r: DongSo) => r.so.o_diem !== 0
  const an = loai === 'giao' ? 0 : cuaDiem.filter((r) => !conHang(r)).length
  const hang: HangGhi[] = [
    ...cuaDiem
      .filter((r) => loai === 'giao' || hienHet || conHang(r))
      .map((r) => ({
        key: r.id,
        plan_id: r.id,
        moi: null,
        lsx_code: r.lsx_code,
        product_code: r.product_code,
        cluster_name: r.cluster_name,
        stage_from: r.stage_from,
        stage_to: r.stage_to,
        con: r.so.o_diem,
        giao: r.so.giao,
        auto: r.auto_created,
      })),
    ...them.map((m) => ({
      key: `moi-${m.uid}`,
      plan_id: null,
      moi: m,
      lsx_code: m.lsx_code,
      product_code: m.product_code,
      cluster_name: m.cluster_name,
      stage_from: m.stage_from,
      stage_to: m.stage_to,
      con: 0,
      giao: 0,
      auto: false,
    })),
  ]

  const tenHang = (h: HangGhi) =>
    `${h.lsx_code} ${h.product_code}${h.cluster_name ? ` · ${h.cluster_name}` : ''}`
  const khoangCua = (h: { stage_from: string; stage_to: string }) =>
    khoangChu(p.stages, h.stage_from, h.stage_to)

  const oCua = (k: string) => o[k] ?? O_RONG
  const go = (k: string, f: keyof O, v: string) =>
    setO((x) => ({ ...x, [k]: { ...(x[k] ?? O_RONG), [f]: v } }))

  const n = (h: HangGhi) => {
    const v = oCua(h.key)
    return {
      qty: soNhap(v.qty),
      defect: soNhap(v.defect),
      signed: v.signed.trim() ? soNhap(v.signed) : null,
      tra: loai === 'nhan' ? soNhap(v.tra) : 0,
    }
  }
  const coSo = (h: HangGhi) => {
    const x = n(h)
    return x.qty > 0 || x.defect > 0 || x.tra > 0 || (x.signed ?? 0) > 0
  }
  const daGo = hang.filter(coSo)

  /** Câu chặn: luật chung + ô gõ sai + chuyển "làm xong" ở công đoạn cuối. */
  const chan: (CauChan & { key?: string; id?: string })[] = [
    ...chanPhieu(
      {
        kind: loai,
        move_kind: loai === 'chuyen' ? kieu : null,
        supplier_id: diem || null,
        to_supplier_id: diemDen || null,
        entry_date: ngay,
        lines: hang.map((h) => {
          const x = n(h)
          return {
            qty: Number.isNaN(x.qty) ? 0 : x.qty,
            defect_qty: Number.isNaN(x.defect) ? 0 : x.defect,
            returned_qty: Number.isNaN(x.tra) ? 0 : x.tra,
            return_reason: oCua(h.key).lyDo || null,
            signed_qty: x.signed === null || Number.isNaN(x.signed) ? null : x.signed,
          }
        }),
      },
      p.today,
    ).map((c) => {
      // Câu chặn trên một dòng (lý do trả) → nhảy thẳng tới ô chọn lý do của dòng đó.
      const h = c.dong != null ? hang[c.dong] : undefined
      return h
        ? {
            ...c,
            cau: `${tenHang(h)}: có Trả nguyên thì chọn lý do`,
            id: `gc-ly-${h.key}`,
          }
        : c
    }),
    ...hang.flatMap((h) => {
      const x = n(h)
      const out: (CauChan & { key: string })[] = []
      if ([x.qty, x.defect, x.tra, x.signed ?? 0].some(Number.isNaN))
        out.push({ o: 'dong', key: h.key, cau: `${tenHang(h)}: số gõ sai` })
      if (
        loai === 'chuyen' &&
        kieu === 'lam_xong' &&
        coSo(h) &&
        !khoangNoiTiep(p.stages, h, 'lam_xong')
      )
        out.push({
          o: 'dong',
          key: h.key,
          cau: `${tenHang(h)}: đã ở công đoạn cuối — chuyển "nguyên trạng" hoặc ghi nhận về`,
        })
      return out
    }),
  ]

  /** Vượt ở điểm — CẢNH BÁO vàng, không chặn (B2-4: giấy của điểm có thể đi trước sổ). */
  const vuot = (h: HangGhi): number => {
    if (loai === 'giao' || !h.plan_id) return 0
    const rut = rutKhoiDiem(loai, n(h))
    return Number.isNaN(rut) ? 0 : vuotODiem(h.con, rut)
  }
  const canhBao = hang.filter((h) => vuot(h) > 0)

  /** Cột "Còn sau phiếu" (UX vòng 1, U2) — chạy theo số gõ; dòng chưa gõ = ở điểm hiện tại. */
  const conSau = (h: HangGhi): number | null =>
    coSo(h) ? conSauPhieu(loai, h.con, n(h)) : h.con
  /** Dải đầu: tổng đang ở điểm (chỉ phần dương) + số khoản còn hàng. */
  const dangODiem = cuaDiem.reduce((a, r) => a + Math.max(0, r.so.o_diem), 0)
  const khoanCon = cuaDiem.filter((r) => r.so.o_diem > 0).length
  /** Tên gọn của điểm đi / đến cho tiêu đề cột chuyển ("Số Anh Cảnh giao"). */
  const tenGon = (id: string) => {
    const x = p.diem.find((y) => y.id === id)
    return x ? tenDiemGon(x.label) : null
  }

  const denCua = (h: HangGhi) =>
    loai === 'chuyen' ? khoangNoiTiep(p.stages, h, kieu) : null

  const tong = daGo.reduce(
    (a, h) => {
      const x = n(h)
      return {
        qty: a.qty + (x.qty || 0),
        defect: a.defect + (x.defect || 0),
        tra: a.tra + (x.tra || 0),
        signed: a.signed + (x.signed ?? 0),
        conSau: a.conSau + (conSau(h) ?? 0),
      }
    },
    { qty: 0, defect: 0, tra: 0, signed: 0, conSau: 0 },
  )

  const luu = async () => {
    if (chan.length || busy) return
    setBusy(true)
    setLoi(null)
    try {
      const r = await api<KetQuaGhi>('/api/dept/production/gia-cong/phieu', {
        method: 'POST',
        body: {
          kind: loai,
          move_kind: loai === 'chuyen' ? kieu : null,
          supplier_id: diem,
          to_supplier_id: loai === 'chuyen' ? diemDen : null,
          entry_date: ngay,
          partner_name: nguoi.trim() || null,
          paper_no: soGiay.trim() || null,
          note: ghiChu.trim() || null,
          lines: daGo.map((h) => {
            const x = n(h)
            return {
              plan_id: h.plan_id,
              moi: h.moi
                ? {
                    lsx_id: h.moi.lsx_id,
                    product_code: h.moi.product_code,
                    cluster_name: h.moi.cluster_name,
                    stage_from: h.moi.stage_from,
                    stage_to: h.moi.stage_to,
                  }
                : null,
              qty: x.qty,
              defect_qty: loai === 'nhan' ? x.defect : 0,
              returned_qty: loai === 'nhan' ? x.tra : 0,
              return_reason:
                loai === 'nhan' && x.tra > 0 ? oCua(h.key).lyDo || null : null,
              signed_qty: loai === 'chuyen' ? x.signed : null,
              note: oCua(h.key).note.trim() || null,
            }
          }),
        },
      })
      router.push(`/thongke/gia-cong?diem=${diem}&ghi=${encodeURIComponent(r.doc_no)}`)
    } catch (e) {
      setLoi(apiErrorText(e))
      setBusy(false)
    }
  }

  // ── Dòng ngoài phương án ──
  const [moLsx, setMoLsx] = useState('')
  const [phamVi, setPhamVi] = useState<PhamVi[] | null>(null)
  const [moMa, setMoMa] = useState('')
  const [moCum, setMoCum] = useState('')
  const [moTu, setMoTu] = useState('')
  const [moDen, setMoDen] = useState('')
  const [moLoi, setMoLoi] = useState<string | null>(null)
  const [moDangTai, setMoDangTai] = useState(false)
  /** Dòng "+ Thêm khoản chưa có phương án…" mở hộp chọn khi bấm (UX vòng 1, U2). */
  const [moMo, setMoMo] = useState(false)
  const chonLsx = async (id: string) => {
    setMoLsx(id)
    setPhamVi(null)
    setMoMa('')
    setMoCum('')
    setMoLoi(null)
    if (!id) return
    setMoDangTai(true)
    try {
      const r = await api<{ pham_vi: PhamVi[] }>(
        `/api/dept/production/gia-cong/pham-vi?lsx=${id}`,
      )
      setPhamVi(r.pham_vi)
    } catch (e) {
      setMoLoi(apiErrorText(e))
    } finally {
      setMoDangTai(false)
    }
  }
  const themDong = () => {
    const l = p.lenh.find((x) => x.id === moLsx)
    if (!l || !moMa || !moTu || !moDen) return setMoLoi('Chọn đủ lệnh, mã, công đoạn')
    const a = p.stages.findIndex((s) => s.code === moTu)
    const b = p.stages.findIndex((s) => s.code === moDen)
    if (b < a) return setMoLoi('Công đoạn "đến" đứng trước "từ"')
    setThem((t) => [
      ...t,
      {
        uid: crypto.randomUUID(),
        lsx_id: l.id,
        lsx_code: l.code,
        product_code: moMa,
        cluster_name: moCum || null,
        stage_from: moTu,
        stage_to: moDen,
      },
    ])
    setMoLoi(null)
    setMoMo(false)
  }
  const boThem = (uid: string) => {
    setThem((t) => t.filter((m) => m.uid !== uid))
    setO((x) => {
      const y = { ...x }
      delete y[`moi-${uid}`]
      return y
    })
  }

  return {
    p,
    loai,
    setLoai,
    diem,
    setDiem,
    diemDen,
    setDiemDen,
    kieu,
    setKieu,
    ngay,
    setNgay,
    nguoi,
    setNguoi,
    soGiay,
    setSoGiay,
    ghiChu,
    setGhiChu,
    hang,
    an,
    hienHet,
    setHienHet,
    oCua,
    go,
    n,
    vuot,
    canhBao,
    conSau,
    dangODiem,
    khoanCon,
    tenGon,
    denCua,
    chan,
    daGo,
    tong,
    busy,
    loi,
    luu,
    tenHang,
    khoangCua,
    fmt,
    moi: {
      mo: moMo,
      setMo: setMoMo,
      lsx: moLsx,
      chonLsx,
      phamVi,
      ma: moMa,
      setMa: (v: string) => {
        setMoMa(v)
        setMoCum('')
      },
      cum: moCum,
      setCum: setMoCum,
      tu: moTu,
      setTu: setMoTu,
      den: moDen,
      setDen: setMoDen,
      loi: moLoi,
      dangTai: moDangTai,
      them: themDong,
      bo: boThem,
    },
  } as const
}

export type GhiCtx = ReturnType<typeof useGhiPhieu>
