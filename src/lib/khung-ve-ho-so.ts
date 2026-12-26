/**
 * KHUNG CỦA BẢNG CHI TIẾT → ĐỊNH MỨC HỒ SƠ SẢN PHẨM (Phần 4, 24/12/2026).
 *
 * Chủ dự án 24/12: định mức chỉ nằm MỘT chỗ là hồ sơ sản phẩm; chưa có Kỹ thuật nên
 * Thống kê định hình khung trên lệnh, và khung đó phải về được hồ sơ — lệnh sau tự nạp
 * đúng khung, Cung ứng có số khung mà không phải lập bảng kê. Trước Phần 4 khung chỉ về
 * hồ sơ khi hồ sơ CHƯA có định mức sản xuất ("Khởi tạo hồ sơ SP"); hồ sơ đã có thì chỉ
 * báo lệch cho Kỹ thuật (`lib/lech-ket-cau`).
 *
 * File này là LUẬT, thuần: nhận dòng khung của MỘT bản bảng chi tiết (một dòng lệnh) và
 * dòng khung của hồ sơ, trả bản xem trước cùng đúng thứ sẽ ghi. Màn bày bản xem trước,
 * máy chủ ghi đúng bản đó (`phien`).
 *
 * Luật:
 *  · Chỉ nhóm KHUNG (`FRAME`) ở cả hai phía.
 *    Gỗ, ngũ kim, bao bì của hồ sơ không bị đụng.
 *  · Ghép theo (tên, cụm) trước, còn lại mới ghép theo tên (= chi tiết đổi cụm), như
 *    `lechKetCau` nhưng làm HAI LƯỢT: lượt ghép theo tên không lấy mất dòng mà một dòng
 *    lệnh khác khớp cả tên lẫn cụm.
 *  · Dòng khớp: SỬA TẠI CHỖ đúng bảy ô bảng chi tiết có tiếng nói — a, b, dày, dài cắt,
 *    số chi tiết / sản phẩm, vật liệu, cụm. Ô lệnh để TRỐNG thì không đụng ô hồ sơ
 *    (thống kê không gõ lại, không phải xoá). Mã vật tư, dạng profile, kg/m, cây dài…
 *    do Kỹ thuật ghi giữ nguyên.
 *  · Dòng chỉ lệnh có: THÊM.
 *  · Dòng chỉ hồ sơ có: KỂ RA, mặc định GIỮ; người bấm tick dòng nào thì mới bỏ dòng đó
 *    (`boHopLe`; chủ dự án gật 24/12). Đo 24/12 trên 14 lệnh đang chạy: 31 hồ sơ lệch có
 *    158 dòng như thế, phần lớn là dòng Kỹ thuật gộp ("Chân trước + chân sau") mà xưởng
 *    đã tách, hoặc cùng một chi tiết gõ khác chữ — để nguyên thì khung đếm đôi, nhưng
 *    cũng có dòng thống kê chưa kịp khai. Máy không phân biệt được, nên không tự xoá.
 *  · Khối lượng (`dm_kg`) của bảng chi tiết KHÔNG đi theo: cột đó lẫn hai nghĩa (kg một
 *    chi tiết / kg cả dòng chép từ hồ sơ). Dòng thêm lấy khối lượng từ hình học.
 */
import { MATERIAL_KIND_OPTIONS } from './bom-calc'
import { DEFAULT_ASSEMBLY_NAME } from './default-assembly'
import { khoaCum } from './khoa-cum'

/** Nhóm của dòng khung — cùng mã ở bảng chi tiết của lệnh và ở định mức hồ sơ. */
export const NHOM_KHUNG = 'FRAME'

/** Một dòng khung của bảng chi tiết (chi tiết, không phải dòng cụm). */
export type KvLenh = {
  ten: string
  cum: string | null
  vatLieu: string | null
  a: number | null
  b: number | null
  day: number | null
  /** Dài cắt (mm). */
  dai: number | null
  /** Số chi tiết trên MỘT sản phẩm. */
  sl: number | null
  dvt: string | null
}

/** Một dòng khung của định mức hồ sơ; `cum` là TÊN cụm (đã đổi từ khoá cụm). */
export type KvHoSo = {
  id: string
  ten: string
  cum: string | null
  vatLieu: string | null
  a: number | null
  b: number | null
  day: number | null
  dai: number | null
  sl: number | null
}

