import { ctKeyOf, cumOf, dvOf, type NhomRow } from './pgt-nhom'

/**
 * TỒN BÁN THÀNH PHẨM + TỔNG QUAN GIAO NHẬN (GĐ1·2 đặc tả ERP-MFG-WIP-TRF-01,
 * bản vẽ M8h3HuCyrx1xrPeQJDJZSC v3 màn 3 + 6, duyệt 10/12/2026). Thuần, có test.
 *
 * Đầu vào là CHÍNH dòng nguồn lưới Lập phiếu (`tinhNguon` ở máy chủ) — mỗi dòng
 * một (lệnh × dòng SP × chi tiết / cụm × công đoạn) — cộng `dang_giao` (phiếu đã
 * giao, tổ nhận chưa xác nhận). Ba màn ra một số:
 *   - Khả dụng = làm xong − đã giao đi (`on_hand`, cùng số tab Chờ giao).
 *   - Đang giao đi = phiếu giao chưa nhận: hàng vẫn thuộc công đoạn giao.
 *   - Tồn tại công đoạn = khả dụng + đang giao đi.
 *   - Lỗi đang sửa (B4) = hàng trả về tổ chưa giao lại — trong tồn, ngoài khả dụng.
 * Lỗi chờ xử lý / Chờ QC / Vị trí chưa có (GĐ1·4 và GĐ3) — màn không bày cột rỗng.
 */
export type TonNguon = NhomRow & {
  lsx_id: string
  lsx_code: string
  customer_name: string
  stage: string
  dang_giao: number
  /** Lỗi đang sửa (B4) — hàng trả về tổ, chưa sửa xong. */
  dang_sua?: number
}

const r3 = (x: number) => Math.round(x * 1000) / 1000

/** Một dòng màn Tồn BTP: một chi tiết / cụm của một lệnh ở một công đoạn, gộp mọi đợt. */
export type TonDong = {
  key: string
  /** Khoá chi tiết / cụm trong lệnh (`ctKeyOf`) — Lập phiếu chọn sẵn theo khoá này. */
  ct: string
  lsx_id: string
  lsx_code: string
  customer_name: string
  stage: string
  product_code: string
  cum: string
  name: string
  spec: string | null
  unit: string
  kind: 'part' | 'assembly'
  done: number
  /** Khả dụng ròng (có thể âm khi giao quá số xong). */
  kha_dung: number
  /** Σ khả dụng > 0 TỪNG đợt — đúng số tab Chờ giao (`tomChoGiao` lọc theo dòng). */
  cho_giao: number
  dang_giao: number
  /** Lỗi đang sửa (B4, 12/12/2026) — trong tồn, không trong khả dụng. */
  dang_sua: number
  ton: number
}

/** Tồn tại công đoạn của một dòng nguồn. */
export const tonCua = (r: Pick<TonNguon, 'on_hand' | 'dang_giao'>) =>
  r3(r.on_hand + r.dang_giao)

/** Gộp dòng nguồn theo (lệnh · công đoạn · chi tiết) — như lưới Lập phiếu gộp đợt. */
export function gopTon(rows: TonNguon[]): TonDong[] {
  const m = new Map<string, TonDong>()
  for (const r of rows) {
    const ct = ctKeyOf(r)
    const key = `${r.lsx_id}|${r.stage}|${ct}`
    let d = m.get(key)
    if (!d) {
      d = {
        key,
        ct,
        lsx_id: r.lsx_id,
        lsx_code: r.lsx_code,
        customer_name: r.customer_name,
        stage: r.stage,
        product_code: r.product_code,
        cum: cumOf(r),
        name: r.name,
        spec: r.spec ?? null,
        unit: dvOf(r),
        kind: r.kind,
        done: 0,
        kha_dung: 0,
        cho_giao: 0,
        dang_giao: 0,
        dang_sua: 0,
        ton: 0,
      }
      m.set(key, d)
    }
    d.done = r3(d.done + r.done)
    d.kha_dung = r3(d.kha_dung + r.on_hand)
    if (r.on_hand > 0.0005) d.cho_giao = r3(d.cho_giao + r.on_hand)
    d.dang_giao = r3(d.dang_giao + r.dang_giao)
    d.dang_sua = r3(d.dang_sua + (r.dang_sua ?? 0))
    d.ton = r3(d.kha_dung + d.dang_giao + d.dang_sua)
  }
  return [...m.values()]
}

