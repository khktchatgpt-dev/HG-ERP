'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { api, apiErrorText } from '@/lib/api'
import { useLocalPref } from '@/lib/use-local-pref'
import {
  COT_TRONG,
  demViec,
  locDs,
  phamViDs,
  TAB_DS,
  thuTuDs,
  VIEC_DS,
  type BoLocDs,
  type CotTrong,
  type TabDs,
  type ViecDs,
} from '@/lib/nhan-su/danh-sach'
import type { LuoiNhanVien } from '@/modules/dept/hr/cham-cong/ho-so-nv.service'
import type { DongMaChuaGhep } from '@/lib/cham-cong/ma-chua-ghep'
import { useSuaBang } from './useSuaBang'

export type TrangDs = {
  nv: LuoiNhanVien
  sua: boolean
  homNay: string
  /** Mở thẳng tab "Mã máy chưa ghép" (?xem=ma-may — đích chuyển hướng của trang Mã trên máy cũ). */
  xemMa?: boolean
}

/** Tab "Mã máy chưa ghép": tải riêng sau khi danh sách hiện (đọc lượt 45 ngày cả công ty). */
export type MaTai = { trangThai: 'dang' | 'xong' | 'loi'; ds: DongMaChuaGhep[] }

/** Tập đang lọc (sessionStorage) — trang hồ sơ đọc để ‹ › đi đúng thứ tự người xem đang thấy. */
export const KHOA_TAP = 'hr-nv-tap'
/** Bộ lọc nhớ trong PHIÊN: quay lại từ hồ sơ thì giữ nguyên; tab mới thì về "Đang làm". */
const KHOA_LOC = 'hr-nv-ds'
/** Bộ cột + nhóm là thói quen của người xem — nhớ lâu (localStorage). */
const KHOA_XEM = 'hr-nv-xem'

export type BoCot = 'ds_cnv' | 'giay_to' | 'lien_he' | 'cong_viec'
const BO_COT: BoCot[] = ['ds_cnv', 'giay_to', 'lien_he', 'cong_viec']
type Xem = { cot: BoCot; nhom: boolean }

const LOC_MAC_DINH: BoLocDs = {
  tab: 'dang_lam',
  viec: null,
  tim: '',
  to: '',
  trong: null,
}
const XEM_MAC_DINH: Xem = { cot: 'ds_cnv', nhom: true }

function docLoc(s: string): BoLocDs {
  try {
    const v = { ...LOC_MAC_DINH, ...(JSON.parse(s) as Partial<BoLocDs>) }
    // Giá trị lạ (bản cũ, sửa tay) thì về mặc định, không để bảng rỗng không lý do.
    return {
      tab: TAB_DS.some((t) => t.id === v.tab) ? v.tab : 'dang_lam',
      viec: VIEC_DS.some((x) => x.id === v.viec) ? v.viec : null,
      tim: typeof v.tim === 'string' ? v.tim : '',
      to: typeof v.to === 'string' ? v.to : '',
      trong: v.trong && v.trong in COT_TRONG ? v.trong : null,
    }
  } catch {
    return LOC_MAC_DINH
  }
}
function docXem(s: string): Xem {
  try {
    const v = { ...XEM_MAC_DINH, ...(JSON.parse(s) as Partial<Xem>) }
    return {
      cot: BO_COT.includes(v.cot) ? v.cot : 'ds_cnv',
      nhom: v.nhom !== false,
    }
  } catch {
    return XEM_MAC_DINH
  }
}

/** Câu báo tại chỗ ở thanh trạng thái (thay toast — màn không dùng kit). */
type Bao = { ok: boolean; text: string } | null

/**
 * State + thao tác của danh sách. Ô đếm, tab, chân đếm trống và lưới cùng đếm bằng hàm ở
 * `lib/nhan-su/danh-sach` — số trên ô là số dòng bấm vào sẽ thấy.
 */
