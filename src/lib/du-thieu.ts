import { ctKeyOf, cumOf, type NhomRow } from './pgt-nhom'

/**
 * ĐỦ / THIẾU GIAO NHẬN (B1, bản vẽ CDbbzH7ks1jVBwL5srNABj, duyệt A1–A5 12/12/2026).
 * Thuần — máy chủ gom, client bày; có test.
 *
 * Đầu vào là CHÍNH dòng nguồn lưới Lập phiếu (`tinhNguon`): mỗi dòng một (dòng SP
 * × chi tiết / cụm / bộ × công đoạn) với cần · xong · đã giao đi. Q5 (12/12):
 * cần = SL mã trên lệnh × định mức, THEO TỔNG ĐƠN — gộp mọi đợt trước khi trừ,
 * không cộng % hao hụt.
 *   - Còn thiếu (A1, đổi C3 12/12/2026) = cần − ĐÃ NHẬN ĐẠT ở công đoạn sau (không
 *     âm). Phiếu chưa nhận, hàng lỗi, thiếu lúc nhận chưa tính là tới — chúng là
 *     "đang đi / chênh" = đã giao − đã nhận đạt.
 *   - Chờ giao  = xong − đã giao (hàng làm rồi, chỉ thiếu phiếu).
 *   - Chưa làm  = cần − xong.
 * Không cộng dọc khác bậc đếm: chi tiết / cụm / bộ là ba đơn vị.
 */
export type Bac = 'chi_tiet' | 'cum' | 'bo'
export const BAC_NHAN: Record<Bac, string> = {
  chi_tiet: 'chi tiết',
  cum: 'cụm',
  bo: 'bộ',
}
const THU_TU: Bac[] = ['bo', 'cum', 'chi_tiet']

export type DtNguon = NhomRow & { stage: string; nhan_dat?: number }

/** Một chi tiết / cụm / bộ của một mã ở một công đoạn, đã gộp mọi đợt. */
export type DtDong = {
  stage: string
  bac: Bac
  product_code: string
  /** Nhóm cụm (`cumOf`): cụm của chi tiết, tên cụm, "Chi tiết rời"; bộ = null. */
  cum: string | null
  name: string
  need: number
  done: number
  shipped: number
  /** Đã nhận đạt ở công đoạn sau (C3). */
  nhan: number
}

export type DtSo = {
  bac: Bac
  need: number
  done: number
  shipped: number
  nhan: number
  /** Đã giao mà chưa thành đạt ở tổ sau: phiếu chờ nhận + lỗi + thiếu lúc nhận. */
  dang_di: number
  thieu: number
  cho: number
  chua_lam: number
}

const r3 = (x: number) => Math.round(x * 1000) / 1000

/** Bậc đếm của dòng: chi tiết; cụm; hay bộ thành phẩm (cụm ở công đoạn chặng thành phẩm). */
export const bacCua = (
  r: Pick<NhomRow, 'kind'>,
  stage: string,
  finish: readonly string[],
): Bac => (r.kind === 'part' ? 'chi_tiet' : finish.includes(stage) ? 'bo' : 'cum')

/** Gộp dòng nguồn theo (công đoạn · chi tiết) — bỏ đợt (Q5). */
export function gopDuThieu(rows: DtNguon[], finish: readonly string[]): DtDong[] {
  const m = new Map<string, DtDong>()
  for (const r of rows) {
    const bac = bacCua(r, r.stage, finish)
    const key = `${r.stage}|${bac}|${ctKeyOf(r)}`
    let d = m.get(key)
    if (!d) {
      d = {
        stage: r.stage,
        bac,
        product_code: r.product_code,
        cum: bac === 'bo' ? null : cumOf(r),
        name: r.name,
        need: 0,
        done: 0,
        shipped: 0,
        nhan: 0,
      }
      m.set(key, d)
    }
    d.need = r3(d.need + r.need)
    d.done = r3(d.done + r.done)
    d.shipped = r3(d.shipped + r.shipped)
    // Dòng nguồn không mang số nhận (dữ liệu cũ / test) → coi như giao là tới.
    d.nhan = r3(d.nhan + (r.nhan_dat ?? r.shipped))
  }
  return [...m.values()]
}

