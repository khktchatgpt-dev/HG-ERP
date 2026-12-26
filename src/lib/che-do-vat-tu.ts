import { supplierShortName } from './po-list-labels'
import { nguoiMuaCua } from './nguoi-mua-vat-tu'
import {
  chuaVeVtl,
  donChoVe,
  hangCaLenh,
  hangCuaSp,
  henVeVtl,
  locHang,
  soNgayToi,
  type HangVt,
  type LocHang,
  type XemVt,
} from './vat-tu-san-pham'
import {
  khongDauVtl,
  tron6,
  viecCua,
  VTL_TT,
  VTL_VIEC,
  type VtlDonCuaVt,
  type VtlGhiLenh,
  type VtlKetQua,
  type VtlLoc,
  type VtlVatTu,
} from './vat-tu-theo-lenh'

/**
 * CHẾ ĐỘ XEM của màn Vật tư (bản rà 8 bước 3, duyệt 25/12/2026:
 * https://claude.ai/artifact/MX2ddoNwuoPuRqWy1Gnraj) — logic thuần, có test.
 *
 * Người mua làm hai việc khác nhau trên cùng danh sách vật tư: LÊN ĐƠN cho phần còn thiếu
 * và ĐÔN HÀNG đã đặt mà chưa về. Một bộ cột cho cả hai là lý do màn cũ thiếu nhà cung cấp,
 * số đơn, % thiếu, số ngày trễ. Bốn chế độ, mỗi chế độ một bộ cột và một thứ tự xếp:
 *   · `dat` Cần đặt — vật tư còn phải đặt, xếp thiếu nhiều nhất trước;
 *   · `ma`  Gắn mã  — vật tư chưa có mã kho;
 *   · `ve`  Hàng về — mỗi vật tư trên MỖI đơn đã gửi còn chưa về đủ là một dòng, gom theo
 *     nhà cung cấp, xếp trễ nhiều nhất trước;
 *   · `tat` Tất cả  — mọi vật tư, bộ cột theo dõi đầy đủ.
 *
 * Ba chế độ đầu và cuối KHÔNG phải cách lọc mới: chúng là ô tình trạng đang có (`xem`) —
 * Cần đặt = ô "Còn phải đặt", Gắn mã = ô "Chưa gắn mã". Chỉ Hàng về đổi đơn vị của hàng.
 *
 * Thứ tự hàng tính ở ĐÂY cho cả lưới lẫn nút "trước / sau" của trang một vật tư — hai nơi
 * không thể đi lệch nhau. Số của màn Tổng quan về hàng chưa về (`tongQuanVe`) cũng đếm
 * bằng đúng `demDongVe` của chế độ Hàng về.
 */

const EPS = 1e-9

// ── chế độ ───────────────────────────────────────────────────────────────────

export const CHE_DO = ['dat', 'ma', 've', 'tat'] as const
export type CheDo = (typeof CHE_DO)[number]

export const CHE_DO_LABEL: Record<CheDo, string> = {
  dat: 'Cần đặt',
  ma: 'Gắn mã',
  ve: 'Hàng về',
  tat: 'Tất cả',
}

export const cheDoHopLe = (s: string | null | undefined): CheDo | null =>
  (CHE_DO as readonly string[]).includes(s ?? '') ? (s as CheDo) : null

/** Chế độ đang xem, suy từ ô tình trạng và cờ Hàng về — không có state riêng. */
export const cheDoCua = (xem: XemVt, ve: boolean): CheDo =>
  ve ? 've' : xem === 'con' ? 'dat' : xem === 'chua_ma' ? 'ma' : 'tat'

/** Ô tình trạng mà một chế độ mở ra. */
export const xemCuaCheDo = (c: CheDo): XemVt =>
  c === 'dat' ? 'con' : c === 'ma' ? 'chua_ma' : 'tat_ca'

/** Ô tình trạng chọn được TRONG chế độ Tất cả — hai ô còn lại đã là chế độ riêng. */
export const LOC_TRONG_TAT_CA: readonly VtlLoc[] = [
  'cho_ve',
  'du',
  'khong_so',
  'khong_dat',
]

