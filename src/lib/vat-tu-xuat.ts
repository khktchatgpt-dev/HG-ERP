import { gioGonVn } from './bang-ke-mua-sua'
import {
  dongVeCua,
  ghiChuMoiNhat,
  hangVeBay,
  locHenHopLe,
  nccGanNhat,
  type DemVe,
  type DongVe,
  type LocVe,
  demDongVe,
} from './che-do-vat-tu'
import {
  CHUA_AI,
  CHUA_AI_LABEL,
  kqTheoNguoiMua,
  locNguoiMuaVe,
  muaHopLe,
  nguoiMuaCua,
  nguoiTrenDon,
} from './nguoi-mua-vat-tu'
import {
  chuaVeVtl,
  chuHenVe,
  hangCaLenh,
  hangCuaSp,
  henVeVtl,
  locHang,
  LOC_TRONG,
  type HangVt,
  type LocHang,
  type XemVt,
} from './vat-tu-san-pham'
import {
  conPhaiDat,
  tenTabVtl,
  VTL_LOC,
  VTL_TT_LABEL,
  VTL_VIEC,
  VTL_VIEC_LABEL,
  type VtlKetQua,
  type VtlLoc,
  type VtlNgoai,
  type VtlSpTom,
  type VtlTT,
  type VtlVatTu,
  type VtlViec,
} from './vat-tu-theo-lenh'

/**
 * VẬT TƯ THEO LỆNH — bản để XUẤT (file Excel và trang in), thuần.
 *
 * Bản vẽ 7 (25/12/2026) tính năng 13 và 14: "Xuất Excel theo mẫu file theo dõi — mỗi sản
 * phẩm một sheet" và "In bảng họp". Cả hai lấy hàng từ ĐÚNG hàm của lưới màn Vật tư
 * (`hangCuaSp` / `hangCaLenh` / `locHang`) rồi đổi sang ô chữ - số ở đây, nên một vật tư
 * trên màn, trên giấy và trong file là cùng một bộ số. Không tính lại gì.
 */

/** Một hàng vật tư đã đổi ra ô để ghi vào file / tờ in. */
export type HangXuat = {
  /** Mã kho: "PKN0394" · "XM-0106 + XM-0107" · "≈ NK-0004" (gợi ý) · "" (chưa gắn). */
  ma: string
  ten: string
  quyCach: string
  /** Đơn vị của định mức và số cần của sản phẩm. */
  dvt: string
  /** Định mức cho một sản phẩm — chỉ tờ sản phẩm. */
  dm: number | null
  /** Số cần của riêng sản phẩm — chỉ tờ sản phẩm. */
  canSp: number | null
  /** Số sản phẩm của lệnh dùng vật tư này. */
  soSp: number
  /** Đơn vị của năm số cả lệnh (đơn vị mua khi dòng có quy đổi). */
  dvtDat: string
  can: number | null
  dat: number
  /** Cần − Đã đặt; null = không so được. */
  chuaDat: number | null
  ve: number
  chuaVe: number
  /** "03/12 trễ 22 ngày" · "31/12 còn 6 ngày" · "chưa hẹn" · "". */
  hen: string
  henTre: boolean
  ton: number | null
  tt: VtlTT
  ttChu: string
  /** Tô đỏ ô Chưa đặt: chưa có đơn nào hoặc đặt thiếu. */
  phaiDat: boolean
  /** Mã các đơn mua, đơn nháp ghi kèm "(nháp)". */
  don: string
  ghiChu: string
  /** Ghi chú MỚI NHẤT của Cung ứng cho vật tư trong lệnh: "24/12 nội dung"; "" = chưa có. */
  ghiMoi: string
  /** Nhà cung cấp của đơn gần nhất (tên gọn); "" = chưa có đơn. */
  ncc: string
  /** Người phụ trách đơn gần nhất; "" = chưa ai. */
  nguoiMua: string
}

export type NhomXuat = { ten: string; hang: HangXuat[] }

export type ToXuat = {
  /** `lenh` hoặc id sản phẩm. */
  khoa: string
  laSp: boolean
  /** Tên gọn (bỏ phần đầu chung của các sản phẩm) — tên sheet, tiêu đề trang in. */
  ten: string
  tenDay: string
  /** Mã sản phẩm · mã khách · phải làm — chỉ tờ sản phẩm. */
  phu: string
  nhom: NhomXuat[]
  /** Số hàng đang bày / tổng số hàng của tờ (khác nhau khi có lọc). */
  n: number
  tong: number
  phaiDat: number
  /** Số hàng chưa gắn mã kho — chưa dò được đơn, đứng ngoài `phaiDat`. */
  chuaMa: number
  choVe: number
}