export function useNhanVienDs(h: TrangDs) {
  const router = useRouter()
  const [chon, setChon] = useState<Set<string>>(new Set())
  const [locRaw, ghiLoc] = useLocalPref(KHOA_LOC, JSON.stringify(LOC_MAC_DINH), 'session')
  const loc = useMemo(() => docLoc(locRaw), [locRaw])
  // Đổi lọc thì bỏ chọn: dòng đã chọn có thể không còn hiện, "đổi tổ cho 3 người" sẽ đánh lừa.
  const doiLoc = (p: Partial<BoLocDs>) => {
    ghiLoc(JSON.stringify({ ...loc, ...p }))
    setChon(new Set())
  }
  const [xemRaw, ghiXem] = useLocalPref(KHOA_XEM, JSON.stringify(XEM_MAC_DINH))
  const xem = useMemo(() => docXem(xemRaw), [xemRaw])
  // Người không có quyền riêng tư không có bộ cột Giấy tờ, Liên hệ.
  const cot: BoCot =
    !h.nv.rieng && (xem.cot === 'giay_to' || xem.cot === 'lien_he') ? 'ds_cnv' : xem.cot
  const [, ghiTap] = useLocalPref(KHOA_TAP, '[]', 'session')
  const [dong, setDong] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [bao, setBao] = useState<Bao>(null)
  const [moTuyen, setMoTuyen] = useState(false)
  const [moNap, setMoNap] = useState(false)
  /** Mở hộp Tuyển vào điền sẵn từ một mã chưa ghép ("Lập hồ sơ mới từ mã này"). */
  const [tuyenTuMa, setTuyenTuMa] = useState<DongMaChuaGhep | null>(null)
  const [xemMa, setXemMaState] = useState(!!h.xemMa)
  const [ma, setMa] = useState<MaTai>({ trangThai: 'dang', ds: [] })
  const [lanTai, setLanTai] = useState(0)

  useEffect(() => {
    let bo = false
    api<DongMaChuaGhep[]>('/api/dept/hr/cham-cong/nhan-vien/ma-chua-ghep').then(
      (ds) => !bo && setMa({ trangThai: 'xong', ds }),
      () => !bo && setMa((x) => ({ ...x, trangThai: 'loi' })),
    )
    return () => {
      bo = true
    }
  }, [lanTai])

  /** Đổi tab mã máy ↔ danh sách: ghi URL để gửi link / F5 vẫn đúng tab. State PHẢI null (Next). */
  function setXemMa(on: boolean) {
    setXemMaState(on)
    const u = new URL(window.location.href)
    if (on) u.searchParams.set('xem', 'ma-may')
    else u.searchParams.delete('xem')
    window.history.replaceState(null, '', u)
  }

  /** Ghép một mã vào nhân viên; người "không chấm công" chuyển luôn sang quẹt máy. */
  async function ghepMa(m: DongMaChuaGhep, nvId: string, ten: string) {
    if (busy) return false
    setBusy(true)
    try {
      await api('/api/dept/hr/cham-cong/ma-may/ghep', {
        method: 'POST',
        body: { device_user_id: m.id, employee_id: nvId, quet_may: true },
      })
      setBao({ ok: true, text: `Đã ghép mã ${m.may} ${m.ma} vào ${ten}` })
      setMa((x) => ({ ...x, ds: x.ds.filter((y) => y.id !== m.id) }))
      router.refresh()
      return true
    } catch (e) {
      setBao({ ok: false, text: `Chưa ghép được ${m.ma}: ${apiErrorText(e)}` })
      return false
    } finally {
      setBusy(false)
    }
  }

  const all = h.nv.ds
  const demTab = useMemo(
    () =>
      Object.fromEntries(
        TAB_DS.map((t) => [t.id, phamViDs(all, { ...loc, tab: t.id }).length]),
      ) as Record<TabDs, number>,
    [all, loc],
  )
  const pham = useMemo(() => phamViDs(all, loc), [all, loc])
  const dem = useMemo(() => demViec(pham, h.homNay), [pham, h.homNay])
  const ds = useMemo(
    () => thuTuDs(locDs(all, loc, h.homNay), xem.nhom),
    [all, loc, h.homNay, xem.nhom],
  )
  const sb = useSuaBang(all, ds, setBao)

  function moHoSo(code: string) {
    // Đang sửa trên bảng: bấm dòng là để gõ, không rời trang.
    if (sb.dangSua) return
    ghiTap(JSON.stringify(ds.map((n) => n.code)))
    router.push(`/hr/nhan-vien/${encodeURIComponent(code)}`)
  }

  function batChon(id: string) {
    setChon((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }

  async function hangLoat(v: { shift_id?: string; team?: string }, ten: string) {
    setBusy(true)
    try {
      await api('/api/dept/hr/cham-cong/nhan-vien/hang-loat', {
        method: 'POST',
        body: { ids: [...chon], ...v },
      })
      setBao({ ok: true, text: `Đã đổi ${ten} cho ${chon.size} người` })
      setChon(new Set())
      router.refresh()
      return true
    } catch (e) {
      setBao({ ok: false, text: `Chưa đổi được ${ten}: ${apiErrorText(e)}` })
      return false
    } finally {
      setBusy(false)
    }
  }

  return {
    h,
    loc,
    setTab: (tab: TabDs) => doiLoc({ tab, viec: tab === 'da_nghi' ? null : loc.viec }),
    // Bấm lại ô đang chọn = bỏ chọn.
    setViec: (v: ViecDs) => doiLoc({ viec: loc.viec === v ? null : v }),
    setTim: (tim: string) => doiLoc({ tim }),
    setTo: (to: string) => doiLoc({ to }),
    setTrong: (trong: CotTrong | null) => doiLoc({ trong }),
    boLoc: (k: keyof BoLocDs) => doiLoc({ [k]: LOC_MAC_DINH[k] }),
    cot,
    setCot: (c: BoCot) => ghiXem(JSON.stringify({ ...xem, cot: c })),
    nhom: xem.nhom,
    setNhom: (nhom: boolean) => ghiXem(JSON.stringify({ ...xem, nhom })),
    demTab,
    dem,
    ds,
    chon,
    batChon,
    chonHet: (on: boolean) => setChon(on ? new Set(ds.map((n) => n.id)) : new Set()),
    boChon: () => setChon(new Set()),
    dong,
    batDong: (k: string) =>
      setDong((s) => {
        const n = new Set(s)
        if (n.has(k)) n.delete(k)
        else n.add(k)
        return n
      }),
    busy,
    bao,
    setBao,
    hangLoat,
    moHoSo,
    sb,
    moTuyen,
    moNap,
    setMoNap,
    setMoTuyen: (on: boolean) => {
      setMoTuyen(on)
      if (!on) {
        // Tuyển từ mã xong thì mã đó đã có chủ — tải lại tab.
        if (tuyenTuMa) setLanTai((n) => n + 1)
        setTuyenTuMa(null)
      }
    },
    tuyenTuMa,
    tuyenTu: (m: DongMaChuaGhep) => {
      setTuyenTuMa(m)
      setMoTuyen(true)
    },
    xemMa,
    setXemMa,
    ma,
    taiLaiMa: () => {
      setMa((x) => ({ ...x, trangThai: 'dang' }))
      setLanTai((n) => n + 1)
    },
    ghepMa,
  } as const
}

export type DsCtx = ReturnType<typeof useNhanVienDs>