/**
 * NHỚ CHẾ ĐỘ ĐANG DÙNG — cookie (không phải localStorage) để máy chủ dựng sẵn đúng chế độ,
 * không nhấp nháy lúc mở trang; cùng cách với `lib/lenh-nho`.
 */
export const COOKIE_CHE_DO = 'hg_vtl_che'

export function ghiCheDoNho(c: CheDo): void {
  try {
    document.cookie = `${COOKIE_CHE_DO}=${c}; path=/; max-age=31536000; samesite=lax`
  } catch {
    // Trình duyệt chặn cookie: chỉ mất phần nhớ, màn vẫn chạy.
  }
}

/**
 * Chế độ lúc MỞ trang. Địa chỉ nói rõ thì theo địa chỉ (`che=ve`, hoặc một ô `xem` — kể
 * cả `xem=tat_ca`; màn luôn ghi chế độ đang xem lên địa chỉ); địa chỉ mang bộ lọc khác
 * (nhóm, ô tìm, trễ hẹn) mà không nói chế độ thì là Tất cả — lối từ một ô "x / n" của màn
 * Tổng quan phải ra đủ n hàng. Chỉ địa chỉ TRẦN (lối từ menu, từ tên sản phẩm ở màn Tổng
 * quan) mới dùng chế độ đã nhớ.
 */
export function cheDoBanDau(
  q: { xem: XemVt | null; ve: boolean; coLoc: boolean },
  nho: string | null | undefined,
): { xem: XemVt; ve: boolean } {
  if (q.ve) return { xem: 'tat_ca', ve: true }
  if (q.xem) return { xem: q.xem, ve: false }
  const c = q.coLoc ? null : cheDoHopLe(nho)
  return c ? { xem: xemCuaCheDo(c), ve: c === 've' } : { xem: 'tat_ca', ve: false }
}

// ── cột riêng của chế độ Cần đặt ─────────────────────────────────────────────

/**
 * Thiếu % = Chưa đặt / Cần — phần của số cần CHƯA nằm trên đơn đã gửi (đơn nháp không
 * tính). null khi không so được số cần.
 */
export function phanTramThieu(v: Pick<VtlVatTu, 'can' | 'con'>): number | null {
  if (v.can == null || v.con == null || v.can <= EPS) return null
  return Math.min(Math.round((v.con / v.can) * 1000) / 10, 100)
}

/** "85,6%" · "100%" · "" (không so được). */
export const chuPhanTram = (x: number | null): string =>
  x == null ? '' : `${x.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`

/**
 * Tên nhà cung cấp để ĐỌC trong cột và trên hàng nhóm: `supplierShortName` (bỏ loại hình
 * doanh nghiệp ở đầu), rồi bỏ nốt phần ngành nghề còn sót sau chữ "VÀ" — "CÔNG TY TNHH SẢN
 * XUẤT VÀ DỊCH VỤ TỔNG HỢP THANH THUÝ" ra "THANH THUÝ", không phải "VÀ DỊCH VỤ TỔNG HỢP
 * THANH THUÝ". Tên đầy đủ luôn đi kèm ở `title` của ô. Bóc xong mà rỗng thì giữ bản trước.
 */
const NGANH_SOT = new RegExp(
  String.raw`^(?:VÀ|&)\s+(?:(?:SX|SẢN\s+XUẤT|TM|THƯƠNG\s+MẠI|DV|DỊCH\s+VỤ|XNK|XUẤT\s+NHẬP\s+KHẨU|XD|XÂY\s+DỰNG|TỔNG\s+HỢP|VÀ)(?=\s|$)\s*|[&,-]\s*)+`,
  'iu',
)
export function tenNccGon(day: string | null | undefined): string {
  const gon = supplierShortName(day)
  return gon.replace(NGANH_SOT, '').trim() || gon
}

