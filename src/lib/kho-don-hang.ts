import type { KdDonLenh, KdLenh, KdPhieu, KdTinh } from './kho-don-theo-lenh'

/**
 * KHO · ĐƠN HÀNG — trang riêng theo dõi vật tư của từng đơn hàng (01/12/2026,
 * bản vẽ https://claude.ai/artifact/8itZyQ2axRhoGZU59peai1, Q1–Q7 duyệt).
 * Logic thuần — trang server và màn client dùng chung, nên số trên tab, dòng đơn
 * hàng, dải "Đường đi" và lưới Vật tư không thể lệch nhau.
 *
 * Một DÒNG HÀNG = (đơn hàng × mã vật tư). Ghép HAI nguồn đã có, không tính lại:
 *  · phía ĐƠN MUA — `buildDonTheoLenh` (lib/kho-don-theo-lenh): đặt, nháp, còn
 *    chờ, trễ hẹn, đơn nào — cùng số với trang đơn mua của Kho;
 *  · phía KHO — `MaLenh` (lib/kho-ton-lenh, qua hangLenhService): đã về, đã cấp
 *    (xuất ròng), còn của đơn, phần tồn CHIA cho đơn.
 *
 * Tình trạng một dòng hàng (thứ tự ưu tiên = thứ tự Kho phải động tay):
 *  · `cho_ve`    đơn mua đã đặt còn thiếu (chưa chốt thiếu) — kèm số ngày trễ.
 *  · `chua_dat`  chỉ có trong đơn nháp / chờ duyệt.
 *  · `trong_kho` còn phần của đơn và kho đang giữ cho đơn.
 *  · `da_ve`     đã về mà tồn không còn chia cho đơn. CHỈ LÀ THÔNG TIN: phiếu xuất từ
 *                04/12/2026 không ghi lệnh nên máy không biết đã cấp hay chưa. Trước
 *                27/12 gọi là "ra kho chưa phiếu", tô đỏ — đo thật: 146/146 dòng sai.
 *  · `xong`      đã cấp hết phần đã về, hoặc dòng đã chốt thiếu không còn gì.
 */

const EPS = 1e-6
const tron = (n: number) => Math.round(n * 10_000) / 10_000

export type DhTinh = 'cho_ve' | 'chua_dat' | 'trong_kho' | 'da_ve' | 'xong'
export const DH_TINH: readonly DhTinh[] = [
  'cho_ve',
  'chua_dat',
  'trong_kho',
  'da_ve',
  'xong',
]

/** Phía Kho của một mã — tập con `MaLenh` (+ tên đọc từ danh mục). */
export type DhKho = {
  material_id: string
  code: string
  name: string
  unit: string
  ve: number
  xuat: number
  con: number
  chia: number
}

export type DhDonMa = { po_id: string; po_code: string; nhap: boolean }

export type DhMa = {
  ma: string
  ten: string
  dvt: string
  /** Đã đặt trên đơn mua đã duyệt trở đi (phần của đơn hàng này). */
  dat: number
  /** Đặt trên đơn nháp / chờ duyệt — chưa phải cam kết. */
  nhap: number
  ve: number
  /** Đã cấp cho xưởng — phiếu xuất có chọn đơn hàng (xuất ròng). */
  cap: number
  /** Đã về − đã cấp. */
  con: number
  /** Phần tồn dùng được kho đang chia cho đơn hàng này (≤ con). */
  chia: number
  /** Còn chờ về (đặt − về, bỏ dòng đã chốt thiếu). */
  cho: number
  /** Số ngày trễ hẹn lớn nhất trong các đơn còn chờ của mã — null = không trễ. */
  tre: number | null
  /** Hẹn về sớm nhất trong các đơn còn chờ. */
  hen: string | null
  chot_thieu: boolean
  /**
   * Có số phía Kho cho mã này. Không có thì KHÔNG kết luận "đã về":
   * không biết kho đang giữ gì cho đơn thì không được nói tồn đã hết phần.
   */
  co_kho: boolean
  dons: DhDonMa[]
  /** Nhóm vật tư của mã (lọc "Nhóm" ở tab Vật tư) — null = chưa xếp nhóm. */
  nhom: string | null
  tinh: DhTinh
}