/** Số của MỘT dòng đã gộp. */
export function soDong(
  d: Pick<DtDong, 'bac' | 'need' | 'done' | 'shipped'> & { nhan?: number },
): DtSo {
  const nhan = d.nhan ?? d.shipped
  return {
    bac: d.bac,
    need: d.need,
    done: d.done,
    shipped: d.shipped,
    nhan,
    dang_di: r3(Math.max(0, d.shipped - nhan)),
    thieu: r3(Math.max(0, d.need - nhan)),
    cho: r3(Math.max(0, d.done - d.shipped)),
    chua_lam: r3(Math.max(0, d.need - d.done)),
  }
}

/**
 * Cộng một tập dòng theo bậc đếm (một ô của bảng: lệnh × công đoạn, mã × công
 * đoạn, cụm × công đoạn). Thiếu / chờ / chưa làm cộng từ TỪNG dòng — chi tiết
 * này dư không bù chi tiết kia thiếu. Bậc lớn trước (bộ → cụm → chi tiết).
 */
export function congSo(
  ds: (Pick<DtDong, 'bac' | 'need' | 'done' | 'shipped'> & { nhan?: number })[],
): DtSo[] {
  const m = new Map<Bac, DtSo>()
  for (const d of ds) {
    const s = soDong(d)
    const o = m.get(d.bac)
    if (!o) m.set(d.bac, s)
    else
      for (const k of [
        'need',
        'done',
        'shipped',
        'nhan',
        'dang_di',
        'thieu',
        'cho',
        'chua_lam',
      ] as const)
        o[k] = r3(o[k] + s[k])
  }
  return THU_TU.filter((b) => m.has(b)).map((b) => m.get(b)!)
}

/** Ô = bậc chính (đầu danh sách) + các bậc phụ để ghi chú. */
export type DtO = { chinh: DtSo; phu: DtSo[] }
export const oCua = (so: DtSo[]): DtO | null =>
  so.length ? { chinh: so[0], phu: so.slice(1) } : null

/** Tình trạng ô để tô: đủ · có hàng chờ giao · đang làm · chưa làm. */
export type DtTrang = 'du' | 'cho' | 'dang' | 'chua'
export function trangO(s: DtSo): DtTrang {
  if (s.thieu < 0.0005) return 'du'
  if (s.cho > 0.0005) return 'cho'
  if (s.done < 0.0005 && s.shipped < 0.0005) return 'chua'
  return 'dang'
}

/** % đã giao trên cần (0–100) — vạch dưới ô. */
export const phanTram = (s: DtSo) =>
  s.need > 0 ? Math.min(100, Math.round((100 * (s.need - s.thieu)) / s.need)) : 0

/** Một ô (lệnh/mã/cụm × công đoạn) cho bảng: theo công đoạn. */
export function theoCongDoan(
  ds: DtDong[],
  stages: readonly string[],
): Record<string, DtSo[]> {
  const out: Record<string, DtSo[]> = {}
  for (const st of stages) {
    const xs = ds.filter((d) => d.stage === st)
    if (xs.length) out[st] = congSo(xs)
  }
  return out
}

/** Mã → cụm → chi tiết của một lệnh (tab Đủ / thiếu). Thứ tự xuất hiện. */
export type DtMa = {
  product_code: string
  dong: DtDong[]
  cums: { cum: string; dong: DtDong[]; cts: { name: string; dong: DtDong[] }[] }[]
  /** Dòng bộ thành phẩm của mã. */
  bo: DtDong[]
}
export function cayDuThieu(ds: DtDong[]): DtMa[] {
  const mas = new Map<string, DtMa>()
  for (const d of ds) {
    let m = mas.get(d.product_code)
    if (!m) {
      m = { product_code: d.product_code, dong: [], cums: [], bo: [] }
      mas.set(d.product_code, m)
    }
    m.dong.push(d)
    if (d.bac === 'bo') {
      m.bo.push(d)
      continue
    }
    const tenCum = d.cum ?? 'Chi tiết rời'
    let c = m.cums.find((x) => x.cum === tenCum)
    if (!c) {
      c = { cum: tenCum, dong: [], cts: [] }
      m.cums.push(c)
    }
    c.dong.push(d)
    // Dòng của chính cụm (tên = cụm) đứng ở hàng cụm; chi tiết trong cụm mỗi tên một hàng.
    if (d.bac === 'chi_tiet' || d.name !== tenCum) {
      let ct = c.cts.find((x) => x.name === d.name)
      if (!ct) {
        ct = { name: d.name, dong: [] }
        c.cts.push(ct)
      }
      ct.dong.push(d)
    }
  }
  return [...mas.values()]
}