/** Dòng còn hàng ở công đoạn (khả dụng hoặc đang giao đi) — bộ lọc mặc định màn Tồn BTP. */
export const conTon = (
  d: Pick<TonDong, 'kha_dung' | 'dang_giao'> & { dang_sua?: number },
) => d.kha_dung > 0.0005 || d.dang_giao > 0.0005 || (d.dang_sua ?? 0) > 0.0005

/** Cộng theo đơn vị — không cộng dọc khác đơn vị. */
export function congTheoDv(
  rows: TonDong[],
  f: (d: TonDong) => number,
): [unit: string, qty: number][] {
  const m = new Map<string, number>()
  for (const d of rows) m.set(d.unit, r3((m.get(d.unit) ?? 0) + f(d)))
  return [...m]
}

/** Một hàng bảng Tổng quan: một công đoạn × một đơn vị đếm. */
export type TqCongDoan = {
  stage: string
  unit: string
  /** Hoàn thành SX (Σ đạt chính thức ở công đoạn, lệnh đang chạy). */
  done: number
  /** Chờ giao = Σ khả dụng > 0 (cùng số tab Chờ giao). */
  cho_giao: number
  dang_giao: number
  ton: number
  /** Phiếu đi từ công đoạn còn chờ tổ nhận — đếm phiếu, ghi ở hàng đơn vị đầu. */
  phieu_cho: number | null
}

/**
 * Bảng Tổng quan theo công đoạn. `stages` = thứ tự công đoạn (danh mục);
 * `phieuCho` = số phiếu chờ nhận theo công đoạn GIAO.
 */
export function bangCongDoan(
  rows: TonDong[],
  stages: string[],
  phieuCho: Map<string, number>,
): TqCongDoan[] {
  const out: TqCongDoan[] = []
  for (const s of stages) {
    const cua = rows.filter((r) => r.stage === s)
    const dvs = [...new Set(cua.map((r) => r.unit))]
    const pc = phieuCho.get(s) ?? 0
    if (!dvs.length) {
      if (pc > 0)
        out.push({
          stage: s,
          unit: '',
          done: 0,
          cho_giao: 0,
          dang_giao: 0,
          ton: 0,
          phieu_cho: pc,
        })
      continue
    }
    dvs.forEach((u, i) => {
      const xs = cua.filter((r) => r.unit === u)
      const sum = (f: (r: TonDong) => number) => r3(xs.reduce((a, r) => a + f(r), 0))
      out.push({
        stage: s,
        unit: u,
        done: sum((r) => r.done),
        cho_giao: sum((r) => r.cho_giao),
        dang_giao: sum((r) => r.dang_giao),
        ton: sum((r) => r.ton),
        phieu_cho: i === 0 ? pc : null,
      })
    })
  }
  return out
}

// ── Tồn BTP ba tầng (bản vẽ 69sM3sD119keYVSkNBLa7e, duyệt Q1–Q6 10/12/2026) ──
// Tầng 1 lệnh × công đoạn · tầng 2 mã SP × công đoạn · tầng 3 chi tiết theo công đoạn.
// Mọi tầng cộng từ CÙNG `TonDong`, nên chân cột tầng 1 = bảng Tổng quan.

/** Q2: số bày trong ô — Chờ giao (mặc định, = tab Chờ giao) hoặc Tồn (+ đang giao đi). */
export type TonXem = 'cho_giao' | 'ton'
export const soXem = (d: Pick<TonDong, 'cho_giao' | 'ton'>, x: TonXem) =>
  x === 'ton' ? d.ton : d.cho_giao

/** Giao quá số làm xong — ô / dòng tô đỏ ở cả ba tầng. */
export const amDong = (d: Pick<TonDong, 'kha_dung'>) => d.kha_dung < -0.0005

/** Một cột ma trận = một công đoạn × một đơn vị (sơn có thể mang cả cụm lẫn tấm). */
export type CotTon = { key: string; stage: string; unit: string }
export const cotKey = (d: Pick<TonDong, 'stage' | 'unit'>) => `${d.stage}|${d.unit}`

const coSo = (d: TonDong, x: TonXem) => Math.abs(soXem(d, x)) > 0.0005 || amDong(d)

