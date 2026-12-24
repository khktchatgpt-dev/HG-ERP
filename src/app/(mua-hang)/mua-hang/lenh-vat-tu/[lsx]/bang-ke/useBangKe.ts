'use client'

import { useMemo, useState, useTransition } from 'react'
import { useToast } from '@/components/ui/Toast'
import { api, ApiError, apiErrorText } from '@/lib/api'
import {
  apTruongXem,
  cauXoaDong,
  chanDvtRieng,
  chanTrung,
  chuRa,
  demRa,
  docODong,
  dongRaKe,
  dongTrung,
  khongSoViTrongSo,
  locTruong,
  maCuaNhap,
  oCoChu,
  oQuyDoi,
  oRong,
  oTuTruong,
  soanDoiMa,
  soanDoiTruong,
  thuocRa,
  TRUONG_CHUNG,
  TRUONG_RONG,
  TRUONG_TINH,
  truongCua,
  type ChanO,
  type LichSuDong,
  type LuuDongBody,
  type ODong,
  type OKey,
  type RaLoc,
  type ThemDongBody,
  type TraMaKq,
  type XoaDongBody,
} from '@/lib/bang-ke-mua-sua'
import { chuanHoaO, docSo } from '@/lib/so-o-luoi'
import { loaiCuaNhom, loaiHoSoLo, nhomDeThem } from '@/lib/vat-tu-lenh-ho-so'
import { useRouterBao } from '@/lib/tai-trang'
import {
  dongXemVtl,
  khoaTimVtl,
  khongDauVtl,
  tenGonVtl,
  tienToChung,
  xemTruocVtl,
  type VtlCanRa,
  type VtlDong,
  type VtlSpTom,
  type VtlVatTu,
} from '@/lib/vat-tu-theo-lenh'
import { ghiUrl, TO_HOI } from '../../vtl.shared'

export type BangKeProps = {
  lenh: { id: string; code: string }
  sp: VtlSpTom[]
  dong: VtlDong[]
  /** Vật tư mức lệnh — phép tính "số cần của lệnh" và câu cần hỏi của từng dòng. */
  vatTu: VtlVatTu[]
  canRa: VtlCanRa[]
  /** Tờ mở đầu: id sản phẩm, hoặc `TO_HOI`. */
  toDau: string
  /** Dòng mở sẵn (tới từ liên kết "Sửa ở Bảng kê mua" của trang Theo dõi). */
  dongDau: string | null
  raDau: RaLoc | null
  /** Người xem được sửa bảng kê mua (người soạn được đơn mua của Cung ứng). */
  duocSua: boolean
  /** Người xem được cập nhật một loại của bảng kê vào định mức hồ sơ sản phẩm. */
  duocVeHoSo: boolean
  /** Lịch sử sửa theo id dòng bảng kê; null = không đọc được nhật ký. */
  lichSu: Record<string, LichSuDong[]> | null
  /** Đã đặt cho lệnh theo id mã vật tư — ô tra mã xếp các mã này lên trước. */
  datTheoMa: Record<string, number>
}

/** Số đếm của một nhóm vật tư trên tờ sản phẩm (đếm trên MỌI dòng của nhóm). */
export type DemNhom = { n: number; chuaRa: number }

/** Bản nháp của ngăn sửa — sống tới khi Lưu / Huỷ, hoặc tới khi dòng có bản mới. */
export type NhapSua = {
  id: string
  phienBan: string
  /** Mã gắn thêm: tra từ danh mục, hoặc mã máy gợi ý được chọn. */
  them: TraMaKq[]
  /** id mã gỡ khỏi dòng. */
  bo: string[]
  /** Áp cùng lượt đổi mã cho dòng của các sản phẩm khác dùng chung vật tư. */
  apChung: boolean
  /** Lưu xong thì dòng là đã rà (tick sẵn). */
  daRa: boolean
  /** Chữ đang gõ ở các ô của dòng bảng kê: tên, quy cách, định mức, đơn vị, quy đổi… */
  o: ODong
}

/** Bản nháp của ngăn THÊM VẬT TƯ (bước 3) — sống tới khi Lưu / Huỷ. */
export type NhapThem = {
  /** Sản phẩm (tờ) nhận dòng mới. */
  sp: string
  nhom: string
  o: ODong
  /** Mã gắn cho dòng mới. */
  ma: TraMaKq[]
  /** Lưu xong thì dòng là đã rà (tick sẵn). */
  daRa: boolean
}

