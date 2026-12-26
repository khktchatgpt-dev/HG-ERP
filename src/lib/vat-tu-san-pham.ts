import {
  conPhaiDat,
  khoaTimVtl,
  khongDauVtl,
  locCua,
  locTrong,
  ngayVtl,
  soVtl,
  tron6,
  viecCua,
  viecTrong,
  xepVatTu,
  type VtlDonCuaVt,
  type VtlDong,
  type VtlKetQua,
  type VtlLoc,
  type VtlVatTu,
  type VtlViec,
} from '@/lib/vat-tu-theo-lenh'

/**
 * MÀN ② "Vật tư của sản phẩm" và MÀN ③ "Một vật tư trong lệnh" (bản vẽ 7, duyệt
 * 25/12/2026: https://claude.ai/artifact/SG827M6sMpvVXvLqBXEBpB) — logic thuần, có test.
 *
 * Hai màn dùng CHUNG các hàm dưới đây nên không thể bày khác nhau: thứ tự hàng của lưới
 * (màn ②) cũng là thứ tự "vật tư trước / sau" của màn ③; phép lọc trên lưới cũng là phép
 * lọc mà màn ③ đi theo khi sang dòng kế; "Hẹn về" và "Đặt thêm" tính một chỗ.
 *
 * Không có cách tính số nào mới: cần · đã đặt · đã về · tình trạng lấy nguyên từ
 * `tinhVatTuLenh`. Ở đây chỉ thêm hai số SUY RA từ chúng (Chưa về, Hẹn về).
 */

const EPS = 1e-9

/** Ô lọc tình trạng của lưới: tất cả, hoặc một ô của `VTL_LOC` (cùng ô với màn Tổng quan). */
export type XemVt = 'tat_ca' | VtlLoc

// ── hẹn về ───────────────────────────────────────────────────────────────────

/** Đơn đã gửi (không phải nháp) mà vật tư này còn chưa về đủ. */
export const donChoVe = (d: Pick<VtlDonCuaVt, 'nhap' | 'qty' | 've'>): boolean =>
  !d.nhap && d.qty - d.ve > EPS

/** Chưa về = Đã đặt − Đã về, không âm (đơn nháp không nằm trong Đã đặt). */
export const chuaVeVtl = (v: Pick<VtlVatTu, 'dat' | 've'>): number =>
  Math.max(tron6(v.dat - v.ve), 0)

const ngayUtc = (iso: string) =>
  Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))

/** Số ngày từ `tu` tới `den` (yyyy-mm-dd); âm khi `den` đã qua. */
export const soNgayToi = (tu: string, den: string): number =>
  Math.round((ngayUtc(den) - ngayUtc(tu)) / 86_400_000)

/**
 * Hẹn về của một vật tư = ngày hẹn SỚM NHẤT trong các đơn đã gửi còn chưa về đủ.
 *  · `khong`    — không còn đơn nào đang chờ về (chưa đặt, chỉ có đơn nháp, hoặc về đủ);
 *  · `chua_hen` — có đơn đang chờ về nhưng chưa đơn nào ghi ngày hẹn;
 *  · `tre`      — ngày hẹn sớm nhất đã qua `soNgay` ngày;
 *  · `con`      — còn `soNgay` ngày nữa (0 = hẹn hôm nay).
 */
export type HenVe =
  | { loai: 'khong' }
  | { loai: 'chua_hen'; soDon: number }
  | { loai: 'tre' | 'con'; ngay: string; soNgay: number; soDon: number }

export function henVeVtl(v: Pick<VtlVatTu, 'don'>, homNay: string): HenVe {
  const mo = v.don.filter(donChoVe)
  if (mo.length === 0) return { loai: 'khong' }
  const hen = mo
    .map((d) => d.hen)
    .filter((x): x is string => !!x)
    .sort()
  if (hen.length === 0) return { loai: 'chua_hen', soDon: mo.length }
  const k = soNgayToi(homNay, hen[0])
  return k < 0
    ? { loai: 'tre', ngay: hen[0], soNgay: -k, soDon: mo.length }
    : { loai: 'con', ngay: hen[0], soNgay: k, soDon: mo.length }
}

/** Chữ của ô "Hẹn về": "03/12 trễ 22 ngày" · "31/12 còn 6 ngày" · "chưa hẹn" · "". */
export function chuHenVe(h: HenVe): string {
  if (h.loai === 'khong') return ''
  if (h.loai === 'chua_hen') return 'chưa hẹn'
  if (h.loai === 'tre') return `${ngayVtl(h.ngay)} trễ ${h.soNgay} ngày`
  return h.soNgay === 0
    ? `${ngayVtl(h.ngay)} hôm nay`
    : `${ngayVtl(h.ngay)} còn ${h.soNgay} ngày`
}

