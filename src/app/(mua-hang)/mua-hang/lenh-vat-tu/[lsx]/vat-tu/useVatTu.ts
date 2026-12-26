'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import {
  cheDoCua,
  chuXep,
  demDongVe,
  dongVeCua,
  ghiCheDoNho,
  hangBay,
  hangVeBay,
  xemCuaCheDo,
  xepHieuLuc,
  xepKe,
  type CheDo,
  type CotXep,
  type LocHen,
  type Xep,
} from '@/lib/che-do-vat-tu'
import type { ToiHenLai } from '@/lib/hen-lai-don'
import {
  CHUA_AI,
  CHUA_AI_LABEL,
  demNguoiMua,
  demNguoiMuaVe,
  kqTheoNguoiMua,
  locNguoiMuaVe,
  nguoiTrenDon,
  tenGoiNguoiMua,
  type NguoiDem,
} from '@/lib/nguoi-mua-vat-tu'
import { demNhomSp, tongQuanVtl, type DemNhom } from '@/lib/tong-quan-vat-tu'
import {
  datThemVtl,
  demHang,
  duongDatThem,
  hangCaLenh,
  hangCuaSp,
  LOC_TRONG,
  locHang,
  type HangVt,
} from '@/lib/vat-tu-san-pham'
import {
  khongDauVtl,
  tenTabVtl,
  type VtlDong,
  type VtlNgoai,
  type VtlSpTom,
  type VtlVatTu,
  type VtlViec,
} from '@/lib/vat-tu-theo-lenh'
import { ghiUrl, laToKhac, type LenhGon, type LocUrl, type Xem } from '../../vtl.shared'
import { useHenLai } from './hen-lai'
import { useKhongDatNhieu } from './khong-dat-nhieu'
import { useGanMa } from './useGanMa'

export type VatTuProps = {
  lenh: LenhGon
  sp: VtlSpTom[]
  dong: VtlDong[]
  vatTu: VtlVatTu[]
  ngoai: VtlNgoai[]
  capNhat: string
  /** Ngày hôm nay (giờ Việt Nam, yyyy-mm-dd) — máy chủ truyền, trình duyệt không đọc đồng hồ. */
  homNay: string
  /** Đang mở: id sản phẩm, hoặc 'lenh' | 'ngoai'. */
  toDau: string
  xemDau: Xem | null
  /** Việc trong ô Còn phải đặt (`?viec=`) — máy chủ chỉ truyền khi `xemDau === 'con'`. */
  viecDau: VtlViec | null
  nhomDau: string | null
  qDau: string
  treDau: boolean
  /** Mở chế độ xem Hàng về (`?che=ve`, hoặc chế độ đã nhớ khi địa chỉ trần). */
  veDau: boolean
  /** Lọc phụ của Hàng về (`?hen=`): đơn trễ hẹn / đơn chưa ghi hẹn. */
  henDau: LocHen
  /** Cột đang xếp (`?xep=`); null = thứ tự mặc định của chế độ. */
  xepDau: Xep | null
  /** Người xem soạn được đơn mua — mới có ô chọn dòng, nút Đặt thêm và nút Gắn mã. */
  duocSua: boolean
  /** Đã đặt cho lệnh theo id mã — ô tra mã của dải Gắn mã xếp các mã này lên trước. */
  datTheoMa: Record<string, number>
  /** Phần của một người mua (`?mua=`): id người, hoặc `chua_ai`; null = mọi người. */
  muaDau: string | null
  /** Ô "Tồn kho đủ bù" (`?bu=1`) — máy chủ chỉ truyền khi mở chế độ Cần đặt. */
  duBuDau: boolean
  /** Người đang xem — để nói trước đơn nào họ ghi hẹn lại được (bản rà 8 bước 5). */
  toi: ToiHenLai
}