/** Ô sửa của một dòng hồ sơ — tên cột của bảng định mức, `cluster_name` là tên cụm. */
export type KvSua = {
  cluster_name?: string
  material_kind?: string
  dim_a_mm?: number
  dim_b_mm?: number
  wall_thickness_mm?: number
  cut_length_mm?: number
  qty?: number
}

/** Dòng thêm vào hồ sơ. */
export type KvThem = {
  part_name: string
  cluster_name: string | null
  material_kind: string | null
  dim_a_mm: number | null
  dim_b_mm: number | null
  wall_thickness_mm: number | null
  cut_length_mm: number | null
  /** null = bảng chi tiết chưa ghi số chi tiết (cột này ở hồ sơ không nhận số 0). */
  qty: number | null
  unit: string | null
}

/** `moi` = thêm vào hồ sơ · `doi` = sửa ô của dòng đang có · `giu` = đã khớp. */
export type KvKieu = 'moi' | 'doi' | 'giu'

export type KvDongXem = {
  ten: string
  cum: string | null
  kieu: KvKieu
  /** Câu ngắn cho từng ô đổi; dòng mới thì là quy cách của nó. */
  doi: string[]
}

export type KvChiHoSo = {
  id: string
  ten: string
  cum: string | null
  /** "40×40×1,2 · dài 625", ô trống là "·". */
  quyCach: string
  sl: number | null
}

export type GhiKhung = { them: KvThem[]; sua: { id: string; patch: KvSua }[] }

export type XemKhung = {
  /** Mọi dòng khung của bảng chi tiết, theo thứ tự trên lệnh. */
  dong: KvDongXem[]
  /** Dòng khung chỉ hồ sơ có, theo thứ tự ở hồ sơ. */
  chiHoSo: KvChiHoSo[]
  dem: { moi: number; doi: number; giu: number; chiHoSo: number }
  /** Số dòng thêm chưa ghi số chi tiết / sản phẩm — vẫn thêm, ô số lượng ở hồ sơ để trống. */
  thieuSl: number
  /** Vướng gì thì chưa cập nhật được; null = được. */
  chan: string | null
  /** Dấu vết của (bản sẽ ghi + khung hồ sơ lúc xem) — hai phía đổi thì khác đi. */
  phien: string
}

const TRONG = '(trống)'

/**
 * Tên chi tiết để so: bỏ hoa thường, gọn khoảng trắng như `lechKetCau`, thêm bỏ dấu cách
 * quanh "-", "+", "/" ("chân U -mặt bàn" = "chân U - mặt bàn"; đo 24/12 có cặp như thế
 * ở lệnh 02 ROSCO). Chỉ là cách gõ; KHÔNG đoán hai tên khác chữ là một.
 */
const khoaTen = (s: string | null | undefined) =>
  (s ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/ ?([-+/]) ?/g, '$1')
    .trim()

/** Cụm thật của dòng lệnh: cụm mặc nhiên (bảng phẳng) không phải cụm của hồ sơ. */
function cumThat(s: string | null | undefined): string | null {
  const t = (s ?? '').trim().replace(/\s+/g, ' ')
  return t && khoaCum(t) !== khoaCum(DEFAULT_ASSEMBLY_NAME) ? t : null
}

/** Ô số có giá trị: thống kê có gõ và lớn hơn 0. */
const co = (v: number | null | undefined): v is number => v != null && Number(v) > 0

const bang = (x: number | null | undefined, y: number | null | undefined) =>
  x == null || y == null ? x == null && y == null : Math.abs(Number(x) - Number(y)) < 1e-6

const so = (v: number) => String(Math.round(Number(v) * 100) / 100).replace('.', ',')
const soHoac = (v: number | null | undefined) => (co(v) ? so(v) : TRONG)

const NHAN_VAT_LIEU = new Map(MATERIAL_KIND_OPTIONS.map((o) => [o.code, o.label]))
const maHoSo = (s: string | null | undefined) => (s ?? '').trim().toUpperCase()
/**
 * Mã vật liệu của dòng lệnh, CHỈ khi là mã của danh mục định mức (AL, IR, IN…). Ô này ở
 * bảng chi tiết gõ tự do; chữ lạ ("HỘP", "TRÒN") coi như để trống — không ghi vào hồ sơ.
 */
const maVatLieu = (s: string | null | undefined) => {
  const ma = maHoSo(s)
  return NHAN_VAT_LIEU.has(ma) ? ma : ''
}
const nhanVatLieu = (ma: string) => (ma ? (NHAN_VAT_LIEU.get(ma) ?? ma) : TRONG)