const dvtCaLenh = (h: HangVt): string =>
  h.v.quyDoi != null ? h.v.dvtCan.split(/[ (]/)[0].toLowerCase() : h.v.dvtCan

/** "24/12 nội dung" của ghi chú mới nhất — cột Ghi chú của bản in, file Excel. */
function chuGhiMoi(v: Pick<VtlVatTu, 'ghiLenh'>): string {
  const g = ghiChuMoiNhat(v)
  return g ? `${gioGonVn(g.luc).slice(0, 5)} ${g.noiDung}` : ''
}

function hangXuat(h: HangVt, homNay: string): HangXuat {
  const { v, r } = h
  const hen = henVeVtl(v, homNay)
  // Ghi chú của riêng lệnh đứng trước (mới trước), rồi tới ghi chú dùng chung của bảng kê.
  const ghi = [
    v.khongDat ? `Không phải đặt: ${v.khongDat.noiDung}` : null,
    ...v.ghiLenh.map((x) => `${gioGonVn(x.luc).slice(0, 5)} ${x.noiDung}`),
    v.khongSo,
    ...v.hoi.map((x) => `Hỏi${x.ai ? ` ${x.ai}` : ''}: ${x.cau}`),
    ...v.ghiChu,
  ].filter((x): x is string => !!x)
  return {
    ma:
      v.ma.length > 0
        ? v.ma.map((m) => m.code).join(' + ')
        : v.goiY[0]
          ? `≈ ${v.goiY[0].code}`
          : '',
    ten: r?.ten ?? v.ten,
    quyCach: r?.quyCach ?? v.ma.find((m) => m.spec)?.spec ?? '',
    dvt: r?.dvt ?? v.dvt,
    dm: r?.dm ?? null,
    canSp: r?.canSp ?? null,
    soSp: v.soSp,
    dvtDat: dvtCaLenh(h),
    can: v.can,
    dat: v.dat,
    chuaDat: v.can == null ? null : (v.con ?? 0),
    ve: v.ve,
    chuaVe: chuaVeVtl(v),
    hen: chuHenVe(hen),
    henTre: hen.loai === 'tre',
    ton: v.ton,
    tt: v.tt,
    ttChu: VTL_TT_LABEL[v.tt],
    phaiDat: v.tt === 'chua_don' || v.tt === 'dat_thieu',
    don: v.don.map((d) => (d.nhap ? `${d.po_code} (nháp)` : d.po_code)).join(', '),
    ghiChu: ghi.join(' · '),
    ghiMoi: chuGhiMoi(v),
    ncc: nccGanNhat(v)?.ten ?? '',
    nguoiMua: nguoiMuaCua(v)?.ten ?? '',
  }
}

function gomNhom(ds: HangVt[], homNay: string): NhomXuat[] {
  const out: NhomXuat[] = []
  for (const h of ds) {
    const cuoi = out[out.length - 1]
    const x = hangXuat(h, homNay)
    if (cuoi && cuoi.ten === h.nhom) cuoi.hang.push(x)
    else out.push({ ten: h.nhom, hang: [x] })
  }
  return out
}

function toTu(
  khoa: string,
  laSp: boolean,
  ten: string,
  tenDay: string,
  phu: string,
  tatCa: HangVt[],
  loc: LocHang,
  homNay: string,
): ToXuat {
  const bay = locHang(tatCa, loc, homNay)
  return {
    khoa,
    laSp,
    ten,
    tenDay,
    phu,
    nhom: gomNhom(bay, homNay),
    n: bay.length,
    tong: tatCa.length,
    phaiDat: bay.filter((h) => conPhaiDat(h.v.tt)).length,
    chuaMa: bay.filter((h) => h.v.tt === 'chua_ma').length,
    choVe: bay.filter((h) => h.v.tt === 'cho_ve').length,
  }
}

const soGon = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 })

/**
 * Các tờ để xuất. `chon`: `'tat_ca'` = tờ Cả lệnh rồi mỗi sản phẩm có số cần một tờ (file
 * Excel); `'sp'` = chỉ các tờ sản phẩm (bảng họp in cả lệnh); `'lenh'` hoặc id sản phẩm =
 * đúng một tờ (in thứ đang xem). `loc` là bộ lọc của màn Vật tư — mặc định không lọc.
 */
