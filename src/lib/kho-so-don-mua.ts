import { ngayQua } from './npl-theo-lenh'
import { tinhDon, type KdDong, type KdTinh } from './kho-don-theo-lenh'
import { chuanCo, normalizeSearch, searchTokens } from './search-text'

/**
 * KHO · SỔ ĐƠN MUA (B1, 07/12/2026 — bản vẽ
 * https://claude.ai/artifact/1YfP3gef9pt79kv2j7NM6u, Q1–Q6 + V1–V3 duyệt theo
 * đề xuất). Logic thuần — trang server, màn client và file Excel dùng CHUNG nên
 * số trên tab, số dòng lưới và số dòng Excel không thể lệch nhau.
 *
 * Câu màn trả lời: "trong mọi đơn mua đã duyệt, đơn nào tôi cần động vào, và đơn
 * X giờ ra sao?". Một dòng = MỘT đơn (khác "Đơn mua theo lệnh": một dòng = một
 * lệnh) — gồm cả đơn ngoài lệnh và đơn đã về đủ, hai thứ màn theo lệnh không bày.
 *
 * Tình trạng đơn qua `tinhDon` — CÙNG hàm với Đơn mua theo lệnh, trên số đã về
 * đã trừ khu chờ (`apKhuCho`, quy tắc 06/12: hàng hỏng chưa tính là đã về).
 *
 * ĐƠN NHÁP / CHỜ DUYỆT (22/12/2026, chủ dự án: "cho Kho xem thêm thông tin đơn
 * nháp để chuẩn bị") vào sổ, CHỈ XEM — đổi quyết định 03/12 (Kho không thấy nháp).
 * Tab riêng "Nháp · chờ duyệt" (ẩn khi 0) và có trong "Tất cả" để ô tìm gõ mã đơn
 * nháp vẫn ra; xếp CUỐI vì Kho chưa làm gì được với chúng. Nhận hàng vẫn khoá ở
 * trang đơn (`lyDoKhoaNhan`: "chưa được duyệt nên chưa nhận được").
 */

export type SdmDong = {
  /** Id dòng đơn — bấm dòng khớp thì trang đơn tô sáng đúng dòng này. */
  id: string
  ma: string
  ten: string
  dvt: string
  dat: number
  /** Đã về — đã trừ hàng đang ở khu chờ. */
  ve: number
  /** Còn chờ NCC giao (0 khi đã chốt thiếu). */
  con: number
  /** Đang ở khu chờ (hỏng / sai chưa xử lý). */
  khu_cho: number
  nhom: string | null
  quy_cach?: string | null
  ghi_chu?: string | null
}

export type SdmDon = {
  id: string
  code: string
  status: string
  /** Mã lệnh: lệnh chính trước, rồi lệnh đi kèm. Rỗng = đơn ngoài lệnh. */
  lenh: string[]
  ncc: string
  hen: string | null
  tinh: KdTinh
  /** Số ngày quá hẹn — chỉ đơn NCC đã xác nhận mà còn chờ (luật của Đơn mua theo lệnh). */
  tre: number | null
  dong_du: number
  dong_tong: number
  /** Số sự cố còn mở. */
  su_co: number
  phieu: number
  /** Ngày phiếu nhập gần nhất (YYYY-MM-DD). */
  phieu_cuoi: string | null
  /** Người phụ trách đơn (`assigned_to`, đơn cũ chưa giao thì người lập). */
  nguoi: string
  /** Chức danh + số điện thoại của người phụ trách — để Kho gọi khi hàng vướng. */
  nguoi_chuc: string | null
  nguoi_sdt: string | null
  /** Số phiếu giao của NCC (trên đơn + trên các phiếu nhập) — cho ô tìm. */
  so_ncc: string[]
  dong: SdmDong[]
}

/** Nguyên liệu thô cho `buildSoDonMua` — service đổ từ các repo vào. */
export type SdmVao = {
  dons: {
    id: string
    code: string
    status: string
    expected_at: string | null
    lenh: string[]
    ncc: string
    nguoi: string
    nguoi_chuc?: string | null
    nguoi_sdt?: string | null
    so_ncc: string | null
  }[]
  dongs: {
    id: string
    po_id: string
    ma: string
    ten: string
    dvt: string
    qty: number
    received: number
    closed: boolean
    khu_cho: number
    nhom: string | null
    quy_cach?: string | null
    ghi_chu?: string | null
  }[]
  /** Phiếu nhập còn hiệu lực (phiếu đã đảo đã bỏ) theo đơn. */
  phieu: Map<string, { date: string; so_ncc: string | null }[]>
  /** Số sự cố còn mở theo đơn. */
  suCo: Map<string, number>
  today: string
}