const tietDien = (a: number | null, b: number | null, day: number | null) =>
  [a, b, day].map((v) => (co(v) ? so(v) : '·')).join('×')

/** Tiết diện và dài cắt của một dòng; ô nào bảng chi tiết chưa ghi thì nói bằng chữ. */
const quyCach = (d: Pick<KvLenh, 'a' | 'b' | 'day' | 'dai'>) =>
  [
    [d.a, d.b, d.day].some(co) ? tietDien(d.a, d.b, d.day) : 'chưa ghi tiết diện',
    co(d.dai) ? `dài ${so(d.dai)}` : 'chưa ghi dài',
  ].join(' · ')

/** Dòng lệnh khớp một dòng hồ sơ → ô nào sửa, và câu ngắn cho từng ô. */
function dongSua(l: KvLenh, h: KvHoSo): { patch: KvSua; doi: string[] } {
  const patch: KvSua = {}
  const doi: string[] = []

  const dA = co(l.a) && !bang(l.a, h.a)
  const dB = co(l.b) && !bang(l.b, h.b)
  const dDay = co(l.day) && !bang(l.day, h.day)
  if (dA) patch.dim_a_mm = l.a as number
  if (dB) patch.dim_b_mm = l.b as number
  if (dDay) patch.wall_thickness_mm = l.day as number
  if (dA || dB || dDay)
    doi.push(
      `tiết diện ${tietDien(h.a, h.b, h.day)} → ${tietDien(
        dA ? l.a : h.a,
        dB ? l.b : h.b,
        dDay ? l.day : h.day,
      )}`,
    )

  if (co(l.dai) && !bang(l.dai, h.dai)) {
    patch.cut_length_mm = l.dai
    doi.push(`dài ${soHoac(h.dai)} → ${so(l.dai)}`)
  }
  if (co(l.sl) && !bang(l.sl, h.sl)) {
    patch.qty = l.sl
    doi.push(`số chi tiết ${soHoac(h.sl)} → ${so(l.sl)}`)
  }
  const vl = maVatLieu(l.vatLieu)
  if (vl && vl !== maHoSo(h.vatLieu)) {
    patch.material_kind = vl
    doi.push(`vật liệu ${nhanVatLieu(maHoSo(h.vatLieu))} → ${nhanVatLieu(vl)}`)
  }
  const cum = cumThat(l.cum)
  if (cum && khoaCum(cum) !== khoaCum(h.cum)) {
    patch.cluster_name = cum
    doi.push(`cụm ${(h.cum ?? '').trim() || TRONG} → ${cum}`)
  }
  return { patch, doi }
}

function dongThem(l: KvLenh): KvThem {
  return {
    part_name: l.ten.trim().replace(/\s+/g, ' '),
    cluster_name: cumThat(l.cum),
    material_kind: maVatLieu(l.vatLieu) || null,
    dim_a_mm: co(l.a) ? l.a : null,
    dim_b_mm: co(l.b) ? l.b : null,
    wall_thickness_mm: co(l.day) ? l.day : null,
    cut_length_mm: co(l.dai) ? l.dai : null,
    qty: co(l.sl) ? l.sl : null,
    unit: (l.dvt ?? '').trim() || null,
  }
}

/** Vướng gì thì chưa cập nhật được khung vào hồ sơ; null = được. */
export function chanKhungVeHoSo(input: {
  /** Số dòng khung của bản bảng chi tiết đang xét. */
  soDong: number
  /** Dòng lệnh đã gắn hồ sơ sản phẩm. */
  coHoSo: boolean
  /** Hồ sơ đang khoá. */
  khoa: boolean
}): string | null {
  if (!input.coHoSo)
    return 'Dòng lệnh này chưa gắn hồ sơ sản phẩm — gắn sản phẩm ở lệnh trước.'
  if (input.soDong === 0)
    return 'Bảng chi tiết của sản phẩm này chưa có dòng khung nào — khai khung ở Bảng chi tiết trước.'
  if (input.khoa)
    return 'Hồ sơ sản phẩm đã khoá — mở khoá ở hồ sơ sản phẩm rồi mới cập nhật được.'
  return null
}

/**
 * Dòng hồ sơ người bấm chọn BỎ: chỉ nhận dòng đang nằm trong `chiHoSo` của bản xem trước
 * (khung mà bảng chi tiết không có). Trả danh sách đã bỏ trùng; có dòng lạ thì null.
 */