/** `id` của câu báo thuộc ngăn Thêm vật tư (ngăn này chưa có dòng nào để mang id). */
export const BAO_THEM = 'them'

/** Câu báo ngay dưới thanh của ngăn: lỗi máy chủ, hoặc lý do chưa làm được. */
export type BaoNgan = {
  id: string
  chu: string
  kieu: 'chan' | 'nhe'
  /** Dòng đã có bản mới trên máy chủ — bày nút tải lại. */
  taiLai?: boolean
}

const nhapMoi = (d: VtlDong): NhapSua => ({
  id: d.id,
  phienBan: d.phienBan,
  them: [],
  bo: [],
  apChung: true,
  daRa: true,
  o: oTuTruong(truongCua(d)),
})

/**
 * Toàn bộ state + phép lọc + việc ghi của trang BẢNG KÊ MUA (bản vẽ 5, duyệt 23/12/2026).
 * Đổi tờ sản phẩm là việc của trình duyệt (không tải lại máy chủ); tờ, ô lọc và dòng
 * đang mở ghi lên URL. Sửa bảng kê (gắn mã, sửa định mức / đơn vị / quy đổi / không so,
 * đã rà), thêm vật tư và xoá dòng (bước 3) ghi qua API rồi tải lại dữ liệu của trang.
 */