const EPS = 1e-9
const NCC_XAC_NHAN = new Set(['confirmed', 'in_transit', 'partial'])

export function buildSoDonMua(v: SdmVao): SdmDon[] {
  const dongByPo = new Map<string, SdmVao['dongs']>()
  for (const d of v.dongs) dongByPo.set(d.po_id, [...(dongByPo.get(d.po_id) ?? []), d])
  const out: SdmDon[] = []
  for (const d of v.dons) {
    const phieu = v.phieu.get(d.id) ?? []
    const raw = dongByPo.get(d.id) ?? []
    // Đơn huỷ chỉ vào sổ khi CÒN HÀNG của nó trong kho (đã về hoặc ở khu chờ, Q2).
    // Huỷ mà hàng đã trả NCC / đảo hết thì không còn gì để Kho làm — bỏ.
    if (d.status === 'cancelled' && !raw.some((x) => x.received > EPS || x.khu_cho > EPS))
      continue
    const kd: KdDong[] = raw.map((x) => ({
      id: x.id,
      ma: x.ma,
      ten: x.ten,
      dvt: x.dvt,
      dat: x.qty,
      ve: x.received,
      thieu: x.closed ? 0 : Math.max(x.qty - x.received, 0),
      closed: x.closed,
      chia: false,
    }))
    const tinh = tinhDon(d.status, kd)
    const qua = d.expected_at ? ngayQua(d.expected_at, v.today) : 0
    const tre =
      (tinh === 'mot_phan' || tinh === 'chua_ve') && NCC_XAC_NHAN.has(d.status) && qua > 0
        ? qua
        : null
    out.push({
      id: d.id,
      code: d.code,
      status: d.status,
      lenh: d.lenh,
      ncc: d.ncc,
      hen: d.expected_at,
      tinh,
      tre,
      dong_du: kd.filter((x) => x.thieu <= EPS).length,
      dong_tong: kd.length,
      su_co: v.suCo.get(d.id) ?? 0,
      phieu: phieu.length,
      phieu_cuoi: phieu.reduce<string | null>(
        (m, p) => (!m || p.date > m ? p.date : m),
        null,
      ),
      nguoi: d.nguoi,
      nguoi_chuc: d.nguoi_chuc ?? null,
      nguoi_sdt: d.nguoi_sdt ?? null,
      so_ncc: [
        ...new Set(
          [d.so_ncc, ...phieu.map((p) => p.so_ncc)].filter((x): x is string => !!x),
        ),
      ],
      dong: raw.map((x, i) => ({
        id: x.id,
        ma: x.ma,
        ten: x.ten,
        dvt: x.dvt,
        dat: x.qty,
        ve: x.received,
        con: kd[i].thieu,
        khu_cho: x.khu_cho,
        nhom: x.nhom,
        quy_cach: x.quy_cach ?? null,
        ghi_chu: x.ghi_chu ?? null,
      })),
    })
  }
  return out
}

// ── Rổ (tab) ──────────────────────────────────────────────────────────────

export type SdmRo = 'chua_dat' | 'chua_ve' | 'mot_phan' | 'khu_cho' | 'du' | 'huy' | 'all'
/** Thứ tự tab = thứ tự vòng đời đơn: nháp → chưa về → một phần → đủ. */
export const SDM_RO: readonly SdmRo[] = [
  'chua_dat',
  'chua_ve',
  'mot_phan',
  'khu_cho',
  'du',
  'huy',
  'all',
]
export const SDM_RO_NHAN: Record<SdmRo, string> = {
  chua_dat: 'Nháp · chờ duyệt',
  chua_ve: 'Chưa về',
  mot_phan: 'Về một phần',
  khu_cho: 'Có khu chờ / sự cố',
  du: 'Về đủ',
  huy: 'Đã huỷ còn hàng',
  all: 'Tất cả',
}

/** Dòng nào đang có hàng ở khu chờ. */
export const coKhuCho = (d: SdmDon) => d.dong.some((x) => x.khu_cho > EPS)

/** Đơn thuộc rổ nào. "Có khu chờ / sự cố" CHÉO các rổ khác (một đơn ở hai tab). */
export function trongRo(d: SdmDon, ro: SdmRo): boolean {
  switch (ro) {
    case 'all':
      return true
    case 'khu_cho':
      return coKhuCho(d) || d.su_co > 0
    default:
      return d.tinh === ro
  }
}