/** Vật tư vừa mở sang trang chi tiết — quay lại thì dòng đó được tô và cuộn vào tầm nhìn. */
const KHOA_VUA = (lsx: string) => `vtl-vua:${lsx}`
const khongNghe = () => () => {}
export function ghiVuaMo(lsx: string, key: string) {
  try {
    window.sessionStorage.setItem(KHOA_VUA(lsx), key)
  } catch {
    // Trình duyệt chặn sessionStorage: chỉ mất phần tô dòng, không mất việc.
  }
}
/**
 * Bỏ dấu "vật tư vừa mở" — màn Tổng quan gọi lúc mở, để lần sau vào màn Vật tư từ Tổng
 * quan lưới đứng ở đầu chứ không cuộn tới dòng xem từ lượt trước.
 */
export function xoaVuaMo(lsx: string) {
  try {
    window.sessionStorage.removeItem(KHOA_VUA(lsx))
  } catch {
    // Như trên: không có sessionStorage thì không có gì để xoá.
  }
}

function docVuaMo(lsx: string): string | null {
  try {
    return window.sessionStorage.getItem(KHOA_VUA(lsx))
  } catch {
    return null
  }
}

/**
 * Toàn bộ state của màn VẬT TƯ (bản vẽ 7 màn ②, duyệt 25/12/2026). Màn XEM, CHỌN dòng
 * để đặt thêm, và GẮN MÃ cho hàng chưa có mã (bản rà 8 bước 2 — `useGanMa`). Đổi sản phẩm, đổi ô lọc là việc của trình duyệt (không tải lại máy
 * chủ); mọi thứ đang lọc ghi lên URL — trang một vật tư mang nguyên bộ đó theo, nên
 * "trước / sau" ở đó và lối quay về đều đúng tập đang xem.
 *
 * Hàng, số trên ô lọc, phép lọc đều lấy từ `lib/vat-tu-san-pham` — cùng hàm với trang
 * một vật tư, cùng số với màn Tổng quan.
 *
 * CHẾ ĐỘ XEM (bản rà 8 bước 3 — `lib/che-do-vat-tu`): Cần đặt · Gắn mã · Hàng về · Tất cả.
 * Không có state "chế độ": ba chế độ vật tư là ô tình trạng `xem`, Hàng về là cờ `ve`. Thứ
 * tự hàng (mặc định của chế độ, hay cột người dùng bấm) cũng tính ở lib — trang một vật tư
 * dùng lại để nút trước / sau đi đúng thứ tự đang bày.
 */
