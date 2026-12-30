import { coTu } from './kho-so-don-mua'
import { tenNccGon } from './theo-doi-loc'
import { chuanCo, normalizeSearch, searchTokens } from './search-text'

/**
 * NHẬN HÀNG THEO MẶT HÀNG (30/12/2026, chủ dự án: "hàng về không có số đơn hàng,
 * chỉ biết tên hàng với nhà cung cấp"). Một phần tử = MỘT DÒNG ĐƠN còn chờ NCC
 * giao. Logic thuần của màn `/warehouse/nhap/mat-hang`.
 */
export type MonCho = {
  /** Id dòng đơn — trang đơn tô sáng đúng dòng này (`?dong=`). */
  id: string
  po_id: string
  po_code: string
  ncc: string
  lsx_code: string | null
  material_id: string
  ma: string
  ten: string
  dvt: string
  quy_cach: string | null
  ghi_chu: string | null
  /** Còn chờ NCC giao (`qty_open`, đã cộng lại hàng ở khu chờ). */
  con: number
  /** yyyy-mm-dd; null = chưa hẹn. */
  hen: string | null
  /** Đơn đã duyệt nhưng NCC chưa xác nhận — vẫn nhận được. */
  cho_xac_nhan: boolean
}

const chu = (xs: (string | null)[]) =>
  normalizeSearch(chuanCo(xs.filter(Boolean).join(' ')))

/**
 * Tìm: mọi chữ phải có mặt trong CÙNG một món (NCC, tên, mã, quy cách, ghi chú, số
 * đơn, lệnh). Món khớp mà không cần tới ghi chú đứng trước — ghi chú đầy số ("1/ 625
 * Bàn Halli 175") nên gõ một con số dễ trúng nhầm ở đó. Còn lại xếp theo NCC → tên →
 * mã → hẹn: cùng món nằm ở nhiều đơn thì đứng cạnh nhau, đơn hẹn sớm ở trên.
 */
export function timMon(mons: readonly MonCho[], q: string, ncc = ''): MonCho[] {
  const toks = searchTokens(chuanCo(q), 8)
  const out: { m: MonCho; bac: number }[] = []
  for (const m of mons) {
    if (ncc && m.ncc !== ncc) continue
    const chinh = chu([m.ncc, m.ma, m.ten, m.quy_cach, m.po_code, m.lsx_code])
    if (toks.every((t) => coTu(chinh, t))) out.push({ m, bac: 0 })
    else {
      const ca = `${chinh} ${chu([m.ghi_chu])}`
      if (toks.every((t) => coTu(ca, t))) out.push({ m, bac: 1 })
    }
  }
  return out
    .sort(
      (a, b) =>
        a.bac - b.bac ||
        tenNccGon(a.m.ncc).localeCompare(tenNccGon(b.m.ncc), 'vi') ||
        a.m.ten.localeCompare(b.m.ten, 'vi', { numeric: true }) ||
        a.m.ma.localeCompare(b.m.ma) ||
        (a.m.hen ?? '9999').localeCompare(b.m.hen ?? '9999') ||
        a.m.po_code.localeCompare(b.m.po_code),
    )
    .map((x) => x.m)
}

const khoaMon = (m: MonCho) => `${m.ncc}|${m.material_id}`

/** Số ĐƠN cùng NCC đang chờ cùng một mã vật tư — chỉ giữ món nằm ở từ hai đơn. */
export function soDonCuaMon(mons: readonly MonCho[]): (m: MonCho) => number {
  const don = new Map<string, Set<string>>()
  for (const m of mons)
    don.set(khoaMon(m), (don.get(khoaMon(m)) ?? new Set()).add(m.po_id))
  return (m) => don.get(khoaMon(m))?.size ?? 0
}

export const URL_MON_CHO = '/warehouse/nhap/mat-hang'
/** sessionStorage: địa chỉ kèm ô tìm vừa xem — link quay lại ở trang đơn. */
export const KHOA_URL_MON = 'kho-mon-cho-url'