/** Q1: chỉ cột còn số, theo thứ tự công đoạn của danh mục. */
export function cotTon(rows: TonDong[], stages: string[], x: TonXem): CotTon[] {
  const m = new Map<string, CotTon>()
  for (const d of rows)
    if (coSo(d, x)) m.set(cotKey(d), { key: cotKey(d), stage: d.stage, unit: d.unit })
  const thu = new Map(stages.map((s, i) => [s, i]))
  return [...m.values()].sort(
    (a, b) =>
      (thu.get(a.stage) ?? 99) - (thu.get(b.stage) ?? 99) ||
      (a.unit < b.unit ? -1 : a.unit > b.unit ? 1 : 0),
  )
}

export type OTon = { qty: number; am: boolean }
/** Một hàng ma trận (một lệnh ở tầng 1, một mã SP ở tầng 2). */
export type HangTon = {
  key: string
  nhan: string
  /** Dòng nguồn của hàng — tầng dưới lọc lại từ đây. */
  rows: TonDong[]
  o: Record<string, OTon>
  /** Số mã SP còn số trong hàng. */
  so_sp: number
}

/**
 * Ma trận theo `keyOf` (lệnh hoặc mã SP). Chỉ hàng có ít nhất một ô còn số;
 * xếp theo nhãn (so từng ký tự — máy chủ và trình duyệt ra cùng thứ tự).
 */
export function maTran(
  rows: TonDong[],
  keyOf: (d: TonDong) => string,
  nhanOf: (d: TonDong) => string,
  x: TonXem,
): HangTon[] {
  const m = new Map<string, HangTon>()
  const sp = new Map<string, Set<string>>()
  for (const d of rows) {
    if (!coSo(d, x)) continue
    const k = keyOf(d)
    let h = m.get(k)
    if (!h) {
      h = { key: k, nhan: nhanOf(d), rows: [], o: {}, so_sp: 0 }
      m.set(k, h)
      sp.set(k, new Set())
    }
    h.rows.push(d)
    const c = (h.o[cotKey(d)] ??= { qty: 0, am: false })
    c.qty = r3(c.qty + soXem(d, x))
    if (amDong(d)) c.am = true
    sp.get(k)!.add(d.product_code)
  }
  for (const h of m.values()) h.so_sp = sp.get(h.key)!.size
  return [...m.values()].sort((a, b) => (a.nhan < b.nhan ? -1 : a.nhan > b.nhan ? 1 : 0))
}

/** Chân cột: Σ từng cột (một cột một đơn vị — cộng dọc được, không cộng ngang). */
export function chanCot(hangs: HangTon[]): Record<string, number> {
  const t: Record<string, number> = {}
  for (const h of hangs)
    for (const [k, c] of Object.entries(h.o)) t[k] = r3((t[k] ?? 0) + c.qty)
  return t
}

/** Một nhóm tầng 3: một công đoạn × một đơn vị, có tổng con. */
export type NhomCd = CotTon & {
  rows: TonDong[]
  done: number
  dang_giao: number
  qty: number
}

/** Tầng 3: dòng của một mã SP gom theo công đoạn, trong nhóm xếp theo cụm rồi tên. */
export function nhomCongDoan(rows: TonDong[], stages: string[], x: TonXem): NhomCd[] {
  return cotTon(rows, stages, x).map((c) => {
    const xs = rows
      .filter((d) => cotKey(d) === c.key && coSo(d, x))
      .sort((a, b) =>
        a.cum !== b.cum
          ? a.cum < b.cum
            ? -1
            : 1
          : a.name < b.name
            ? -1
            : a.name > b.name
              ? 1
              : 0,
      )
    const sum = (f: (d: TonDong) => number) => r3(xs.reduce((a, d) => a + f(d), 0))
    return {
      ...c,
      rows: xs,
      done: sum((d) => d.done),
      dang_giao: sum((d) => d.dang_giao),
      qty: sum((d) => soXem(d, x)),
    }
  })
}

// ── Bản vẽ v2 (69sM3sD119keYVSkNBLa7e, duyệt Q1–Q5 10/12/2026): sửa dáng ──

/** Một mã SP của lệnh: tên + SL đơn (cộng mọi đợt) — cột Tên SP / SL đơn tầng 2 (Q4). */
export type SpTon = {
  lsx_id: string
  product_code: string
  name: string
  /** Mã khách khi khác mã HG (BN0229HG-IR · KH 2723875), không thì null. */
  customer_code: string | null
  qty: number
  unit: string
}