export function useBangKe(p: BangKeProps) {
  const router = useRouterBao()
  const toast = useToast()
  const [to, setToS] = useState(p.toDau)
  /** Tờ sản phẩm mở gần nhất — bấm lại nút "Cần hỏi" thì quay về đó. */
  const [spCuoi, setSpCuoi] = useState(
    p.toDau !== TO_HOI
      ? p.toDau
      : ((p.sp.find((s) => s.soDong > 0) ?? p.sp[0])?.id ?? ''),
  )
  const [raLoc, setRaLocS] = useState<RaLoc | ''>(p.raDau ?? '')
  const [nhom, setNhomS] = useState('')
  const [q, setQS] = useState('')
  const [chon, setChonS] = useState<string | null>(p.dongDau)
  // ── ngăn sửa ──
  const [sua, setSua] = useState<string | null>(null)
  const [nhap, setNhap] = useState<NhapSua | null>(null)
  const [bao, setBao] = useState<BaoNgan | null>(null)
  // ── thêm vật tư, xoá dòng (bước 3) ──
  const [them, setThem] = useState<NhapThem | null>(null)
  /** Loại vật tư đang mở ngăn "Cập nhật vào hồ sơ" (`ngan-ho-so.tsx`). */
  const [veHoSo, setVeHoSo] = useState<string | null>(null)
  /** Dòng đang được hỏi lại "Xoá … khỏi bảng kê?" — một câu rồi mới xoá (Q7). */
  const [hoiXoa, setHoiXoa] = useState<string | null>(null)
  /** Ô đang gõ dở: câu chặn của chính ô đó chờ tới lúc rời ô mới hiện (không nháy theo phím). */
  const [dangGo, setDangGo] = useState<OKey | null>(null)
  const [dangGhi, setDangGhi] = useState(false)
  const [dangTai, taiDuLieu] = useTransition()

  const laSp = to !== TO_HOI
  const vtBy = useMemo(() => new Map(p.vatTu.map((v) => [v.key, v])), [p.vatTu])
  const dongBy = useMemo(() => new Map(p.dong.map((d) => [d.id, d])), [p.dong])
  const tienTo = useMemo(() => tienToChung(p.sp.map((s) => s.ten)), [p.sp])
  const spDang = laSp ? (p.sp.find((s) => s.id === to) ?? null) : null

  const dongSp = useMemo(
    () => (laSp ? p.dong.filter((d) => d.sp_id === to) : []),
    [p.dong, to, laSp],
  )
  const demNhom = useMemo(() => {
    const m = new Map<string, DemNhom>()
    for (const d of dongSp) {
      const c = m.get(d.nhom) ?? { n: 0, chuaRa: 0 }
      c.n += 1
      if (!d.daRa) c.chuaRa += 1
      m.set(d.nhom, c)
    }
    return m
  }, [dongSp])
  /** Số trên các ô lọc — cùng vị từ `thuocRa` với phép lọc bên dưới. */
  const demRaSp = useMemo(() => demRa(dongSp), [dongSp])
  const locSp = useMemo(() => {
    const tu = khongDauVtl(q.trim())
    const out = new Map<string, VtlDong[]>()
    for (const d of dongSp) {
      if (raLoc && !thuocRa(d, raLoc)) continue
      if (nhom && d.nhom !== nhom) continue
      if (tu) {
        const v = vtBy.get(d.vt)
        const khoa = khongDauVtl(
          [d.ten, d.quyCach ?? '', ...d.ma.map((m) => `${m.code} ${m.ten}`)].join(' '),
        )
        if (!`${khoa} ${v ? khoaTimVtl(v) : ''}`.includes(tu)) continue
      }
      const list = out.get(d.nhom) ?? []
      list.push(d)
      out.set(d.nhom, list)
    }
    return [...out.entries()]
  }, [dongSp, vtBy, raLoc, nhom, q])
  /** Các dòng đang bày, theo đúng thứ tự trên lưới. */
  const dongLoc = useMemo(() => locSp.flatMap(([, ds]) => ds), [locSp])
  const dsNhom = useMemo(() => [...new Set(dongSp.map((d) => d.nhom))], [dongSp])
  /**
   * Nhóm để chọn khi thêm vật tư: nhóm của sản phẩm này, rồi nhóm của sản phẩm khác, rồi
   * nhãn chuẩn của loại cả lệnh chưa có — sản phẩm chưa có dòng nào vẫn có nhóm để chọn.
   */
  const dsNhomThem = useMemo(
    () =>
      nhomDeThem(
        dsNhom,
        p.dong.map((d) => d.nhom),
      ),
    [dsNhom, p.dong],
  )

  /**
   * Loại mà định mức hồ sơ của sản phẩm đang lo (bảng kê chưa có dòng nào) — bảng kê
   * không mở các loại này: mỗi loại vật tư của sản phẩm chỉ một nguồn số cần.
   */
  const hsLo = useMemo(
    () => loaiHoSoLo(spDang?.hsLoai, dsNhom),
    [spDang?.hsLoai, dsNhom],
  )
  /** Nhóm bị khoá trong ô chọn của ngăn Thêm vật tư — cùng luật `chanLapLoai` của máy chủ. */
  const nhomKhoa = useMemo(
    () => new Set(dsNhomThem.filter((x) => hsLo.includes(loaiCuaNhom(x)))),
    [dsNhomThem, hsLo],
  )

  /** Chỉ bày ngăn khi dòng đang chọn CÒN trong lưới — lọc ẩn dòng thì ngăn đóng theo. */
  const dongChon = laSp && chon ? (dongLoc.find((d) => d.id === chon) ?? null) : null
  const vtChon = dongChon ? (vtBy.get(dongChon.vt) ?? null) : null

  // ── ngăn sửa của dòng đang chọn ──
  const dangSua = p.duocSua && !!dongChon && sua === dongChon.id
  /** Bản nháp đang dùng: dòng có bản mới (phiên bản khác) thì bắt đầu lại từ trống. */
  const nhapDang: NhapSua | null =
    dangSua && dongChon
      ? nhap && nhap.id === dongChon.id && nhap.phienBan === dongChon.phienBan
        ? nhap
        : nhapMoi(dongChon)
      : null
  const doiMa =
    nhapDang && dongChon
      ? soanDoiMa({ truoc: dongChon.ma, them: nhapDang.them, bo: nhapDang.bo })
      : null
  // ── các ô của dòng bảng kê: đọc chữ đang gõ → trường muốn ghi + chỗ còn vướng ──
  const truoc = nhapDang && dongChon ? truongCua(dongChon) : null
  /** Mã của dòng theo bản nháp — danh sách trên màn và ô quy đổi đọc cùng một nguồn. */
  const maNhap =
    nhapDang && dongChon
      ? maCuaNhap(dongChon.ma, nhapDang.them, nhapDang.bo, p.datTheoMa)
      : []
  const oQd = nhapDang && truoc ? oQuyDoi(truoc, maNhap, nhapDang.o.dvt) : null
  const doc = nhapDang && truoc ? docODong(nhapDang.o, truoc, oQd) : null
  const doiTruong = doc && truoc ? soanDoiTruong(truoc, doc.sau) : null
  /** Dòng của sản phẩm khác (hoặc dòng khác) gom chung vật tư với dòng đang sửa. */
  const dongKhac =
    vtChon && dongChon
      ? vtChon.phepTinh.map((x) => x.need_id).filter((id) => id !== dongChon.id)
      : []
  /** Phần trường thuộc về VẬT TƯ của lượt đổi — ô tick áp sang các dòng `dongKhac`. */
  const truongChung = doiTruong ? locTruong(doiTruong.doi, TRUONG_CHUNG) : {}
  const chanDvt =
    nhapDang && doiTruong && !nhapDang.apChung
      ? chanDvtRieng(
          doiTruong.doi.dvt,
          dongKhac.map((id) => dongBy.get(id)?.dvt ?? ''),
        )
      : null
  /** Mọi chỗ còn vướng của bản nháp; còn vướng thì chưa lưu được. */
  const chan: ChanO[] = [...(doc?.chan ?? []), ...(chanDvt ? [chanDvt] : [])]
  /** Câu chặn đang bày dưới thanh của ngăn. */
  const chanBay = chan.find((c) => c.o !== dangGo) ?? null
  /**
   * Bản xem trước của vật tư theo bản nháp — chỉ khi lượt đổi làm đổi số cần (định mức,
   * đơn vị, quy đổi, không so).
   */
  const xemTruoc = (() => {
    if (!vtChon || !dongChon || !nhapDang || !doiTruong) return null
    if (Object.keys(locTruong(doiTruong.doi, TRUONG_TINH)).length === 0) return null
    const ds = vtChon.phepTinh.map((x) => {
      const d = dongBy.get(x.need_id)
      if (!d) return null
      const goc = dongXemVtl(d)
      if (d.id === dongChon.id) return apTruongXem(goc, doiTruong.doi)
      return nhapDang.apChung ? apTruongXem(goc, truongChung) : goc
    })
    return ds.every((d) => d != null) ? xemTruocVtl(vtChon, ds) : null
  })()
  const suaDo =
    !!nhapDang &&
    ((doiMa?.chu.length ?? 0) > 0 ||
      (doiTruong?.chu.length ?? 0) > 0 ||
      chan.length > 0 ||
      !nhapDang.daRa)

  // ── ngăn Thêm vật tư (bước 3): cùng luật đọc ô với ngăn sửa, "bản đang lưu" là dòng trống ──
  const themDang = p.duocSua && laSp && them && them.sp === to ? them : null
  const maThem = themDang ? maCuaNhap([], themDang.ma, [], p.datTheoMa) : []
  /** Chưa gõ ĐVT thì chưa có gì để quy đổi — tránh dòng "1 Con = 1 ?". */
  const oQdThem =
    themDang && themDang.o.dvt.trim()
      ? oQuyDoi(TRUONG_RONG, maThem, themDang.o.dvt)
      : null
  const docThem = themDang ? docODong(themDang.o, TRUONG_RONG, oQdThem) : null
  /** Dòng đã có của sản phẩm trùng tên + quy cách với dòng sắp thêm. */
  const trungThem = docThem
    ? dongTrung(dongSp, docThem.sau.ten, docThem.sau.quyCach)
    : null
  const chanThem: ChanO[] = docThem
    ? [...docThem.chan, ...(trungThem ? [chanTrung(trungThem)] : [])]
    : []
  const chanThemBay = chanThem.find((c) => c.o !== dangGo) ?? null
  const themDo = !!themDang && (oCoChu(themDang.o) || themDang.ma.length > 0)
  /** Đang có bản nháp chưa lưu (sửa một dòng, hoặc thêm vật tư) — rời đi phải hỏi. */
  const nhapDo = suaDo || themDo
  /** Đang ghi, hoặc đang chờ dữ liệu mới về — nút sửa tạm nghỉ để không ghi trên bản cũ. */
  const ban = dangGhi || dangTai
  /** Dòng chưa rà kế tiếp trên lưới — đích của nút "Đã rà, sang dòng kế". */
  const dongKe = dongChon ? dongRaKe(dongLoc, dongChon.id) : null
  /** Câu hỏi lại của dòng đang chờ xoá: xoá gì, số cần của lệnh đổi ra sao. */
  const cauXoa =
    dongChon && vtChon && spDang && hoiXoa === dongChon.id
      ? cauXoaDong({
          ten: dongChon.ten,
          sp: tenGonVtl(spDang.ten, tienTo),
          canSp: dongChon.canSp,
          dvt: dongChon.dvt,
          coSo: vtChon.can != null,
          // Dòng cuối cùng của vật tư: đơn đã đặt không còn dòng bảng kê nào để tựa.
          donMatDong: vtChon.phepTinh.length === 1 ? vtChon.lanDat : 0,
        })
      : null

  /** Đang sửa / thêm dở mà định rời đi: giữ lại và nói vì sao — không âm thầm bỏ bản nháp. */
  const giuNhap = (): boolean => {
    if (themDo) {
      setBao({
        id: BAO_THEM,
        chu: 'Vật tư đang thêm chưa lưu: bấm Lưu hoặc Huỷ trước khi sang chỗ khác.',
        kieu: 'nhe',
      })
      return true
    }
    if (!suaDo || !dongChon) return false
    setHoiXoa(null)
    setBao({
      id: dongChon.id,
      chu: 'Dòng đang sửa chưa lưu: bấm Lưu hoặc Huỷ trước khi sang chỗ khác.',
      kieu: 'nhe',
    })
    return true
  }
  const dongNgan = () => {
    setSua(null)
    setNhap(null)
    setThem(null)
    setVeHoSo(null)
    setHoiXoa(null)
    setBao(null)
    setDangGo(null)
  }
  /** Mở / đóng một dòng, ghi lên URL để tải lại trang vẫn đứng ở dòng đó. */
  const datChon = (id: string | null) => {
    setChonS(id)
    ghiUrl({ dong: id })
  }
  /** Mở ngăn "Cập nhật vào hồ sơ" cho một loại vật tư của sản phẩm đang mở. */
  const moVeHoSo = (loai: string) => {
    if (!p.duocVeHoSo || !spDang || giuNhap()) return
    datChon(null)
    dongNgan()
    setVeHoSo(loai)
  }
  /** Đã ghi vào hồ sơ: đóng ngăn, tải lại dữ liệu của trang, báo một câu. */
  const xongVeHoSo = (noi: string) => {
    setVeHoSo(null)
    taiDuLieu(() => router.refresh())
    toast.success(noi)
  }

  const setTo = (t: string) => {
    if (giuNhap()) return
    setToS(t)
    if (t !== TO_HOI) setSpCuoi(t)
    setNhomS('')
    setQS('')
    setChonS(null)
    dongNgan()
    ghiUrl({
      sp: t === TO_HOI ? null : t,
      tab: t === TO_HOI ? TO_HOI : null,
      ra: t === TO_HOI ? null : raLoc || null,
      dong: null,
    })
  }
  const setRaLoc = (k: RaLoc | '') => {
    if (giuNhap()) return
    setRaLocS(k)
    ghiUrl({ ra: k || null })
  }
  const setNhom = (s: string) => {
    if (!giuNhap()) setNhomS(s)
  }
  const setQ = (s: string) => {
    if (!giuNhap()) setQS(s)
  }
  const setChon = (id: string | null) => {
    if (id === chon) return
    if (giuNhap()) return
    datChon(id)
    dongNgan()
  }
  /**
   * Từ danh sách Cần hỏi: sang tờ của sản phẩm, mở đúng dòng mang câu hỏi đó. Ưu tiên
   * dòng còn câu hỏi chưa ai rà, rồi dòng chưa rà, rồi dòng bất kỳ của vật tư.
   */
  const moDong = (vt: string) => {
    const cua = p.dong.filter((d) => d.vt === vt)
    const d =
      cua.find((x) => x.coHoi && !x.daRa) ?? cua.find((x) => !x.daRa) ?? cua[0] ?? null
    if (!d) return
    setToS(d.sp_id)
    setSpCuoi(d.sp_id)
    setRaLocS('')
    setNhomS('')
    setQS('')
    setChonS(d.id)
    dongNgan()
    ghiUrl({ sp: d.sp_id, tab: null, ra: null, dong: d.id })
  }

  /** Tải lại dữ liệu của trang (máy chủ dựng lại) — tờ, ô lọc, dòng đang chọn giữ nguyên. */
  const taiLai = () => {
    setBao(null)
    setNhap(null)
    taiDuLieu(() => router.refresh())
  }

  /** Ghi MỘT lượt sửa của một dòng bảng kê. Lỗi bày ngay dưới thanh của ngăn. */
  const ghi = async (
    dong: VtlDong,
    doi: Omit<LuuDongBody, 'phien_ban'>,
    sau: { noi: string; ke?: string | null },
  ) => {
    if (ban) return
    setDangGhi(true)
    setBao(null)
    try {
      const body: LuuDongBody = { ...doi, phien_ban: dong.phienBan }
      await api(`/api/dept/supply/bang-ke-mua/${dong.id}`, { method: 'PATCH', body })
      setSua(null)
      setNhap(null)
      if (sau.ke) datChon(sau.ke)
      taiDuLieu(() => router.refresh())
      toast.success(sau.noi)
    } catch (e) {
      const cu = e instanceof ApiError && (e.code === 'DA_DOI' || e.status === 404)
      setBao({
        id: dong.id,
        chu: apiErrorText(e, 'Không lưu được, thử lại.'),
        kieu: cu ? 'nhe' : 'chan',
        taiLai: cu,
      })
    } finally {
      setDangGhi(false)
    }
  }

  const moSua = () => {
    if (!dongChon || !p.duocSua) return
    setSua(dongChon.id)
    setNhap(null)
    setBao(null)
  }
  const doiNhap = (f: (n: NhapSua) => NhapSua) => {
    if (!nhapDang) return
    setNhap(f(nhapDang))
    setBao(null)
    setHoiXoa(null)
  }
  /** Gắn một mã vào bản nháp (mã vừa gỡ trong nháp thì trả lại). */
  const ganMa = (m: TraMaKq) =>
    doiNhap((n) =>
      n.bo.includes(m.id)
        ? { ...n, bo: n.bo.filter((x) => x !== m.id) }
        : n.them.some((x) => x.id === m.id)
          ? n
          : { ...n, them: [...n.them, m] },
    )
  /** Gỡ một mã: mã vừa gắn trong nháp thì rút lại, mã đã lưu thì ghi vào danh sách gỡ. */
  const boMa = (id: string) =>
    doiNhap((n) =>
      n.them.some((x) => x.id === id)
        ? { ...n, them: n.them.filter((x) => x.id !== id) }
        : n.bo.includes(id)
          ? n
          : { ...n, bo: [...n.bo, id] },
    )
  const datApChung = (b: boolean) => doiNhap((n) => ({ ...n, apChung: b }))
  const datDaRa = (b: boolean) => doiNhap((n) => ({ ...n, daRa: b }))
  /** Gõ vào một ô của dòng bảng kê (hoặc tick "Không so"). */
  const datO = <K extends keyof ODong>(k: K, val: ODong[K]) => {
    doiNhap((n) => {
      const o: ODong = { ...n.o, [k]: val }
      // Dòng "không so" chỉ vì bảng kê chưa ghi số: vừa gõ được định mức thì lý do đó
      // hết đúng — bỏ tick giúp, người rà tick lại được.
      if (
        k === 'dm' &&
        truoc &&
        khongSoViTrongSo(truoc) &&
        n.o.khongSo &&
        n.o.lyDo === truoc.khongSo &&
        docSo(n.o.dm) == null &&
        docSo(String(val)) != null
      )
        o.khongSo = false
      return { ...n, o }
    })
    setDangGo(k === 'khongSo' ? null : (k as OKey))
  }
  /** Rời một ô: câu chặn của ô đó được hiện; ô số viết lại cho chuẩn ("1.390" → "1390"). */
  const roiO = (k: OKey) => {
    setDangGo(null)
    if (!nhapDang || (k !== 'dm' && k !== 'quyDoi')) return
    const cu = nhapDang.o[k]
    if (cu == null) return
    const moi = chuanHoaO(cu)
    if (moi !== cu) setNhap({ ...nhapDang, o: { ...nhapDang.o, [k]: moi } })
  }

  const luuSua = () => {
    if (!nhapDang || !dongChon || !doiMa || !doiTruong) return
    // Còn vướng: câu chặn (đang bày dưới thanh) nói vướng gì — không gửi đi.
    if (chan.length > 0) {
      setDangGo(null)
      return
    }
    const ra = chuRa(dongChon.daRa, nhapDang.daRa)
    const chu = [...doiTruong.chu, ...doiMa.chu]
    if (chu.length === 0 && !ra) {
      setBao({
        id: dongChon.id,
        chu: 'Chưa có gì để lưu: sửa một ô, gắn hoặc bỏ một mã, hoặc tích Đã rà.',
        kieu: 'nhe',
      })
      return
    }
    // Mã và trường chung (đơn vị, quy đổi, không so) đi sang dòng của sản phẩm khác.
    const coChung = doiMa.chu.length > 0 || Object.keys(truongChung).length > 0
    const khac = nhapDang.apChung && coChung ? dongKhac : []
    void ghi(
      dongChon,
      {
        them: doiMa.gan,
        bo: doiMa.go,
        ap_cho: khac,
        da_ra: nhapDang.daRa,
        ...(doiTruong.chu.length > 0 ? { truong: doiTruong.doi } : {}),
      },
      {
        noi: ['Đã lưu', ...(chu.length > 2 ? [`${chu.length} thay đổi`] : chu), ra]
          .filter(Boolean)
          .join(' · '),
        // Đang lọc theo việc rà: dòng vừa rà rời khỏi lưới, mở luôn dòng chưa rà kế tiếp.
        ke: raLoc && nhapDang.daRa ? dongKe : null,
      },
    )
  }
  /** Dòng không cần sửa: đánh dấu đã rà rồi sang dòng chưa rà kế tiếp. */
  const daRaNhanh = () => {
    if (!dongChon) return
    void ghi(
      dongChon,
      { them: [], bo: [], ap_cho: [], da_ra: true },
      { noi: `Đã rà · ${dongChon.ten}`, ke: dongKe },
    )
  }
  const boRa = () => {
    if (!dongChon) return
    void ghi(
      dongChon,
      { them: [], bo: [], ap_cho: [], da_ra: false },
      { noi: `Đã bỏ dấu đã rà · ${dongChon.ten}` },
    )
  }

  // ── thêm vật tư (bước 3) ──
  const moThem = () => {
    if (!p.duocSua || !spDang || themDang) return
    if (giuNhap()) return
    // Nhóm mặc định: nhóm đang lọc, rồi nhóm của dòng đang mở, rồi nhóm đầu của sản phẩm;
    // sản phẩm chưa có dòng nào thì nhóm đầu tiên không bị định mức hồ sơ khoá.
    const nh =
      nhom || dongChon?.nhom || dsNhom[0] || dsNhomThem.find((x) => !nhomKhoa.has(x))
    // Mọi loại đều do định mức hồ sơ lo: không còn loại nào để lập trong bảng kê.
    if (!nh) return
    datChon(null)
    dongNgan()
    setThem({ sp: to, nhom: nh, o: oRong(), ma: [], daRa: true })
  }
  const doiThem = (f: (n: NhapThem) => NhapThem) => {
    if (!themDang) return
    setThem(f(themDang))
    setBao(null)
  }
  const datNhomThem = (s: string) => doiThem((n) => ({ ...n, nhom: s }))
  const datOThem = <K extends keyof ODong>(k: K, val: ODong[K]) => {
    doiThem((n) => ({ ...n, o: { ...n.o, [k]: val } }))
    setDangGo(k === 'khongSo' ? null : (k as OKey))
  }
  const roiOThem = (k: OKey) => {
    setDangGo(null)
    if (!themDang || (k !== 'dm' && k !== 'quyDoi')) return
    const cu = themDang.o[k]
    if (cu == null) return
    const moi = chuanHoaO(cu)
    if (moi !== cu) setThem({ ...themDang, o: { ...themDang.o, [k]: moi } })
  }
  const ganMaThem = (m: TraMaKq) =>
    doiThem((n) => (n.ma.some((x) => x.id === m.id) ? n : { ...n, ma: [...n.ma, m] }))
  const boMaThem = (id: string) =>
    doiThem((n) => ({ ...n, ma: n.ma.filter((x) => x.id !== id) }))
  const datDaRaThem = (b: boolean) => doiThem((n) => ({ ...n, daRa: b }))

  const luuThem = async () => {
    if (!themDang || !docThem || ban) return
    // Còn vướng: câu chặn (đang bày dưới thanh) nói vướng gì — không gửi đi.
    if (chanThem.length > 0) {
      setDangGo(null)
      return
    }
    const t = docThem.sau
    setDangGhi(true)
    setBao(null)
    try {
      const body: ThemDongBody = {
        product_id: themDang.sp,
        nhom: themDang.nhom,
        truong: t,
        ma: themDang.ma.map((m) => m.id),
        da_ra: themDang.daRa,
      }
      const kq = await api<{ id: string }>('/api/dept/supply/bang-ke-mua', {
        method: 'POST',
        body,
      })
      // Dòng mới phải hiện ra để người thêm thấy nó: bỏ ô lọc nào đang ẩn nó.
      setQS('')
      if (nhom && nhom !== themDang.nhom) setNhomS('')
      const hien =
        !raLoc ||
        thuocRa({ daRa: themDang.daRa, coHoi: false, dm: t.dm, ma: maThem }, raLoc)
      if (!hien) {
        setRaLocS('')
        ghiUrl({ ra: null })
      }
      setThem(null)
      setDangGo(null)
      datChon(kq.id)
      taiDuLieu(() => router.refresh())
      toast.success(`Đã thêm · ${t.ten}`)
    } catch (e) {
      setBao({
        id: BAO_THEM,
        chu: apiErrorText(e, 'Không thêm được, thử lại.'),
        kieu: 'chan',
      })
    } finally {
      setDangGhi(false)
    }
  }

  // ── xoá dòng (bước 3, Q7: hỏi lại một câu rồi xoá) ──
  const hoiXoaDong = () => {
    if (!dongChon || !dangSua || ban) return
    setBao(null)
    setHoiXoa(dongChon.id)
  }
  const thoiXoa = () => setHoiXoa(null)
  const xoaDong = async () => {
    if (!dongChon || hoiXoa !== dongChon.id || ban) return
    const dong = dongChon
    setDangGhi(true)
    setBao(null)
    try {
      const body: XoaDongBody = { phien_ban: dong.phienBan }
      await api(`/api/dept/supply/bang-ke-mua/${dong.id}`, { method: 'DELETE', body })
      datChon(null)
      dongNgan()
      taiDuLieu(() => router.refresh())
      toast.success(`Đã xoá dòng · ${dong.ten}`)
    } catch (e) {
      const cu = e instanceof ApiError && (e.code === 'DA_DOI' || e.status === 404)
      setHoiXoa(null)
      setBao({
        id: dong.id,
        chu: apiErrorText(e, 'Không xoá được, thử lại.'),
        kieu: cu ? 'nhe' : 'chan',
        taiLai: cu,
      })
    } finally {
      setDangGhi(false)
    }
  }

  return {
    ...p,
    to,
    setTo,
    laSp,
    spCuoi,
    spDang,
    tienTo,
    raLoc,
    setRaLoc,
    nhom,
    setNhom,
    q,
    setQ,
    chon,
    setChon,
    dongChon,
    vtChon,
    moDong,
    vtBy,
    demNhom,
    demRaSp,
    dsNhom,
    dongSp,
    locSp,
    dongLoc,
    dangSua,
    nhapDang,
    nhapDo,
    giuNhap,
    doiMa,
    doiTruong,
    truongChung,
    maNhap,
    oQd,
    chan,
    chanBay,
    xemTruoc,
    ban,
    bao,
    dongKe,
    moSua,
    huySua: dongNgan,
    luuSua,
    daRaNhanh,
    boRa,
    taiLai,
    ganMa,
    boMa,
    datApChung,
    datDaRa,
    datO,
    roiO,
    // thêm vật tư, xoá dòng (bước 3)
    themDang,
    maThem,
    oQdThem,
    docThem,
    chanThem,
    chanThemBay,
    dsNhomThem,
    hsLo,
    nhomKhoa,
    /** Còn loại vật tư nào lập được trong bảng kê của sản phẩm đang mở không. */
    conLoaiLap: dsNhomThem.some((x) => !nhomKhoa.has(x)),
    moThem,
    huyThem: dongNgan,
    luuThem,
    datNhomThem,
    datOThem,
    roiOThem,
    ganMaThem,
    boMaThem,
    datDaRaThem,
    // cập nhật một loại vào định mức hồ sơ (Phần 2)
    veHoSo: p.duocVeHoSo && laSp ? veHoSo : null,
    moVeHoSo,
    dongVeHoSo: dongNgan,
    xongVeHoSo,
    hoiXoa,
    cauXoa,
    hoiXoaDong,
    thoiXoa,
    xoaDong,
  } as const
}

export type BangKeCtx = ReturnType<typeof useBangKe>