export function useVatTu(p: VatTuProps) {
  const [to, setToS] = useState(p.toDau)
  const [xem, setXemS] = useState<Xem>(p.xemDau ?? 'tat_ca')
  const [viecS, setViecS] = useState<VtlViec | null>(p.viecDau)
  /** Việc chỉ có nghĩa trong ô Còn phải đặt — ở ô khác coi như không lọc. */
  const viec = xem === 'con' ? viecS : null
  const [nhom, setNhomS] = useState(p.nhomDau ?? '')
  const [q, setQS] = useState(p.qDau)
  const [tre, setTreS] = useState(p.treDau)
  const [ve, setVeS] = useState(p.veDau)
  const [henLoc, setHenLocS] = useState<LocHen>(p.henDau)
  const [xep, setXepS] = useState<Xep | null>(p.xepDau)
  const [mua, setMuaS] = useState<string | null>(p.muaDau)
  const [duBuS, setDuBuS] = useState(p.duBuDau)
  const cheDo = cheDoCua(xem, ve)
  /** "Tồn kho đủ bù" chỉ có nghĩa ở chế độ Cần đặt — chế độ khác coi như không lọc. */
  const duBu = cheDo === 'dat' && duBuS
  const [tick, setTick] = useState<ReadonlySet<string>>(new Set())
  /** Hàng đang được BÀN PHÍM trỏ tới (id hàng trên lưới) — bản rà 8 bước 8. */
  const [phim, setPhim] = useState<string | null>(null)
  const [qNgoai, setQNgoai] = useState('')
  const vua = useSyncExternalStore(
    khongNghe,
    () => docVuaMo(p.lenh.id),
    () => null,
  )

  const laSp = !laToKhac(to)
  const spDang = laSp ? (p.sp.find((s) => s.id === to) ?? null) : null
  const gm = useGanMa({
    vatTu: p.vatTu,
    dong: p.dong,
    spDang: laSp ? to : null,
    duocSua: p.duocSua,
  })
  /** Lệnh có sản phẩm nào có số cần — không thì chỉ còn danh sách đơn đã đặt. */
  const coTo = useMemo(() => p.sp.some((s) => s.soDong > 0), [p.sp])
  const tenGon = useMemo(
    () =>
      tenTabVtl(
        p.sp.map((s) => s.ten),
        40,
      ),
    [p.sp],
  )
  /**
   * PHẦN CỦA MỘT NGƯỜI MUA (bản rà 8 bước 4): lọc ở gốc, trước mọi phép đếm — số trên
   * chế độ, ô lọc, hàng nhóm và chân lưới đều là số của người đang chọn. Không chọn ai
   * thì là nguyên dữ liệu của lệnh.
   */
  const cua = useMemo(
    () => kqTheoNguoiMua({ sp: p.sp, dong: p.dong, vatTu: p.vatTu }, mua),
    [p.sp, p.dong, p.vatTu, mua],
  )
  const vtBy = useMemo(() => new Map(cua.vatTu.map((v) => [v.key, v])), [cua.vatTu])

  // ── hàng của lưới: tờ sản phẩm = mỗi dòng bảng kê một hàng; Cả lệnh = mỗi vật tư một hàng ──
  /** Hàng của tờ đang xem, MỌI người mua — gốc của ô chọn Người mua và của dòng Hàng về. */
  const hangGoc = useMemo<HangVt[]>(
    () =>
      to === 'lenh'
        ? hangCaLenh({ vatTu: p.vatTu })
        : laSp
          ? hangCuaSp({ dong: p.dong, vatTu: p.vatTu }, to)
          : [],
    [to, laSp, p.dong, p.vatTu],
  )
  const hang = useMemo<HangVt[]>(
    () =>
      !mua ? hangGoc : to === 'lenh' ? hangCaLenh(cua) : laSp ? hangCuaSp(cua, to) : [],
    [to, laSp, mua, cua, hangGoc],
  )
  const dem = useMemo(() => demHang(hang, p.homNay), [hang, p.homNay])
  /** Hàng vật tư đang bày (ba chế độ vật tư): đã lọc và đã xếp. */
  const bay = useMemo(
    () => hangBay(hang, { xem, viec, nhom, q, tre, duBu }, xep, p.homNay),
    [hang, xem, viec, nhom, q, tre, duBu, xep, p.homNay],
  )
  const loc = bay.hang
  /**
   * Số của ô "Trễ hẹn" (chỉ có ở chế độ Tất cả): vật tư trễ hẹn TRONG ô tình trạng đang
   * chọn — bấm ô là ra đúng số đó; như mọi ô đếm khác, không tính nhóm và ô tìm.
   */
  const soTre = useMemo(
    () =>
      xem === 'tat_ca'
        ? dem.tre
        : locHang(hang, { ...LOC_TRONG, xem, tre: true }, p.homNay).length,
    [hang, xem, dem.tre, p.homNay],
  )
  /**
   * Dòng của chế độ Hàng về trên tờ đang xem, và số của nó — chưa áp lọc phụ. Lọc người
   * mua ở đây theo người phụ trách ĐƠN của dòng (đơn của ai người đó đôn), nên dựng từ
   * hàng của mọi người rồi mới lọc.
   */
  const dongVeGoc = useMemo(() => dongVeCua(hangGoc, p.homNay), [hangGoc, p.homNay])
  const dongVe = useMemo(() => locNguoiMuaVe(dongVeGoc, mua), [dongVeGoc, mua])
  /**
   * Lựa chọn của ô "Người mua" trên thứ đang xem: số hàng vật tư (Hàng về: số dòng) của
   * từng người, cộng "Chưa ai" bằng tổng. Người đang chọn mà ở đây không có hàng nào vẫn
   * có mặt với số 0 — không thì ô chọn mất giá trị đang chọn.
   */
  const dsMua = useMemo<NguoiDem[]>(() => {
    const ds = ve ? demNguoiMuaVe(dongVeGoc) : demNguoiMua(hangGoc)
    if (!mua || ds.some((x) => x.khoa === mua)) return ds
    const ten =
      mua === CHUA_AI
        ? CHUA_AI_LABEL
        : (nguoiTrenDon(p.vatTu).find((n) => n.id === mua)?.ten ?? 'Người đang chọn')
    return [...ds, { khoa: mua, ten, n: 0 }]
  }, [ve, dongVeGoc, hangGoc, mua, p.vatTu])
  /** Tên gọi ngắn cho cột "Mua" của các lưới. */
  const tenGoi = useMemo(() => tenGoiNguoiMua(nguoiTrenDon(p.vatTu)), [p.vatTu])
  const demVe = useMemo(() => demDongVe(dongVe), [dongVe])
  const veBay = useMemo(
    () => hangVeBay(dongVe, { nhom, q, hen: henLoc }, xep),
    [dongVe, nhom, q, henLoc, xep],
  )
  /** Cột đang xếp của chế độ đang xem (kể cả thứ tự mặc định) — để vẽ mũi tên tiêu đề. */
  const xepDang = ve ? xepHieuLuc(xep, 've') : bay.xep
  // Nhớ chế độ ĐANG DÙNG, kể cả khi tới từ một liên kết — lần mở trần sau ra đúng chế độ này.
  useEffect(() => {
    if (to !== 'ngoai') ghiCheDoNho(cheDo)
  }, [cheDo, to])
  /** Hàng đang bày, gom theo nhóm — giữ thứ tự của `loc`. */
  const nhomLoc = useMemo(() => {
    const m = new Map<string, HangVt[]>()
    for (const h of loc) {
      const ds = m.get(h.nhom)
      if (ds) ds.push(h)
      else m.set(h.nhom, [h])
    }
    return [...m.entries()]
  }, [loc])
  const dsNhom = useMemo(() => [...new Set(hang.map((h) => h.nhom))], [hang])
  /**
   * DÒNG bảng kê mua chưa có mã của thứ đang xem (sản phẩm, hay cả lệnh) — số của ô lọc
   * "Chưa có mã" ở trang Bảng kê mua, nơi gắn mã. `sp`: sản phẩm để mở trang đó.
   */
  const dongChuaMa = useMemo(() => {
    const ds = tongQuanVtl(cua).dongChuaMa
    if (to === 'lenh') return { n: ds.tong, sp: ds.sp[0]?.id ?? null }
    const cuaSp = ds.sp.find((x) => x.id === to)
    return { n: cuaSp?.n ?? 0, sp: cuaSp ? to : null }
  }, [to, cua])
  /** Số của từng nhóm — đúng hàm màn Tổng quan dùng cho ô (sản phẩm × nhóm). */
  const demNhom = useMemo<ReadonlyMap<string, DemNhom>>(
    () =>
      to === 'lenh'
        ? new Map(Object.entries(tongQuanVtl(cua).lenh.o))
        : demNhomSp(
            cua.dong.filter((d) => d.sp_id === to),
            vtBy,
          ),
    [to, cua, vtBy],
  )

  // ── chọn dòng để đặt thêm: chỉ tính dòng ĐANG BÀY, mỗi vật tư một lần ──
  const chon = useMemo(() => {
    const out: VtlVatTu[] = []
    const co = new Set<string>()
    for (const h of loc) {
      if (!tick.has(h.v.key) || co.has(h.v.key)) continue
      co.add(h.v.key)
      out.push(h.v)
    }
    return out
  }, [loc, tick])
  const datDuoc = useMemo(() => chon.filter((v) => datThemVtl(v).duoc), [chon])
  const khongDat = useMemo(
    () =>
      chon.flatMap((v) => {
        const d = datThemVtl(v)
        return d.duoc ? [] : [{ v, lyDo: d.lyDo }]
      }),
    [chon],
  )
  const duongDat = useMemo(() => duongDatThem(p.lenh.id, datDuoc), [p.lenh.id, datDuoc])
  /** id các hàng theo ĐÚNG thứ tự đang bày trên lưới — đường đi của phím ↑ ↓. */
  const idBay = useMemo(
    () =>
      ve
        ? veBay.dong.map((r) => r.id)
        : (bay.phang ? loc : nhomLoc.flatMap(([, ds]) => ds)).map((h) => h.id),
    [ve, veBay, bay.phang, loc, nhomLoc],
  )
  /** Vật tư của một hàng trên lưới (theo id hàng) — Enter mở trang của nó, Space tick nó. */
  const vatTuCuaHang = (id: string): VtlVatTu | null =>
    ve
      ? (veBay.dong.find((r) => r.id === id)?.v ?? null)
      : (loc.find((h) => h.id === id)?.v ?? null)
  const boTick = () => setTick(new Set())
  const hl = useHenLai({ lsxId: p.lenh.id, homNay: p.homNay, toi: p.toi })
  const kdn = useKhongDatNhieu({ lsxId: p.lenh.id, chon, boTick })

  /**
   * Bộ lọc đang xem, viết thành tham số URL (rỗng thì bỏ). Chế độ luôn được NÓI RÕ trên
   * địa chỉ (`xem`, kể cả `tat_ca`; hay `che=ve`) — tải lại, quay về từ trang một vật tư
   * hay gửi địa chỉ cho người khác đều ra đúng chế độ này, không phụ thuộc chế độ đã nhớ.
   */
  const locUrl: LocUrl = {
    sp: laSp ? to : null,
    tab: laSp ? null : to,
    che: ve ? 've' : null,
    xem: ve ? null : xem,
    viec: ve ? null : viec,
    nhom: nhom || null,
    q: q.trim() || null,
    tre: !ve && tre ? true : null,
    hen: ve && henLoc !== 'tat_ca' ? henLoc : null,
    xep: chuXep(xep),
    mua,
    bu: duBu ? true : null,
  }

  const setTo = (t: string) => {
    setToS(t)
    setNhomS('')
    setQS('')
    setTreS(false)
    setHenLocS('tat_ca')
    setTick(new Set())
    // Sang tờ khác thì dải gắn mã (và câu báo lượt vừa gắn) của tờ cũ đóng lại.
    gm.dongLai()
    gm.dongXong()
    const ngoai = t === 'ngoai'
    ghiUrl({
      sp: laToKhac(t) ? null : t,
      tab: laToKhac(t) ? t : null,
      che: !ngoai && ve ? 've' : null,
      xem: ngoai || ve ? null : xem,
      viec: ngoai || ve ? null : viec,
      nhom: null,
      q: null,
      tre: null,
      hen: null,
      xep: ngoai ? null : chuXep(xep),
      mua: ngoai ? null : mua,
      bu: !ngoai && duBu ? '1' : null,
    })
  }
  /**
   * Đổi CHẾ ĐỘ XEM: giữ phạm vi đang xem (nhóm, ô tìm), bỏ lọc phụ và cột xếp của chế độ
   * cũ — mỗi chế độ có lọc phụ và thứ tự mặc định của riêng nó.
   */
  const setCheDo = (c: CheDo) => {
    const x = xemCuaCheDo(c)
    setVeS(c === 've')
    setXemS(x)
    setViecS(null)
    setTreS(false)
    setHenLocS('tat_ca')
    setXepS(null)
    setDuBuS(false)
    setTick(new Set())
    gm.dongLai()
    ghiUrl({
      che: c === 've' ? 've' : null,
      xem: c === 've' ? null : x,
      viec: null,
      tre: null,
      hen: null,
      xep: null,
      bu: null,
    })
  }
  /** Đổi người mua: phạm vi đổi nên bỏ dòng đã chọn; chế độ và lọc phụ giữ nguyên. */
  const setMua = (m: string | null) => {
    setMuaS(m)
    setTick(new Set())
    gm.dongLai()
    ghiUrl({ mua: m })
  }
  const setDuBu = (b: boolean) => {
    setDuBuS(b)
    ghiUrl({ bu: b ? '1' : null })
  }
  /** Ô tình trạng trong chế độ Tất cả (và nút "xem tất cả" của lưới rỗng). */
  const setXem = (x: Xem) => {
    setVeS(false)
    setXemS(x)
    // Đổi ô là bỏ việc đang lọc: quay lại ô Còn phải đặt thì thấy trọn ô.
    setViecS(null)
    setDuBuS(false)
    ghiUrl({ che: null, hen: null, xem: x, viec: null, bu: null })
  }
  const setHenLoc = (h: LocHen) => {
    setHenLocS(h)
    ghiUrl({ hen: h === 'tat_ca' ? null : h })
  }
  /** Bấm tiêu đề cột: chiều đầu → chiều đảo → về thứ tự mặc định của chế độ. */
  const bamXep = (cot: CotXep) => {
    const moi = xepKe(xep, cot, cheDo)
    setXepS(moi)
    ghiUrl({ xep: chuXep(moi) })
  }
  const setViec = (k: VtlViec | null) => {
    setViecS(k)
    ghiUrl({ viec: k })
  }
  const setNhom = (n: string) => {
    setNhomS(n)
    ghiUrl({ nhom: n || null })
  }
  const setQ = (s: string) => {
    setQS(s)
    ghiUrl({ q: s.trim() || null })
  }
  const setTre = (b: boolean) => {
    setTreS(b)
    ghiUrl({ tre: b ? '1' : null })
  }
  /** Bỏ mọi lọc phụ, GIỮ chế độ đang xem. */
  const boLoc = () => {
    const x = xemCuaCheDo(cheDo)
    setXemS(x)
    setViecS(null)
    setNhomS('')
    setQS('')
    setTreS(false)
    setHenLocS('tat_ca')
    setDuBuS(false)
    ghiUrl({
      xem: ve ? null : x,
      viec: null,
      nhom: null,
      q: null,
      tre: null,
      hen: null,
      bu: null,
    })
  }

  const doiTick = (key: string) =>
    setTick((cu) => {
      const moi = new Set(cu)
      if (moi.has(key)) moi.delete(key)
      else moi.add(key)
      return moi
    })
  /** Ô chọn ở tiêu đề: chọn / bỏ mọi dòng đang bày. */
  const tickTatCa = () =>
    setTick((cu) => {
      const hien = loc.map((h) => h.v.key)
      const du = hien.length > 0 && hien.every((k) => cu.has(k))
      const moi = new Set(cu)
      for (const k of hien) {
        if (du) moi.delete(k)
        else moi.add(k)
      }
      return moi
    })

  const locNgoai = useMemo(() => {
    const tu = khongDauVtl(qNgoai.trim())
    if (!tu) return p.ngoai
    return p.ngoai.filter((n) =>
      khongDauVtl(`${n.ma ?? ''} ${n.ten} ${n.nhom} ${n.don.join(' ')}`).includes(tu),
    )
  }, [p.ngoai, qNgoai])

  return {
    ...p,
    to,
    setTo,
    laSp,
    spDang,
    coTo,
    tenGon,
    cheDo,
    setCheDo,
    xem,
    setXem,
    viec,
    setViec,
    henLoc,
    setHenLoc,
    xepDang,
    bamXep,
    phang: bay.phang,
    dongVe,
    demVe,
    veBay,
    dongChuaMa,
    nhom,
    setNhom,
    q,
    setQ,
    tre,
    setTre,
    soTre,
    mua,
    setMua,
    dsMua,
    tenGoi,
    duBu,
    setDuBu,
    /** Sản phẩm với số đếm của người mua đang chọn — cho ô chọn sản phẩm. */
    spCua: cua.sp,
    boLoc,
    hang,
    dem,
    loc,
    nhomLoc,
    dsNhom,
    demNhom,
    tick,
    doiTick,
    tickTatCa,
    boTick,
    chon,
    datDuoc,
    khongDat,
    duongDat,
    locUrl,
    vua,
    phim,
    setPhim,
    /** Hàng của vật tư vừa xem — phím ↑ ↓ đi tiếp từ đây khi chưa trỏ hàng nào. */
    phimDau: vua ? (idBay.find((id) => vatTuCuaHang(id)?.key === vua) ?? null) : null,
    idBay,
    vatTuCuaHang,
    hl,
    kdn,
    gm,
    qNgoai,
    setQNgoai,
    locNgoai,
  } as const
}

export type VatTuCtx = ReturnType<typeof useVatTu>