export function demRo(ds: readonly SdmDon[]): Record<SdmRo, number> {
  return Object.fromEntries(
    SDM_RO.map((r) => [r, ds.filter((d) => trongRo(d, r)).length]),
  ) as Record<SdmRo, number>
}

/** Tab chỉ hiện khi có đơn hoặc đang đứng: nháp, khu chờ, huỷ. */
const RO_AN_KHI_0: ReadonlySet<SdmRo> = new Set(['chua_dat', 'khu_cho', 'huy'])

/** Tab nào bày: tab ở `RO_AN_KHI_0` chỉ hiện khi có đơn hoặc đang đứng. */
export function roHien(dem: Record<SdmRo, number>, dangDung: SdmRo): SdmRo[] {
  return SDM_RO.filter((r) => !RO_AN_KHI_0.has(r) || dem[r] > 0 || r === dangDung)
}

// ── Lọc ───────────────────────────────────────────────────────────────────

/** Giá trị lọc Lệnh cho đơn ngoài lệnh. */
export const NGOAI_LENH = '__ngoai__'

export type SdmKy = '' | '7' | '30' | '90'

export type SdmLoc = {
  q: string
  /** '' = mọi lệnh · `NGOAI_LENH` · một mã lệnh. */
  lenh: string
  ncc: string
  nhom: string
  nguoi: string
  /** Có phiếu nhập trong N ngày qua ('' = mọi lúc). */
  ky: SdmKy
}

export const LOC_TRONG: SdmLoc = { q: '', lenh: '', ncc: '', nhom: '', nguoi: '', ky: '' }

export const dangLoc = (l: SdmLoc) =>
  !!(l.q.trim() || l.lenh || l.ncc || l.nhom || l.nguoi || l.ky)

/**
 * TÌM TRONG MỘT ĐƠN (11/12/2026, Kho: "tìm tên vật tư ra cả đơn không có vật tư
 * đó"). Trước đây mọi chữ dò trên CẢ ĐƠN GỘP LẠI — "xốp D16 920" khớp đơn có "xốp"
 * ở dòng này, "D16" ở dòng khác, "920" trong mã lệnh. Nay xét theo bậc:
 *
 *   1. Có dòng chứa ĐỦ mọi chữ (mã + tên vật tư) → khớp, bày các dòng đó.
 *   2. Mọi chữ nằm ở trường của đơn (mã đơn, NCC, lệnh, số phiếu NCC) → khớp cả
 *      đơn, không bày dòng nào.
 *   3. Trộn ("PO-0323 xốp", "Phúc Lâm D16"): chữ nào không có trong dòng thì phải
 *      nằm ở trường của đơn VÀ đủ "nặng" — có chữ cái và dài ≥ 3, hoặc toàn số mà
 *      dài ≥ 4. Không thì "phi 6" ăn số 6 trong "PO-2026-…" rồi bày mọi dòng
 *      "phi 8"; "xốp D16 920" ăn số phiếu NCC "PG-920" rồi bày dòng D16 1500.
 *
 * 30/12/2026 (hàng về không có số đơn, chỉ biết tên hàng + NCC): dòng tính cả QUY
 * CÁCH; không gì khớp mới xét tới GHI CHÚ (đầy số nên dễ trúng nhầm); chữ thuần hai
 * ký tự cũng "nặng" — không thì "hà bắc xốp", "an khương túi" không ra gì.
 */
const nangTu = (t: string) =>
  /^[a-z]+$/.test(t) ? t.length >= 2 : /[a-z]/.test(t) ? t.length >= 3 : t.length >= 4
/**
 * Từ khoá phải ĐỨNG ĐẦU một từ / một con số (đo 11/12: "phi 6" từng ra 23 đơn —
 * phi 16, 0.6 ly, "gra-phi-t", "Dol-phi-n"):
 *   · bắt đầu bằng chữ cái → chữ đứng trước không phải chữ cái ("phi" khớp
 *     "phi 6", "Ø-phi" nhưng không khớp "graphit"); sau chữ số thì được ("x40");
 *   · bắt đầu bằng chữ số → trước nó không phải chữ số / dấu thập phân ("6" khớp
 *     "phi 6", "6m", "BL6x20", "SON0112" khi gõ "0112"; không khớp "16", "0.6").
 */