/**
 * Nhà cung cấp của đơn GẦN NHẤT đã đặt vật tư này cho lệnh: đơn đã gửi trước, chưa có đơn
 * gửi nào thì đơn nháp. null = lệnh chưa có đơn nào cho vật tư. Chỉ nhìn đơn của LỆNH NÀY
 * — vật tư chưa từng đặt cho lệnh thì ô trống, không đoán theo lệnh khác.
 */
export function nccGanNhat(
  v: Pick<VtlVatTu, 'don'>,
): { ten: string; day: string; don: string; nhap: boolean } | null {
  const d = nccGanNhatDon(v)
  if (!d) return null
  const day = (d.ncc ?? '').trim()
  return { ten: tenNccGon(day), day, don: d.po_code, nhap: d.nhap }
}

const donMoiTruoc = (a: VtlDonCuaVt, b: VtlDonCuaVt) =>
  b.ngay.localeCompare(a.ngay) || b.po_code.localeCompare(a.po_code)

/** Đơn đứng sau `nccGanNhat`: đơn đã gửi gần nhất có ghi nhà cung cấp, không có thì đơn nháp. */
export function nccGanNhatDon(v: Pick<VtlVatTu, 'don'>): VtlDonCuaVt | null {
  const coNcc = v.don.filter((d) => (d.ncc ?? '').trim() !== '')
  return (
    coNcc.filter((x) => !x.nhap).sort(donMoiTruoc)[0] ??
    coNcc.filter((x) => x.nhap).sort(donMoiTruoc)[0] ??
    null
  )
}

/**
 * Lần MUA GẦN NHẤT của vật tư cho lệnh này có ghi giá: đơn đã gửi gần nhất mà dòng của vật
 * tư mang MỘT đơn giá (đơn ghi nhiều giá, đơn nháp không tính). null = chưa có giá nào.
 */
export function muaGanNhat(v: Pick<VtlVatTu, 'don'>): VtlDonCuaVt | null {
  return v.don.filter((d) => !d.nhap && d.gia != null).sort(donMoiTruoc)[0] ?? null
}

/** Ghi chú mới nhất của Cung ứng cho vật tư trong lệnh này (dấu "không phải đặt" không tính). */
export const ghiChuMoiNhat = (v: Pick<VtlVatTu, 'ghiLenh'>): VtlGhiLenh | null =>
  v.ghiLenh.find((g) => g.loai === 'note') ?? null

// ── sắp xếp theo cột ─────────────────────────────────────────────────────────

/** Cột xếp được. Ba cột cuối chỉ có ở chế độ Hàng về. */
export const COT_XEP = [
  'ma',
  'ten',
  'can',
  'dat',
  'con',
  'thieu',
  've',
  'chua_ve',
  'hen',
  'tt',
  'ton',
  'viec',
  'ncc',
  'mua',
  'don',
  'ngay',
  'tre',
] as const
export type CotXep = (typeof COT_XEP)[number]
export type Xep = { cot: CotXep; giam: boolean }

/** Chiều của lần bấm ĐẦU: cột số thì lớn trước, cột chữ và ngày hẹn thì nhỏ / sớm trước. */
const DAU_GIAM: Record<CotXep, boolean> = {
  ma: false,
  ten: false,
  can: true,
  dat: true,
  con: true,
  thieu: true,
  ve: true,
  chua_ve: true,
  hen: false,
  tt: false,
  ton: true,
  viec: false,
  ncc: false,
  mua: false,
  don: false,
  ngay: true,
  tre: true,
}

const COT_VAT_TU: readonly CotXep[] = [
  'ma',
  'ten',
  'can',
  'dat',
  'con',
  'thieu',
  've',
  'chua_ve',
  'hen',
  'tt',
  'ton',
  'viec',
  'ncc',
  'mua',
]
const COT_HANG_VE: readonly CotXep[] = [
  'ma',
  'ten',
  'chua_ve',
  'don',
  'ngay',
  'hen',
  'tre',
  'mua',
]