function tinhMa(m: Omit<DhMa, 'tinh'>): DhTinh {
  if (m.cho > EPS) return 'cho_ve'
  if (m.dat <= EPS && m.ve <= EPS && m.nhap > EPS) return 'chua_dat'
  if (m.co_kho && m.con > EPS && m.chia <= EPS) return 'da_ve'
  if (m.con > EPS) return 'trong_kho'
  return 'xong'
}

const XEP: Record<DhTinh, number> = {
  cho_ve: 0,
  chua_dat: 1,
  trong_kho: 2,
  da_ve: 3,
  xong: 4,
}

/** Thứ tự trong lưới: việc Kho phải làm trước, trễ lâu trước, rồi theo mã. */
export function xepMa(a: DhMa, b: DhMa): number {
  return (
    XEP[a.tinh] - XEP[b.tinh] || (b.tre ?? 0) - (a.tre ?? 0) || a.ma.localeCompare(b.ma)
  )
}

/**
 * Mọi mã của MỘT đơn hàng. `rows` = các (đơn hàng, đơn mua) của đơn hàng đó;
 * `kho` = phía Kho của đơn hàng đó. Ghép theo MÃ vật tư (đơn mua chỉ mang mã).
 * Dòng đơn không có mã (`—`) bỏ qua: không phải vật tư vào kho.
 */
export function maCuaDon(
  rows: readonly KdDonLenh[],
  kho: readonly DhKho[],
  nhomTheoMa: ReadonlyMap<string, string | null> = new Map(),
): DhMa[] {
  type Gom = Omit<DhMa, 'tinh' | 've' | 'cap' | 'con' | 'chia' | 'co_kho' | 'nhom'> & {
    veDon: number
  }
  const gom = new Map<string, Gom>()
  const lay = (ma: string, ten: string, dvt: string): Gom => {
    let g = gom.get(ma)
    if (!g) {
      g = {
        ma,
        ten,
        dvt,
        dat: 0,
        nhap: 0,
        veDon: 0,
        cho: 0,
        tre: null,
        hen: null,
        chot_thieu: false,
        dons: [],
      }
      gom.set(ma, g)
    }
    return g
  }
  for (const r of rows) {
    if (r.tinh === 'huy') continue
    const nhap = r.tinh === 'chua_dat'
    for (const d of r.dong) {
      if (!d.ma || d.ma === '—') continue
      const g = lay(d.ma, d.ten, d.dvt)
      if (!g.dons.some((x) => x.po_id === r.po_id))
        g.dons.push({ po_id: r.po_id, po_code: r.po_code, nhap })
      if (nhap) {
        g.nhap += d.dat
        continue
      }
      g.dat += d.dat
      g.veDon += d.ve
      if (d.closed && d.ve < d.dat - EPS) g.chot_thieu = true
      if (d.thieu > EPS) {
        g.cho += d.thieu
        if (r.tre && (g.tre ?? 0) < r.tre) g.tre = r.tre
        if (r.hen && (!g.hen || r.hen < g.hen)) g.hen = r.hen
      }
    }
  }
  const khoTheoMa = new Map(kho.map((k) => [k.code, k]))
  for (const k of kho) if (!gom.has(k.code)) lay(k.code, k.name, k.unit)

  return [...gom.values()]
    .map((g) => {
      const k = khoTheoMa.get(g.ma)
      const ve = k ? k.ve : g.veDon
      const cap = k ? k.xuat : 0
      const con = k ? k.con : Math.max(0, ve - cap)
      const { veDon: _bo, ...giu } = g
      void _bo
      const m = {
        ...giu,
        dat: tron(g.dat),
        nhap: tron(g.nhap),
        cho: tron(g.cho),
        ve: tron(ve),
        cap: tron(cap),
        con: tron(con),
        chia: tron(k ? k.chia : 0),
        co_kho: !!k,
        nhom: nhomTheoMa.get(g.ma) ?? null,
        dons: [...g.dons].sort((a, b) => a.po_code.localeCompare(b.po_code)),
      }
      return { ...m, tinh: tinhMa(m) }
    })
    .sort(xepMa)
}

// ───────────── Danh sách "Đơn mua theo lệnh" (bản 3, 01/12/2026) ─────────────
// Chủ dự án: "Kho không quan tâm lịch xuất hàng, chỉ quan tâm các đơn mua của LSX".
// Danh sách đếm ĐƠN MUA của mỗi lệnh; lọc Khách / Nhóm vật tư đếm lại ở client
// bằng đúng các hàm dưới (số trên nút lọc = số dòng bấm vào thấy).