/** Hẹn của MỘT đơn (bảng Đơn mua của màn ③) — cùng chữ với ô "Hẹn về" của lưới. */
export function chuHenDon(
  d: VtlDonCuaVt,
  homNay: string,
): { chu: string; loai: HenVe['loai'] } {
  if (!donChoVe(d)) return { chu: d.hen ? ngayVtl(d.hen) : '', loai: 'khong' }
  const h = henVeVtl({ don: [d] }, homNay)
  return { chu: chuHenVe(h), loai: h.loai }
}

// ── hàng của lưới ────────────────────────────────────────────────────────────

/**
 * Một hàng của lưới màn ②. Tờ của sản phẩm: mỗi DÒNG bảng kê một hàng (`r`), kèm vật tư
 * mức lệnh của nó (`v`) — số hàng vì thế bằng đúng con số "n / tổng" của màn Tổng quan.
 * Tờ Cả lệnh: mỗi vật tư một hàng, `r` trống.
 */
export type HangVt = { id: string; v: VtlVatTu; r: VtlDong | null; nhom: string }

/** Xếp theo nhóm (nhóm nào gặp trước đứng trước), giữ thứ tự trong nhóm. */
function theoNhom(ds: HangVt[]): HangVt[] {
  const thuTu = new Map<string, number>()
  for (const h of ds) if (!thuTu.has(h.nhom)) thuTu.set(h.nhom, thuTu.size)
  return ds
    .map((h, i) => ({ h, i }))
    .sort((a, b) => thuTu.get(a.h.nhom)! - thuTu.get(b.h.nhom)! || a.i - b.i)
    .map((x) => x.h)
}

/** Hàng của tờ một sản phẩm: theo thứ tự bảng kê, gom theo nhóm. */
export function hangCuaSp(kq: Pick<VtlKetQua, 'dong' | 'vatTu'>, spId: string): HangVt[] {
  const vtBy = new Map(kq.vatTu.map((v) => [v.key, v]))
  const out: HangVt[] = []
  for (const r of kq.dong) {
    if (r.sp_id !== spId) continue
    const v = vtBy.get(r.vt)
    if (v) out.push({ id: r.id, v, r, nhom: r.nhom })
  }
  return theoNhom(out)
}

/** Hàng của tờ Cả lệnh: gom theo nhóm, trong nhóm việc phải làm đứng trước (`xepVatTu`). */
export function hangCaLenh(kq: Pick<VtlKetQua, 'vatTu'>): HangVt[] {
  const nhomTruoc: HangVt[] = kq.vatTu.map((v) => ({
    id: v.key,
    v,
    r: null,
    nhom: v.nhom,
  }))
  const thuTu = new Map<string, number>()
  for (const h of nhomTruoc) if (!thuTu.has(h.nhom)) thuTu.set(h.nhom, thuTu.size)
  return [...nhomTruoc].sort(
    (a, b) => thuTu.get(a.nhom)! - thuTu.get(b.nhom)! || xepVatTu(a.v, b.v),
  )
}

export type LocHang = {
  xem: XemVt
  /** '' = mọi nhóm. */
  nhom: string
  /** Ô tìm: mã, tên vật tư, quy cách, số đơn, nhà cung cấp. */
  q: string
  /** Chỉ hàng có đơn đã quá ngày hẹn. */
  tre: boolean
  /**
   * Một VIỆC trong ô "Còn phải đặt" (đặt thêm · gửi đơn nháp · xem tồn kho) — chỉ có
   * nghĩa khi `xem === 'con'`; ở ô khác thì bỏ qua.
   */
  viec?: VtlViec | null
  /** Chỉ vật tư còn phải đặt mà tồn kho đủ bù phần chưa đặt (`tonDuBu`). */
  duBu?: boolean
}

/**
 * TỒN KHO ĐỦ BÙ (bản rà 8 bước 6): vật tư còn phải đặt mà tồn của mã ≥ phần chưa đặt —
 * ứng viên để đánh dấu "không phải đặt, dùng tồn kho". Tồn là của mã ở MỌI lệnh, chưa
 * giữ riêng cho lệnh này: đây là gợi ý cho người mua xem, không tự trừ vào số chưa đặt.
 */
export const tonDuBu = (v: Pick<VtlVatTu, 'tt' | 'ton' | 'con'>): boolean =>
  conPhaiDat(v.tt) && v.ton != null && (v.con ?? 0) > EPS && v.ton >= (v.con ?? 0) - EPS

export const LOC_TRONG: LocHang = { xem: 'tat_ca', nhom: '', q: '', tre: false }

const khoaTimHang = (h: HangVt): string =>
  `${khongDauVtl(`${h.r?.ten ?? ''} ${h.r?.quyCach ?? ''}`)} ${khoaTimVtl(h.v)}`