/** Cột xếp được của một chế độ — `xep` trên địa chỉ gọi cột khác thì bỏ qua. */
export const cotXepCua = (c: CheDo): readonly CotXep[] =>
  c === 've' ? COT_HANG_VE : COT_VAT_TU

/**
 * Thứ tự MẶC ĐỊNH của từng chế độ. null = giữ thứ tự của tờ (gom theo nhóm vật tư, việc
 * phải làm trước) — lưới còn hàng nhóm; có cột xếp thì lưới phẳng.
 */
export const XEP_MAC_DINH: Record<CheDo, Xep | null> = {
  dat: { cot: 'thieu', giam: true },
  ma: null,
  ve: { cot: 'tre', giam: true },
  tat: null,
}

/** Thứ tự đang áp: cái người dùng chọn (nếu cột có ở chế độ này), không thì mặc định. */
export const xepHieuLuc = (xep: Xep | null, c: CheDo): Xep | null =>
  xep && cotXepCua(c).includes(xep.cot) ? xep : XEP_MAC_DINH[c]

/** `thieu.g` (giảm) · `thieu.t` (tăng) — viết lên địa chỉ. */
export const chuXep = (x: Xep | null): string | null =>
  x ? `${x.cot}.${x.giam ? 'g' : 't'}` : null

export function xepHopLe(s: string | null | undefined): Xep | null {
  const [cot, chieu] = (s ?? '').split('.')
  if (!(COT_XEP as readonly string[]).includes(cot)) return null
  if (chieu !== 'g' && chieu !== 't') return null
  return { cot: cot as CotXep, giam: chieu === 'g' }
}

/**
 * Bấm một tiêu đề cột: cột khác → xếp theo cột đó, chiều đầu của nó; đang đúng chiều đầu →
 * đảo chiều; đang chiều đảo → về thứ tự mặc định của chế độ. Trùng mặc định thì trả null
 * (địa chỉ không mang `xep` thừa).
 */
export function xepKe(cu: Xep | null, cot: CotXep, c: CheDo): Xep | null {
  const macDinh = XEP_MAC_DINH[c]
  const dang = xepHieuLuc(cu, c)
  const dau = DAU_GIAM[cot]
  let moi: Xep | null
  if (!dang || dang.cot !== cot) moi = { cot, giam: dau }
  else if (dang.giam === dau) moi = { cot, giam: !dau }
  else moi = null
  if (!moi) return null
  return macDinh && macDinh.cot === moi.cot && macDinh.giam === moi.giam ? null : moi
}

/** Khoá so sánh: `bac` luôn nhỏ trước (ô trống đứng cuối ở CẢ hai chiều), `gt` theo chiều. */
type Khoa = { bac: number; gt: number | string }
const co = (gt: number | string): Khoa => ({ bac: 0, gt })
const TRONG: Khoa = { bac: 9, gt: 0 }
const so = (x: number | null | undefined): Khoa => (x == null ? TRONG : co(x))
const chu = (s: string | null | undefined): Khoa => {
  const t = (s ?? '').trim()
  return t ? co(t) : TRONG
}

function soKhoa(a: Khoa, b: Khoa, giam: boolean): number {
  if (a.bac !== b.bac) return a.bac - b.bac
  const k =
    typeof a.gt === 'number' && typeof b.gt === 'number'
      ? a.gt - b.gt
      : String(a.gt).localeCompare(String(b.gt), 'vi', { numeric: true })
  return giam ? -k : k
}

/** Xếp bền: hai hàng bằng khoá thì giữ thứ tự cũ. */
function xepBen<T>(ds: readonly T[], khoa: (x: T) => Khoa, giam: boolean): T[] {
  return ds
    .map((x, i) => ({ x, i, k: khoa(x) }))
    .sort((a, b) => soKhoa(a.k, b.k, giam) || a.i - b.i)
    .map((r) => r.x)
}

const THU_TU_TT = new Map<string, number>(VTL_TT.map((t, i) => [t, i]))