export function coTu(hay: string, t: string): boolean {
  const truocCam = /^\d/.test(t) ? /[\d.,]/ : /[a-z]/
  for (let i = hay.indexOf(t); i >= 0; i = hay.indexOf(t, i + 1))
    if (i === 0 || !truocCam.test(hay[i - 1])) return true
  return false
}
export function timTrongDon(d: SdmDon, q: string): { khop: boolean; dong: SdmDong[] } {
  const toks = searchTokens(chuanCo(q), 8)
  if (toks.length === 0) return { khop: true, dong: [] }
  const chu = d.dong.map((x) =>
    normalizeSearch(chuanCo(`${x.ma} ${x.ten} ${x.quy_cach ?? ''}`)),
  )
  const du = d.dong.filter((_, i) => toks.every((t) => coTu(chu[i], t)))
  if (du.length) return { khop: true, dong: du }
  const truong = normalizeSearch([d.code, d.ncc, ...d.lenh, ...d.so_ncc].join(' '))
  if (toks.every((t) => coTu(truong, t)))
    // Tên NCC có sẵn tên hàng ("Mút Xốp Hà Bắc" + "xốp"): vẫn bày các món đó.
    return {
      khop: true,
      dong: d.dong.filter((_, i) =>
        toks.some((t) => /^[a-z]{3,}$/.test(t) && coTu(chu[i], t)),
      ),
    }
  const tron = d.dong.filter((_, i) =>
    toks.every((t) => coTu(chu[i], t) || (nangTu(t) && coTu(truong, t))),
  )
  if (tron.length) return { khop: true, dong: tron }
  const nho = d.dong.filter((x, i) => {
    if (!x.ghi_chu) return false
    const ca = `${chu[i]} ${normalizeSearch(chuanCo(x.ghi_chu))}`
    return toks.every((t) => coTu(ca, t) || (nangTu(t) && coTu(truong, t)))
  })
  return { khop: nho.length > 0, dong: nho }
}

/** Đơn đã duyệt, còn hàng chưa về. */
const donConCho = (d: SdmDon) => d.tinh === 'chua_ve' || d.tinh === 'mot_phan'

/**
 * Dòng bày dưới đơn khi đang tìm, món còn chờ trước. Khớp theo TÊN NCC mà không trúng
 * món nào thì bày các món đơn còn chờ — hàng về chỉ biết NCC vẫn dò ra được món. Khớp
 * ở mã đơn / lệnh / số phiếu thì không bày.
 */
export function dongKhop(d: SdmDon, q: string): SdmDong[] {
  const { khop, dong } = timTrongDon(d, q)
  if (dong.length)
    return [...dong].sort((a, b) => Number(b.con > EPS) - Number(a.con > EPS))
  const toks = searchTokens(chuanCo(q), 8)
  const ncc = normalizeSearch(d.ncc)
  return khop && toks.length > 0 && donConCho(d) && toks.every((t) => coTu(ncc, t))
    ? d.dong.filter((x) => x.con > EPS)
    : []
}

/** Đơn còn chờ thứ đang tìm và nhận được — đứng trên khi tìm để nhập kho. */
const conChoMon = (d: SdmDon, q: string) => {
  if (!donConCho(d)) return false
  const { dong } = timTrongDon(d, q)
  return dong.length === 0 || dong.some((x) => x.con > EPS)
}

/** Lọc mọi trục TRỪ rổ — số trên tab đếm trên tập này. */
export function locDon(ds: readonly SdmDon[], l: SdmLoc, today: string): SdmDon[] {
  return ds.filter((d) => {
    if (l.lenh === NGOAI_LENH ? d.lenh.length > 0 : l.lenh && !d.lenh.includes(l.lenh))
      return false
    if (l.ncc && d.ncc !== l.ncc) return false
    if (l.nguoi && d.nguoi !== l.nguoi) return false
    if (l.nhom && !d.dong.some((x) => x.nhom === l.nhom)) return false
    if (l.ky && !(d.phieu_cuoi && ngayQua(d.phieu_cuoi, today) <= Number(l.ky)))
      return false
    return timTrongDon(d, l.q).khop
  })
}

/**
 * Thứ tự (Q3): đơn vừa có phiếu nhập trước — sổ mở ở "Tất cả" nên chỗ Kho vừa
 * động tay nằm trên cùng; đơn chưa có phiếu xếp sau, trễ lâu trước, hẹn sớm trước.
 * Đơn nháp / chờ duyệt xuống CUỐI (22/12/2026): Kho chỉ xem, chưa nhận được.
 */
export function xepDon(a: SdmDon, b: SdmDon): number {
  const nhap = Number(a.tinh === 'chua_dat') - Number(b.tinh === 'chua_dat')
  if (nhap) return nhap
  if (a.phieu_cuoi !== b.phieu_cuoi) {
    if (!a.phieu_cuoi) return 1
    if (!b.phieu_cuoi) return -1
    return a.phieu_cuoi < b.phieu_cuoi ? 1 : -1
  }
  const tre = (b.tre ?? 0) - (a.tre ?? 0)
  if (tre) return tre
  return (a.hen ?? '9999').localeCompare(b.hen ?? '9999') || b.code.localeCompare(a.code)
}