export function boHopLe(
  chiHoSo: readonly Pick<KvChiHoSo, 'id'>[],
  bo: readonly string[],
): string[] | null {
  const duoc = new Set(chiHoSo.map((r) => r.id))
  const ds = [...new Set(bo)]
  return ds.every((id) => duoc.has(id)) ? ds : null
}

/** Băm ngắn một chuỗi (djb2) — chỉ để nhận ra "đã đổi", không phải để bảo mật. */
function bam(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i += 1) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0
  return h.toString(16)
}

/**
 * Dấu vết của một bản khung trên lệnh, KHÔNG phụ thuộc thứ tự dòng — để biết các dòng
 * lệnh của cùng một sản phẩm có đang mang cùng một bản khung không.
 */
export function vetKhung(lenh: KvLenh[]): string {
  return bam(
    lenh
      .map((l) =>
        [
          khoaTen(l.ten),
          khoaCum(cumThat(l.cum)),
          maVatLieu(l.vatLieu),
          ...[l.a, l.b, l.day, l.dai, l.sl].map((v) => (co(v) ? so(v) : '')),
        ].join('|'),
      )
      .sort()
      .join('\n'),
  )
}

/** Bản xem trước của một sản phẩm — màn bày, máy chủ ghi đúng thứ này. */
export function xemKhungVeHoSo(input: {
  /** Dòng khung của MỘT bản bảng chi tiết (một dòng lệnh). */
  lenh: KvLenh[]
  /** Dòng khung của định mức hồ sơ. */
  hs: KvHoSo[]
  coHoSo: boolean
  khoa: boolean
}): XemKhung & { ghi: GhiKhung } {
  const kho = input.hs.map((h) => ({
    h,
    ten: khoaTen(h.ten),
    cum: khoaCum(h.cum),
    dung: false,
  }))
  const cap: (KvHoSo | null)[] = input.lenh.map(() => null)

  // Lượt 1 — cùng tên + cùng cụm. Lượt 2 — cùng tên (chi tiết đổi cụm). Trùng khoá thì
  // ghép theo thứ tự.
  input.lenh.forEach((l, i) => {
    const ten = khoaTen(l.ten)
    const cum = khoaCum(cumThat(l.cum))
    const m = kho.find((x) => !x.dung && x.ten === ten && x.cum === cum)
    if (!m) return
    m.dung = true
    cap[i] = m.h
  })
  input.lenh.forEach((l, i) => {
    if (cap[i]) return
    const ten = khoaTen(l.ten)
    const m = kho.find((x) => !x.dung && x.ten === ten)
    if (!m) return
    m.dung = true
    cap[i] = m.h
  })

  const ghi: GhiKhung = { them: [], sua: [] }
  let thieuSl = 0
  const dong: KvDongXem[] = input.lenh.map((l, i) => {
    const h = cap[i]
    const cum = cumThat(l.cum)
    if (!h) {
      const g = dongThem(l)
      ghi.them.push(g)
      if (g.qty == null) thieuSl += 1
      return {
        ten: g.part_name,
        cum,
        kieu: 'moi',
        doi: [
          quyCach(l),
          g.qty != null ? `${so(g.qty)} chi tiết / sản phẩm` : 'chưa ghi số chi tiết',
        ],
      }
    }
    const s = dongSua(l, h)
    if (s.doi.length === 0) return { ten: l.ten, cum, kieu: 'giu', doi: [] }
    ghi.sua.push({ id: h.id, patch: s.patch })
    return { ten: l.ten, cum, kieu: 'doi', doi: s.doi }
  })

  const chiHoSo: KvChiHoSo[] = kho
    .filter((x) => !x.dung)
    .map(({ h }) => ({
      id: h.id,
      ten: h.ten,
      cum: (h.cum ?? '').trim() || null,
      quyCach: quyCach(h),
      sl: h.sl,
    }))
  const dem = { moi: 0, doi: 0, giu: 0, chiHoSo: chiHoSo.length }
  for (const d of dong) dem[d.kieu] += 1

  const hsVet = input.hs.map((h) => [
    h.id,
    h.ten,
    h.cum,
    h.vatLieu,
    h.a,
    h.b,
    h.day,
    h.dai,
    h.sl,
  ])
  return {
    dong,
    chiHoSo,
    dem,
    thieuSl,
    chan: chanKhungVeHoSo({
      soDong: input.lenh.length,
      coHoSo: input.coHoSo,
      khoa: input.khoa,
    }),
    phien: bam(JSON.stringify([ghi, hsVet])),
    ghi,
  }
}