function khoaVatTu(h: HangVt, cot: CotXep, homNay: string): Khoa {
  const v = h.v
  switch (cot) {
    case 'ma':
      return chu(v.ma[0]?.code)
    case 'ten':
      return chu(h.r?.ten ?? v.ten)
    case 'can':
      return so(v.can)
    case 'dat':
      return v.dat > EPS ? co(v.dat) : TRONG
    case 'con':
      return v.con != null && v.con > EPS ? co(v.con) : TRONG
    case 'thieu':
      return so(phanTramThieu(v))
    case 've':
      return v.ve > EPS ? co(v.ve) : TRONG
    case 'chua_ve': {
      const x = chuaVeVtl(v)
      return x > EPS ? co(x) : TRONG
    }
    case 'hen': {
      const hv = henVeVtl(v, homNay)
      // Có ngày hẹn đứng trước, rồi "chưa hẹn", cuối cùng là vật tư không còn đơn chờ về.
      if (hv.loai === 'khong') return TRONG
      if (hv.loai === 'chua_hen') return { bac: 1, gt: 0 }
      return co(hv.ngay)
    }
    case 'tt':
      return co(THU_TU_TT.get(v.tt) ?? 99)
    case 'ton':
      return so(v.ton)
    case 'viec': {
      const k = viecCua(v.tt)
      return k ? co(VTL_VIEC.indexOf(k)) : TRONG
    }
    case 'ncc':
      return chu(nccGanNhat(v)?.ten)
    case 'mua':
      return chu(nguoiMuaCua(v)?.ten)
    default:
      return TRONG
  }
}

/**
 * Hàng vật tư ĐANG BÀY của ba chế độ Cần đặt · Gắn mã · Tất cả: lọc bằng `locHang` rồi
 * xếp. `phang` = lưới bỏ hàng nhóm (đang xếp theo một cột).
 */
export function hangBay(
  ds: HangVt[],
  loc: LocHang,
  xep: Xep | null,
  homNay: string,
): { hang: HangVt[]; phang: boolean; xep: Xep | null } {
  const bay = locHang(ds, loc, homNay)
  const x = xepHieuLuc(xep, cheDoCua(loc.xem, false))
  if (!x) return { hang: bay, phang: false, xep: null }
  return {
    hang: xepBen(bay, (h) => khoaVatTu(h, x.cot, homNay), x.giam),
    phang: true,
    xep: x,
  }
}

// ── chế độ Hàng về ───────────────────────────────────────────────────────────

/** Hẹn của MỘT đơn còn chờ về: chưa ghi ngày, đã quá `soNgay` ngày, hay còn `soNgay` ngày. */
export type HenDon =
  { loai: 'chua_hen' } | { loai: 'tre' | 'con'; ngay: string; soNgay: number }

export function henCuaDon(d: Pick<VtlDonCuaVt, 'hen'>, homNay: string): HenDon {
  if (!d.hen) return { loai: 'chua_hen' }
  const k = soNgayToi(homNay, d.hen)
  return k < 0
    ? { loai: 'tre', ngay: d.hen, soNgay: -k }
    : { loai: 'con', ngay: d.hen, soNgay: k }
}

export const NCC_TRONG = 'Chưa ghi nhà cung cấp'

/** Một dòng của chế độ Hàng về: MỘT vật tư trên MỘT đơn đã gửi còn chưa về đủ. */
export type DongVe = {
  /** `<khoá vật tư>|<id đơn>`. */
  id: string
  v: VtlVatTu
  /** Tên bày: tên dòng bảng kê trên tờ sản phẩm, tên vật tư trên tờ Cả lệnh. */
  ten: string
  quyCach: string | null
  nhom: string
  don: VtlDonCuaVt
  /** Số của đơn này còn chưa về (đặt − đã về). */
  chuaVe: number
  /** Tên nhà cung cấp đã bỏ loại hình doanh nghiệp — tên của hàng nhóm. */
  ncc: string
  nccDay: string
  hen: HenDon
}