export function toXuatVtl(
  kq: Pick<VtlKetQua, 'dong' | 'vatTu'> & { sp: VtlSpTom[] },
  homNay: string,
  chon: 'tat_ca' | 'sp' | 'lenh' | string = 'tat_ca',
  loc: LocHang = LOC_TRONG,
): ToXuat[] {
  const spCo = kq.sp.filter((s) => s.soDong > 0)
  const gon = tenTabVtl(
    spCo.map((s) => s.ten),
    28,
  )
  const toSp = (s: VtlSpTom, i: number) =>
    toTu(
      s.id,
      true,
      gon[i],
      s.ten,
      [
        s.code,
        s.maKhach ? `mã khách ${s.maKhach}` : '',
        `phải làm ${soGon(s.sl)} ${(s.dvt ?? 'cái').toLowerCase()}`,
      ]
        .filter(Boolean)
        .join(' · '),
      hangCuaSp(kq, s.id),
      loc,
      homNay,
    )
  const toLenh = () =>
    toTu(
      'lenh',
      false,
      'Cả lệnh',
      'Cả lệnh',
      `${spCo.length} sản phẩm, cộng mọi sản phẩm`,
      hangCaLenh(kq),
      loc,
      homNay,
    )
  if (chon === 'lenh') return [toLenh()]
  if (chon === 'sp') return spCo.map(toSp)
  if (chon === 'tat_ca') return [toLenh(), ...spCo.map(toSp)]
  const i = spCo.findIndex((s) => s.id === chon)
  return i < 0 ? [] : [toSp(spCo[i], i)]
}

/** Dòng "đơn ngoài bảng kê" cho sheet cuối của file — chỉ để nhìn, không có số cần. */
export type NgoaiXuat = Pick<
  VtlNgoai,
  'ma' | 'ten' | 'dvt' | 'dat' | 'nhap' | 've' | 'ton' | 'nhom'
> & { don: string }

export const ngoaiXuatVtl = (ngoai: VtlNgoai[]): NgoaiXuat[] =>
  ngoai.map((x) => ({
    ma: x.ma,
    ten: x.ten,
    dvt: x.dvt,
    dat: x.dat,
    nhap: x.nhap,
    ve: x.ve,
    ton: x.ton,
    nhom: x.nhom,
    don: x.don.join(', '),
  }))