/** Số ngày từ `tu` tới `den` (yyyy-mm-dd), âm khi `den` trước `tu`. */
export function soNgay(tu: string, den: string): number {
  const t = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))
  return Math.round((t(den) - t(tu)) / 86_400_000)
}

/** Q1: chữ cạnh hạn xuất — "trễ n ngày" (đỏ) / "hôm nay" / "còn n ngày". */
export function nhanHan(
  ship: string | null,
  today: string,
): { chu: string; tre: boolean } | null {
  if (!ship) return null
  const n = soNgay(today, ship)
  if (n < 0) return { chu: `trễ ${-n} ngày`, tre: true }
  if (n === 0) return { chu: 'hạn hôm nay', tre: true }
  return { chu: `còn ${n} ngày`, tre: false }
}

/** Q1: xếp lệnh theo hạn xuất — sớm (trễ) trước, không có hạn xuống cuối, hoà thì theo nhãn. */
export function xepTheoHan<T extends { nhan: string }>(
  hangs: T[],
  hanOf: (h: T) => string | null,
): T[] {
  return [...hangs].sort((a, b) => {
    const x = hanOf(a)
    const y = hanOf(b)
    if (x !== y) {
      if (!x) return 1
      if (!y) return -1
      return x < y ? -1 : 1
    }
    return a.nhan < b.nhan ? -1 : a.nhan > b.nhan ? 1 : 0
  })
}

/** Q2: ô lớn nhất (dương) của từng cột — mẫu số của vạch dữ liệu. */
export function dinhCot(hangs: Pick<HangTon, 'o'>[]): Record<string, number> {
  const t: Record<string, number> = {}
  for (const h of hangs)
    for (const [k, c] of Object.entries(h.o)) if (c.qty > (t[k] ?? 0)) t[k] = c.qty
  return t
}

/** Q2: độ dài vạch (0–100 %) — ô có số dương luôn ≥ 1 % để còn thấy; âm / 0 thì 0. */
export function tiLe(q: number, max: number | undefined): number {
  if (!max || q <= 0.0005) return 0
  return Math.max(1, Math.min(100, Math.round((q / max) * 100)))
}

/**
 * Mã lệnh tách đôi ở " - " khi đã có cột Khách riêng: "02/26-27 - ROSCO" →
 * { ma: "02/26-27", khach: "ROSCO" }. Tên khách trong danh mục thường dài hơn
 * đuôi mã ("MERXX HA…" ↔ "MX") nên cột Khách lấy đuôi mã (tên xưởng vẫn gọi),
 * tên đầy đủ để ở tooltip. Mã không có " - " thì khách = tên danh mục.
 */
export function tachLenh(
  code: string,
  khach: string | null | undefined,
): { ma: string; khach: string } {
  const i = code.indexOf(' - ')
  if (i < 0) return { ma: code, khach: (khach ?? '').trim() }
  return { ma: code.slice(0, i), khach: code.slice(i + 3).trim() || (khach ?? '').trim() }
}

/**
 * Tầng 1 — MỘT cách dựng cho màn và file Excel: lệnh × công đoạn, lệnh xếp theo
 * hạn xuất (Q1 bản vẽ v2), chỉ cột còn số.
 */
export function tang1(
  ton: TonDong[],
  lsx: { id: string; ship_date: string | null }[],
  stages: string[],
  x: TonXem,
): { hangs: HangTon[]; cols: CotTon[] } {
  const han = new Map(lsx.map((l) => [l.id, l.ship_date]))
  return {
    hangs: xepTheoHan(
      maTran(
        ton,
        (d) => d.lsx_id,
        (d) => d.lsx_code,
        x,
      ),
      (h) => han.get(h.key) ?? null,
    ),
    cols: cotTon(ton, stages, x),
  }
}

/** Tầng 2 — mã SP × công đoạn của một lệnh (màn + Excel). */
export function tang2(
  ton: TonDong[],
  lsxId: string,
  stages: string[],
  x: TonXem,
): { rows: TonDong[]; hangs: HangTon[]; cols: CotTon[] } {
  const rows = ton.filter((d) => d.lsx_id === lsxId)
  return {
    rows,
    hangs: maTran(
      rows,
      (d) => d.product_code,
      (d) => d.product_code,
      x,
    ),
    cols: cotTon(rows, stages, x),
  }
}