/**
 * Dòng Hàng về của một tờ. Lấy từ hàng của tờ đang xem (`hangCuaSp` / `hangCaLenh`): vật tư
 * có hai dòng bảng kê trong cùng một sản phẩm chỉ tính MỘT lần — đơn đặt cho vật tư, không
 * cho dòng bảng kê.
 */
export function dongVeCua(ds: HangVt[], homNay: string): DongVe[] {
  const out: DongVe[] = []
  const roi = new Set<string>()
  for (const h of ds) {
    if (roi.has(h.v.key)) continue
    roi.add(h.v.key)
    for (const d of h.v.don) {
      if (!donChoVe(d)) continue
      const day = (d.ncc ?? '').trim()
      out.push({
        id: `${h.v.key}|${d.po_id}`,
        v: h.v,
        ten: h.r?.ten ?? h.v.ten,
        quyCach: h.r?.quyCach ?? null,
        nhom: h.nhom,
        don: d,
        chuaVe: tron6(d.qty - d.ve),
        ncc: day ? tenNccGon(day) : NCC_TRONG,
        nccDay: day || NCC_TRONG,
        hen: henCuaDon(d, homNay),
      })
    }
  }
  return out
}

/** Lọc phụ của chế độ Hàng về: đơn trễ hẹn, hoặc đơn chưa ghi ngày hẹn. */
export type LocHen = 'tat_ca' | 'tre' | 'chua_hen'
export const locHenHopLe = (s: string | null | undefined): LocHen =>
  s === 'tre' || s === 'chua_hen' ? s : 'tat_ca'

export type LocVe = { nhom: string; q: string; hen: LocHen }

const khoaTimVe = (r: DongVe): string =>
  khongDauVtl(
    [
      r.ten,
      r.quyCach ?? '',
      r.v.ten,
      ...r.v.ma.map((m) => m.code),
      r.don.po_code,
      r.nccDay,
    ].join(' '),
  )

export function locDongVe(ds: DongVe[], loc: LocVe): DongVe[] {
  const tu = khongDauVtl(loc.q.trim())
  return ds.filter((r) => {
    if (loc.hen !== 'tat_ca' && r.hen.loai !== loc.hen) return false
    if (loc.nhom && r.nhom !== loc.nhom) return false
    return !tu || khoaTimVe(r).includes(tu)
  })
}

/**
 * Số của chế độ Hàng về. Đơn đếm theo MÃ ĐƠN (một đơn nhiều vật tư là nhiều dòng, một
 * đơn); ngày hẹn là của đơn nên một đơn không thể vừa trễ vừa chưa hẹn.
 */
export type DemVe = {
  dong: number
  /** Vật tư còn hàng chưa về. */
  vatTu: number
  /** Trong đó: vật tư có ít nhất một đơn đã quá ngày hẹn. */
  vatTuTre: number
  don: number
  donTre: number
  donChuaHen: number
}

export function demDongVe(ds: DongVe[]): DemVe {
  const vt = new Set<string>()
  const vtTre = new Set<string>()
  const don = new Set<string>()
  const tre = new Set<string>()
  const chuaHen = new Set<string>()
  for (const r of ds) {
    vt.add(r.v.key)
    don.add(r.don.po_id)
    if (r.hen.loai === 'tre') {
      tre.add(r.don.po_id)
      vtTre.add(r.v.key)
    } else if (r.hen.loai === 'chua_hen') chuaHen.add(r.don.po_id)
  }
  return {
    dong: ds.length,
    vatTu: vt.size,
    vatTuTre: vtTre.size,
    don: don.size,
    donTre: tre.size,
    donChuaHen: chuaHen.size,
  }
}

/**
 * Điểm trễ để xếp "trễ nhiều nhất trước": đơn quá hẹn (số ngày trễ) → hẹn hôm nay (0) →
 * chưa ghi hẹn → đơn còn hạn, hạn gần trước. Chưa ghi hẹn đứng trên đơn còn hạn vì nó là
 * việc phải làm (gọi hỏi ngày), còn đơn có hạn thì chỉ chờ.
 */