/** Lọc hàng — MỘT hàm cho lưới màn ② và cho "vật tư trước / sau" của màn ③. */
export function locHang(ds: HangVt[], loc: LocHang, homNay: string): HangVt[] {
  const tu = khongDauVtl(loc.q.trim())
  return ds.filter((h) => {
    if (loc.xem !== 'tat_ca' && locCua(h.v.tt) !== loc.xem) return false
    if (loc.xem === 'con' && loc.viec && viecCua(h.v.tt) !== loc.viec) return false
    if (loc.duBu && !tonDuBu(h.v)) return false
    if (loc.nhom && h.nhom !== loc.nhom) return false
    if (loc.tre && henVeVtl(h.v, homNay).loai !== 'tre') return false
    return !tu || khoaTimHang(h).includes(tu)
  })
}

/**
 * Số trên các ô lọc: các ô tình trạng, ba việc trong ô "Còn phải đặt" (cộng lại bằng
 * `loc.con`), và số hàng có đơn trễ hẹn.
 */
export function demHang(
  ds: HangVt[],
  homNay: string,
): {
  loc: Record<VtlLoc, number>
  viec: Record<VtlViec, number>
  tre: number
  chuaHen: number
  /** Vật tư còn phải đặt mà tồn kho đủ bù — số của ô "Tồn kho đủ bù" (nằm trong `loc.con`). */
  duBu: number
} {
  const loc = locTrong()
  const viec = viecTrong()
  let tre = 0
  let chuaHen = 0
  let duBu = 0
  for (const h of ds) {
    loc[locCua(h.v.tt)] += 1
    if (tonDuBu(h.v)) duBu += 1
    const k = viecCua(h.v.tt)
    if (k) viec[k] += 1
    const hv = henVeVtl(h.v, homNay).loai
    if (hv === 'tre') tre += 1
    else if (hv === 'chua_hen') chuaHen += 1
  }
  return { loc, viec, tre, chuaHen, duBu }
}

/** Khoá vật tư theo thứ tự hàng, mỗi vật tư một lần — danh sách "trước / sau" của màn ③. */
export function khoaTheoThuTu(ds: HangVt[]): string[] {
  const out: string[] = []
  const co = new Set<string>()
  for (const h of ds) {
    if (co.has(h.v.key)) continue
    co.add(h.v.key)
    out.push(h.v.key)
  }
  return out
}

// ── đặt thêm ─────────────────────────────────────────────────────────────────

/**
 * Vật tư này có đặt thêm được từ màn theo dõi không, và đặt bao nhiêu. Số đặt thêm =
 * Chưa đặt − phần đơn nháp đang giữ: đã có đơn nháp đủ thì việc là GỬI đơn đó, không
 * phải lập thêm đơn. Cần có mã kho đã chọn — trang Soạn đơn nhận mã, không nhận tên.
 */
export type DatThem =
  { duoc: true; ma: string; sl: number; dvt: string } | { duoc: false; lyDo: string }

export function datThemVtl(v: VtlVatTu): DatThem {
  if (v.can == null) return { duoc: false, lyDo: v.khongSo ?? 'Không so được số cần' }
  if (v.tt === 'khong_dat')
    return {
      duoc: false,
      lyDo: 'Đã đánh dấu không phải đặt — bỏ dấu ở trang vật tư rồi đặt',
    }
  const con = v.con ?? 0
  if (con <= EPS) return { duoc: false, lyDo: 'Đã đặt đủ số cần' }
  const sl = tron6(con - v.nhap)
  if (sl <= EPS)
    return {
      duoc: false,
      lyDo: `Đơn nháp đã có ${soVtl(v.nhap)} ${v.dvtCan} — gửi đơn nháp đó`,
    }
  if (v.ma.length === 0)
    return { duoc: false, lyDo: 'Chưa gắn mã kho — gắn mã ở Bảng kê mua rồi đặt' }
  return { duoc: true, ma: v.ma[0].code, sl, dvt: v.dvtCan }
}

/**
 * Đường tới trang Soạn đơn mua mở sẵn lệnh, mã và số lượng còn thiếu
 * (`/mua-hang/don/moi?lsx=&vt=A,B&sl=1,2` — trang đó đã nhận sẵn ba tham số này). Hai vật
 * tư cùng một mã (mã dùng cho nhiều cỡ) cộng thành một dòng. Trả null khi không có gì đặt.
 */
export function duongDatThem(lsxId: string, ds: VtlVatTu[]): string | null {
  const theoMa = new Map<string, number>()
  for (const v of ds) {
    const d = datThemVtl(v)
    if (d.duoc) theoMa.set(d.ma, tron6((theoMa.get(d.ma) ?? 0) + d.sl))
  }
  if (theoMa.size === 0) return null
  const u = new URLSearchParams()
  u.set('lsx', lsxId)
  u.set('vt', [...theoMa.keys()].join(','))
  u.set('sl', [...theoMa.values()].join(','))
  return `/mua-hang/don/moi?${u.toString()}`
}