/** Câu mô tả bộ lọc đang áp, ghi lên đầu trang in; rỗng = không lọc. */
export function chuLocXuat(loc: LocHang, nhanXem: Record<string, string>): string {
  return [
    loc.xem !== 'tat_ca' ? (nhanXem[loc.xem] ?? '') : '',
    loc.xem === 'con' && loc.viec ? `việc ${VTL_VIEC_LABEL[loc.viec].toLowerCase()}` : '',
    loc.xem === 'con' && loc.duBu ? 'tồn kho đủ bù' : '',
    loc.nhom ? `nhóm ${loc.nhom}` : '',
    loc.tre ? 'chỉ đơn trễ hẹn' : '',
    loc.q.trim() ? `tìm “${loc.q.trim()}”` : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

// ── chế độ Hàng về: mỗi vật tư trên mỗi đơn một hàng, gom theo nhà cung cấp ─────────

/** Một hàng của bản xuất Hàng về (danh sách đôn hàng). */
export type HangVeXuat = {
  don: string
  ma: string
  ten: string
  quyCach: string
  dvt: string
  chuaVe: number
  /** Ngày đặt, ngày hẹn dạng dd/mm/yyyy; "" = đơn chưa ghi hẹn. */
  ngayDat: string
  hen: string
  /** Số ngày trễ hẹn; null = chưa tới hẹn hoặc chưa ghi hẹn. */
  tre: number | null
  nguoiMua: string
  ghiMoi: string
}

export type NhomVeXuat = {
  /** Tên nhà cung cấp đầy đủ. */
  ncc: string
  soDon: number
  hang: HangVeXuat[]
}

export type ToVeXuat = {
  khoa: string
  ten: string
  tenDay: string
  nhom: NhomVeXuat[]
  /** Số dòng đang bày / tổng số dòng Hàng về của tờ. */
  n: number
  tong: number
  dem: DemVe
}

const ngayDu = (iso: string | null) =>
  iso && iso.length >= 10
    ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
    : ''

const hangVeXuat = (r: DongVe): HangVeXuat => ({
  don: r.don.po_code,
  ma: r.v.ma.map((m) => m.code).join(' + '),
  ten: r.ten,
  quyCach: r.quyCach ?? '',
  dvt: dvtCaLenh({ v: r.v } as HangVt),
  chuaVe: r.chuaVe,
  ngayDat: ngayDu(r.don.ngay),
  hen: ngayDu(r.don.hen),
  tre: r.hen.loai === 'tre' ? r.hen.soNgay : null,
  nguoiMua: r.don.nguoi ?? '',
  ghiMoi: chuGhiMoi(r.v),
})

/**
 * Tờ Hàng về để xuất — đúng dòng của chế độ xem Hàng về (`dongVeCua` → lọc người phụ trách
 * đơn → `hangVeBay`), gom theo nhà cung cấp như trên màn. `chon`: `lenh` hoặc id sản phẩm.
 */
export function toVeXuatVtl(
  kq: Pick<VtlKetQua, 'dong' | 'vatTu'> & { sp: VtlSpTom[] },
  homNay: string,
  chon: 'lenh' | string,
  loc: LocVe,
  mua: string | null = null,
): ToVeXuat | null {
  const sp = chon === 'lenh' ? null : (kq.sp.find((s) => s.id === chon) ?? null)
  if (chon !== 'lenh' && !sp) return null
  const tatCa = locNguoiMuaVe(
    dongVeCua(sp ? hangCuaSp(kq, sp.id) : hangCaLenh(kq), homNay),
    mua,
  )
  const bay = hangVeBay(tatCa, loc, null)
  return {
    khoa: sp ? sp.id : 'lenh',
    ten: sp ? sp.ten : 'Cả lệnh',
    tenDay: sp ? sp.ten : 'Cả lệnh',
    nhom: bay.nhom.map((g) => ({
      ncc: g.nccDay || g.ncc,
      soDon: g.soDon,
      hang: g.ds.map(hangVeXuat),
    })),
    n: bay.dong.length,
    tong: tatCa.length,
    dem: demDongVe(bay.dong),
  }
}

/** Câu mô tả bộ lọc của chế độ Hàng về; rỗng = không lọc. */
export const chuLocVeXuat = (loc: LocVe): string =>
  [
    loc.hen === 'tre' ? 'đơn trễ hẹn' : loc.hen === 'chua_hen' ? 'đơn chưa ghi hẹn' : '',
    loc.nhom ? `nhóm ${loc.nhom}` : '',
    loc.q.trim() ? `tìm “${loc.q.trim()}”` : '',
  ]
    .filter(Boolean)
    .join(' · ')

// ── bộ lọc trên địa chỉ → thứ để xuất (trang in và route Excel dùng chung) ───────────

export type ThamSoXuat = Partial<
  Record<
    'sp' | 'tab' | 'xem' | 'viec' | 'nhom' | 'q' | 'tre' | 'che' | 'hen' | 'mua' | 'bu',
    string | null | undefined
  >
>

export type YeuCauXuat = {
  /** Chế độ Hàng về (`che=ve`): xuất danh sách đơn đang chờ hàng thay cho bảng vật tư. */
  ve: boolean
  loc: LocHang
  locVe: LocVe
  /** Phần của một người mua; null = mọi người. */
  mua: string | null
  /** Tên người mua đang lọc — để ghi lên đầu bản xuất; "" = không lọc. */
  tenMua: string
  /** Địa chỉ có mang bộ lọc / tờ nào không — không thì là bản đủ của cả lệnh. */
  coLoc: boolean
}

/**
 * Đọc bộ lọc của màn Vật tư từ tham số địa chỉ — cùng luật với màn (việc và "tồn đủ bù"
 * chỉ có nghĩa trong ô Còn phải đặt; lọc hẹn chỉ ở Hàng về). Trang in và route Excel gọi
 * CHUNG hàm này, nên giấy và file ra đúng những hàng đang bày.
 */
export function yeuCauXuat(q: ThamSoXuat, vatTu: Pick<VtlVatTu, 'don'>[]): YeuCauXuat {
  const ve = q.che === 've'
  const xem: XemVt =
    !ve && (VTL_LOC as readonly string[]).includes(q.xem ?? '')
      ? (q.xem as VtlLoc)
      : 'tat_ca'
  const nhom = (q.nhom ?? '').slice(0, 80)
  const tim = (q.q ?? '').slice(0, 80)
  const mua = muaHopLe(q.mua)
  const tenMua = !mua
    ? ''
    : mua === CHUA_AI
      ? CHUA_AI_LABEL.toLowerCase()
      : (nguoiTrenDon(vatTu).find((n) => n.id === mua)?.ten ?? 'người đang chọn')
  return {
    ve,
    loc: {
      xem,
      viec:
        xem === 'con' && (VTL_VIEC as readonly string[]).includes(q.viec ?? '')
          ? (q.viec as VtlViec)
          : null,
      nhom,
      q: tim,
      tre: !ve && q.tre === '1',
      duBu: xem === 'con' && q.bu === '1',
    },
    locVe: { nhom, q: tim, hen: ve ? locHenHopLe(q.hen) : 'tat_ca' },
    mua,
    tenMua,
    coLoc: Object.values(q).some((x) => !!x),
  }
}

/** Dữ liệu của lệnh thu về phần của người mua đang lọc — cho `toXuatVtl`. */
export const kqXuatTheoMua = kqTheoNguoiMua