export const diemTre = (h: HenDon): number =>
  h.loai === 'chua_hen' ? -0.5 : h.loai === 'tre' ? h.soNgay : -h.soNgay

function khoaDongVe(r: DongVe, cot: CotXep): Khoa {
  switch (cot) {
    case 'ma':
      return chu(r.v.ma[0]?.code)
    case 'ten':
      return chu(r.ten)
    case 'chua_ve':
      return co(r.chuaVe)
    case 'don':
      return chu(r.don.po_code)
    case 'ngay':
      return chu(r.don.ngay)
    case 'hen':
      return r.hen.loai === 'chua_hen' ? TRONG : co(r.hen.ngay)
    case 'tre':
      return co(diemTre(r.hen))
    case 'mua':
      return chu(r.don.nguoi)
    default:
      return TRONG
  }
}

/** Xếp dòng Hàng về; `xep` null hoặc gọi cột không có ở chế độ này = trễ nhiều nhất trước. */
export function xepDongVe(ds: DongVe[], xep: Xep | null): DongVe[] {
  const x = xepHieuLuc(xep, 've') ?? { cot: 'tre' as const, giam: true }
  return xepBen(ds, (r) => khoaDongVe(r, x.cot), x.giam)
}

export type NhomNcc = {
  ncc: string
  nccDay: string
  ds: DongVe[]
  soDon: number
  /** Số ngày trễ lớn nhất trong nhóm; 0 = không đơn nào trễ. */
  treMax: number
  /** Số ĐƠN chưa ghi ngày hẹn. */
  chuaHen: number
}

/**
 * Gom dòng đã xếp theo nhà cung cấp, GIỮ thứ tự gặp: nhóm có dòng đứng đầu lên trước,
 * trong nhóm theo đúng thứ tự xếp — một cuộc gọi xử lý được cả nhóm.
 */
export function gomTheoNcc(ds: DongVe[]): NhomNcc[] {
  const theo = new Map<string, DongVe[]>()
  for (const r of ds) {
    const k = r.nccDay
    const cu = theo.get(k)
    if (cu) cu.push(r)
    else theo.set(k, [r])
  }
  return [...theo.values()].map((nhom) => {
    const dem = demDongVe(nhom)
    return {
      ncc: nhom[0].ncc,
      nccDay: nhom[0].nccDay,
      ds: nhom,
      soDon: dem.don,
      treMax: Math.max(0, ...nhom.map((r) => (r.hen.loai === 'tre' ? r.hen.soNgay : 0))),
      chuaHen: dem.donChuaHen,
    }
  })
}

/** Dòng Hàng về đang bày: lọc, xếp, rồi gom theo nhà cung cấp. */
export function hangVeBay(
  ds: DongVe[],
  loc: LocVe,
  xep: Xep | null,
): { dong: DongVe[]; nhom: NhomNcc[] } {
  const nhom = gomTheoNcc(xepDongVe(locDongVe(ds, loc), xep))
  return { dong: nhom.flatMap((g) => g.ds), nhom }
}

/**
 * Số về HÀNG CHƯA VỀ của màn Tổng quan: cả lệnh (mỗi vật tư một lần) và từng sản phẩm —
 * đúng `demDongVe` trên đúng dòng của chế độ Hàng về, nên bấm sang là thấy cùng con số.
 * `giu`: phép lọc dòng của màn (lọc theo người phụ trách đơn — bản rà 8 bước 4).
 */
export function tongQuanVe(
  kq: Pick<VtlKetQua, 'sp' | 'dong' | 'vatTu'>,
  homNay: string,
  giu: (ds: DongVe[]) => DongVe[] = (ds) => ds,
): { lenh: DemVe; sp: Record<string, DemVe> } {
  return {
    lenh: demDongVe(giu(dongVeCua(hangCaLenh(kq), homNay))),
    sp: Object.fromEntries(
      kq.sp.map((s) => [s.id, demDongVe(giu(dongVeCua(hangCuaSp(kq, s.id), homNay)))]),
    ),
  }
}