/** Lọc + rổ + xếp — đúng tập lưới bày và Excel xuất. */
export function dsTrongRo(
  ds: readonly SdmDon[],
  l: SdmLoc,
  ro: SdmRo,
  today: string,
): SdmDon[] {
  const ra = locDon(ds, l, today)
    .filter((d) => trongRo(d, ro))
    .sort(xepDon)
  if (!l.q.trim()) return ra
  const cho = new Set(ra.filter((d) => conChoMon(d, l.q)))
  return [...ra.filter((d) => cho.has(d)), ...ra.filter((d) => !cho.has(d))]
}

/** Khu chờ của đơn thành chữ: một dòng thì "120 kg", nhiều dòng thì "3 dòng". */
export function khuChoChu(d: SdmDon, so: (n: number) => string): string | null {
  const ds = d.dong.filter((x) => x.khu_cho > EPS)
  if (ds.length === 0) return null
  if (ds.length === 1) return `${so(ds[0].khu_cho)} ${ds[0].dvt}`.trim()
  return `${ds.length} dòng`
}

export const TINH_NHAN: Record<KdTinh, string> = {
  chua_dat: 'Chưa đặt',
  chua_ve: 'Chưa về',
  mot_phan: 'Về một phần',
  du: 'Về đủ',
  huy: 'Đã huỷ',
}

/**
 * Chữ tình trạng của MỘT đơn — lưới và Excel. Đơn chưa đặt nói rõ đang ở đâu
 * ("Nháp": người mua còn soạn · "Chờ duyệt": đã trình GĐ), không gộp "Chưa đặt".
 */
export function tinhChu(d: Pick<SdmDon, 'tinh' | 'status'>): string {
  if (d.tinh !== 'chua_dat') return TINH_NHAN[d.tinh]
  return d.status === 'pending_approval' ? 'Chờ duyệt' : 'Nháp'
}

/**
 * ĐỊA CHỈ SỔ ĐƠN MUA (11/12/2026, Kho: "tìm xong xem đơn, quay lại phải tìm lại từ
 * đầu"). Ô tìm nằm trên URL (`?q=`) để nút Back và link "Kho › Đơn mua" trả về đúng
 * kết quả. `tu=ngoai` = mở từ "Tìm trong mọi đơn →" ở màn khác: lượt đó bỏ qua bộ
 * lọc đã nhớ (không thì một bộ lọc cũ giấu mất kết quả) — giữ trên URL tới khi người
 * dùng tự chọn lọc, để quay lại vẫn bỏ qua như lúc mở.
 */
export const URL_SO_DON_MUA = '/warehouse/don-mua'
export function soDonMuaUrl(q: string, tuNgoai = false): string {
  const s = new URLSearchParams()
  const k = q.trim()
  if (k) s.set('q', k)
  if (k && tuNgoai) s.set('tu', 'ngoai')
  const qs = s.toString()
  return qs ? `${URL_SO_DON_MUA}?${qs}` : URL_SO_DON_MUA
}
/** sessionStorage: địa chỉ sổ vừa xem (link quay lại ở trang một đơn) + đơn vừa mở. */
export const KHOA_URL_SO = 'kho-so-don-mua-url'
export const KHOA_DON_MO = 'kho-so-don-mua-mo'

/**
 * NGƯỜI PHỤ TRÁCH ĐƠN (bước 3, 11/12/2026, Kho: "nên có thông tin người đảm nhận
 * đơn để liên hệ"). Đo 11/12: 273 đơn / 5 người, chỉ một người có số điện thoại —
 * thiếu số thì NÓI RA ("chưa có số điện thoại") chứ không để trống.
 */
export type LienHe = { ten: string; chuc: string | null; sdt: string | null }
/** Tên gọn cho cột hẹp: hai chữ cuối ("Đặng Thị Thanh Nga" → "Thanh Nga"). */
export function tenGon(ten: string): string {
  const w = ten.trim().split(/\s+/).filter(Boolean)
  return w.length <= 2 ? w.join(' ') : w.slice(-2).join(' ')
}
/** Một dòng liên hệ cho chú thích: tên · chức danh · số (hoặc "chưa có số"). */
export function lienHeChu(l: LienHe): string {
  return [l.ten || 'Chưa rõ người phụ trách', l.chuc, l.sdt ?? 'chưa có số điện thoại']
    .filter(Boolean)
    .join(' · ')
}