/** Một đơn mua của một lệnh — bản gọn gửi xuống danh sách. */
export type DhDonMua = {
  po_id: string
  po_code: string
  supplier: string
  tinh: KdTinh
  /** Số ngày quá hẹn (NCC đã xác nhận, còn chờ) — null = không trễ. */
  tre: number | null
  /** Nhóm của các mã trên đơn; null = có mã chưa xếp nhóm (thuộc thủ kho). */
  nhoms: (string | null)[]
}

export type DhLenh = KdLenh & {
  /** Lệnh đã duyệt / đang sản xuất. Lệnh đã xong chỉ vào khi còn hàng của nó. */
  chay: boolean
  status: string | null
  phieu_cuoi: KdPhieu | null
  dons: DhDonMua[]
  /** Nhóm vật tư của từng MÃ `da_ve` — chỉ để lọc nhóm không làm mất lệnh. */
  ra: (string | null)[]
}

/** Lọc nhóm vật tư: null = mọi nhóm; `in` = chỉ các nhóm này; `notIn` = trừ các nhóm này. */
export type LocNhom = { in?: string[]; notIn?: string[] } | null

export function khopNhom(nhom: string | null, f: LocNhom): boolean {
  if (!f) return true
  if (f.in) return !!nhom && f.in.includes(nhom)
  if (f.notIn) return !nhom || !f.notIn.includes(nhom)
  return true
}

export type DhDemDon = {
  /** Đơn đã đặt (duyệt trở đi) — không gồm nháp, huỷ. */
  dat: number
  du: number
  /** Đơn còn chờ hàng (chưa về + về một phần). */
  cho: number
  tre: number
  /** Đơn nháp / chờ duyệt. */
  nhap: number
  /** Mã `da_ve` khớp nhóm — không bày thành số. */
  ra: number
  /** NCC của các đơn đang trễ (không trùng). */
  ncc_tre: string[]
}

/** Đếm đơn mua của một lệnh sau lọc nhóm — cột, nút lọc, thẻ đều dùng hàm này. */
export function demLenh(l: DhLenh, f: LocNhom): DhDemDon {
  const ds = l.dons.filter(
    (d) => d.tinh !== 'huy' && (!f || d.nhoms.some((n) => khopNhom(n, f))),
  )
  const tre = ds.filter((d) => d.tre)
  return {
    dat: ds.filter((d) => d.tinh !== 'chua_dat').length,
    du: ds.filter((d) => d.tinh === 'du').length,
    cho: ds.filter((d) => d.tinh === 'chua_ve' || d.tinh === 'mot_phan').length,
    tre: tre.length,
    nhap: ds.filter((d) => d.tinh === 'chua_dat').length,
    ra: l.ra.filter((n) => khopNhom(n, f)).length,
    ncc_tre: [...new Set(tre.map((d) => d.supplier).filter(Boolean))],
  }
}

// Không có rổ 'chua_dat': Kho không thấy đơn nháp / chờ duyệt (03/12/2026).
export type DhRo = 'cho' | 'tre' | 'all'
export const DH_RO: readonly DhRo[] = ['cho', 'tre', 'all']

/** Lệnh thuộc nút lọc nào — đếm trên đúng `demLenh`. */
export function roLenh(d: DhDemDon): Record<DhRo, boolean> {
  return {
    cho: d.cho > 0,
    tre: d.tre > 0,
    all: true,
  }
}

/** Xếp: lệnh có đơn trễ trước → còn chờ hàng → còn lại; cùng nhóm theo mã lệnh. */
export function xepLenh(
  a: { code: string; d: DhDemDon },
  b: { code: string; d: DhDemDon },
): number {
  const hang = (d: DhDemDon) => (d.tre > 0 ? 0 : d.cho > 0 ? 1 : 2)
  return hang(a.d) - hang(b.d) || a.code.localeCompare(b.code)
}

/** Phiếu nhập gần nhất của một lệnh (đơn huỷ không tính). */
export function phieuCuoi(rows: readonly KdDonLenh[]): KdPhieu | null {
  let p: KdPhieu | null = null
  for (const r of rows) {
    if (r.tinh === 'huy') continue
    for (const x of r.phieu)
      if (!p || x.date > p.date || (x.date === p.date && x.code > p.code)) p = x
  }
  return p
}
