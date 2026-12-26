import { chuanTen } from './bom-chua-ma'
import { COUNT_UNITS, normUnit } from './bom-unit'
import {
  khoaNhom,
  LOAI_KHONG_MUA,
  loaiCuaMa,
  loaiCuaNhom,
  nhanLoai,
} from './vat-tu-lenh-ho-so'

/**
 * CẬP NHẬT MỘT LOẠI CỦA BẢNG KÊ MUA VÀO ĐỊNH MỨC HỒ SƠ SẢN PHẨM (Phần 2, 24/12/2026).
 *
 * Chủ dự án 24/12: "không có định mức hồ sơ thì cung ứng lên bảng kê cho từng loại và có
 * thể cập nhật vào hồ sơ sản phẩm". Hàm ở đây thuần: dòng bảng kê của MỘT loại + dòng hồ
 * sơ đang có → dòng sẽ THÊM, dòng sẽ SỬA (đúng ô nào), và câu chặn. Máy chủ ghi, màn xem
 * trước cùng một kết quả.
 *
 * BỔ SUNG VÀ SỬA TẠI CHỖ — KHÔNG XOÁ, KHÔNG THAY CẢ DÒNG. Bản đầu thay trọn các dòng của
 * loại; chạy thử trên 182 dòng bảng kê của 02/26-27 - ROSCO thì thấy thay trọn làm hồ sơ
 * mất mã đang gắn, mất tiêu đề khối, mất kích thước và số dẫn xuất của dòng. Nên:
 *   · dòng bảng kê CHƯA có ở hồ sơ (ghép theo tên) → thêm;
 *   · dòng đã có → chỉ sửa ô bảng kê có tiếng nói: định mức, đơn vị, mã kho; quy cách và
 *     ghi chú chỉ ĐIỀN THÊM, không đè chữ hồ sơ đang có;
 *   · dòng hồ sơ không có trên bảng kê → giữ nguyên, chỉ báo số dòng.
 *
 * BẢNG KÊ GIỮ NGUYÊN và vẫn là nguồn số cần của loại đó trên trang Theo dõi: mã thay
 * thế, quy đổi đơn vị mua (làm tròn lên cả lệnh), "không so", việc rà là lớp mua hàng —
 * định mức hồ sơ không giữ được. Vì vậy việc này không làm đổi số cần của lệnh đang chạy.
 *
 * Luật từng ô:
 *  · Định mức: số của bảng kê, làm tròn 4 số lẻ như cột của hồ sơ. Bảng kê để trống thì
 *    không đụng.
 *  · Đơn vị: dòng có mã, các mã cùng một đơn vị, không khai quy đổi, không "không so"
 *    thì bảng kê đang tính 1 : 1 với đơn vị của mã (1 cái thùng = 1 Thùng) → hồ sơ ghi
 *    đơn vị của MÃ, để các màn đọc hồ sơ so được với đơn mua. Còn lại giữ đơn vị của dòng.
 *  · Mã kho: một mã → mã đó. Nhiều mã → giữ mã hồ sơ đang gắn nếu nằm trong số đó, không
 *    thì lấy mã gắn trước nhất; mọi mã ghi vào ghi chú. Bảng kê chưa gắn mã → không đụng
 *    mã của hồ sơ.
 *  · Quy đổi đơn vị mua ghi vào ghi chú ("1 Bì = 104 cái"); định mức giữ theo đơn vị
 *    của dòng (4 cái / sản phẩm).
 *  · Khung, gỗ không đi đường này (chủ dự án 21/11/2026).
 */

/** Dòng bảng kê mua — phần dùng để ghi về hồ sơ. */
export type BkDong = {
  id: string
  sort_order: number
  group_name: string | null
  name: string
  spec: string | null
  unit: string | null
  qty_per_product: number | null
  buy_unit: string | null
  per_buy_unit: number | null
  no_compare: boolean
  note: string | null
}

/** Mã ĐÃ CHỌN của một dòng bảng kê (không tính mã gợi ý), kèm đơn vị của mã ở kho. */
export type BkMa = { need_id: string; code: string; unit: string | null }

/** Dòng định mức đang có ở hồ sơ sản phẩm. */
export type HsDong = {
  id: string
  group_code: string
  part_name: string
  qty: number | null
  unit: string | null
  material_code: string | null
  material_note: string | null
  note: string | null
}

/** Dòng định mức sẽ THÊM vào hồ sơ. */
export type HsThem = {
  group_code: string
  section_title: string | null
  part_name: string
  material_code: string | null
  material_note: string | null
  qty: number | null
  unit: string | null
  note: string | null
}

/** Ô sẽ SỬA trên một dòng hồ sơ đang có — chỉ mang ô đổi. */
export type HsSua = Partial<
  Pick<HsDong, 'qty' | 'unit' | 'material_code' | 'material_note' | 'note'>
>

/**
 * `moi` thêm dòng · `doi` đổi định mức / đơn vị / mã · `dien` chỉ điền thêm quy cách,
 * ghi chú · `giu` đã khớp.
 */
export type KieuDong = 'moi' | 'doi' | 'dien' | 'giu'

/**
 * Một dòng của bản xem trước, theo thứ tự bảng kê. `doi`: dòng sửa thì là các ô đổi; dòng
 * mới thì là định mức và mã sẽ ghi (để người bấm thấy dòng nào còn trống).
 */
export type DongXem = { ten: string; kieu: KieuDong; doi: string[] }

export type XemVeHoSo = {
  loai: string
  nhan: string
  dong: DongXem[]
  /** Tên dòng hồ sơ cùng loại mà bảng kê không có — giữ nguyên, không xoá. */
  chiHoSo: string[]
  dem: { moi: number; doi: number; dien: number; giu: number; chiHoSo: number }
  /** Số dòng bảng kê gắn nhiều mã / có quy đổi — hồ sơ chỉ ghi được vào ghi chú. */
  nhieuMa: number
  quyDoi: number
  /** Vướng gì thì chưa cập nhật được; null = được. */
  chan: string | null
  /** Dấu vết của hai phía lúc xem — gửi lại khi ghi; lệch là có người vừa sửa. */
  phien: string
}

/** Bản xem trước gửi xuống màn: thêm sản phẩm và cờ người xem có được ghi không. */
export type XemVeHoSoKq = XemVeHoSo & {
  sp: { code: string; name: string }
  duocGhi: boolean
}

/** Phần máy chủ dùng để ghi — màn không cần. */
export type GhiVeHoSo = { them: HsThem[]; sua: { id: string; patch: HsSua }[] }

const KHONG_MUA = new Set<string>(LOAI_KHONG_MUA)
const gon = (s: string | null | undefined): string => (s ?? '').trim()
const r4 = (n: number): number => Math.round(n * 10_000) / 10_000
const so = (n: number | null): string =>
  n == null ? '—' : String(r4(n)).replace('.', ',')
const chu = (s: string | null): string => gon(s) || '—'
const cungMa = (a: string | null, b: string | null): boolean =>
  gon(a).toUpperCase() === gon(b).toUpperCase()
/**
 * Cùng đơn vị: bỏ qua hoa thường và dấu ("Cái" = "cái"); các đơn vị đếm chiếc coi là
 * một ("cái" = "con") — cùng luật với phép quy đổi số cần của định mức.
 */
const cungDvt = (a: string | null, b: string | null): boolean => {
  const [x, y] = [normUnit(a), normUnit(b)]
  return x === y || (COUNT_UNITS.has(x) && COUNT_UNITS.has(y))
}

/** Dòng hồ sơ thuộc một loại — HARDWARE là tên cũ của NGU_KIM, tính là một. */
export const hoSoCuaLoai = (hs: HsDong[], loai: string): HsDong[] =>
  hs.filter((p) => loaiCuaMa(p.group_code) === loai)

/** Dòng bảng kê của một loại, theo thứ tự bảng kê. */
export const bangKeCuaLoai = (dong: BkDong[], loai: string): BkDong[] =>
  dong
    .filter((d) => loaiCuaNhom(d.group_name) === loai)
    .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id))

/**
 * Mã nhóm định mức để ghi dòng MỚI của một loại: mã mà hồ sơ đang dùng cho loại đó; chưa
 * có thì mã chuẩn của loại, miễn là danh mục nhóm định mức có. null = danh mục không có
 * nhóm nào cho loại này (không thêm dòng được, vì mã nhóm là khoá ngoại).
 */
export function maNhomGhi(
  loai: string,
  hsCuaLoai: HsDong[],
  maHopLe: readonly string[],
): string | null {
  const dangDung = hsCuaLoai[0]?.group_code
  if (dangDung) return dangDung
  const ung = loai === 'NGU_KIM' ? ['NGU_KIM', 'HARDWARE'] : [loai]
  return ung.find((m) => maHopLe.includes(m)) ?? null
}

/** Điều bảng kê muốn hồ sơ ghi cho một dòng — chưa so với hồ sơ. */
type Muon = {
  ten: string
  nhom: string
  quyCach: string
  dm: number | null
  dvt: string
  /** Mã đã chọn, theo thứ tự gắn. */
  ma: string[]
  /** Chú thích sinh từ bảng kê: quy đổi, danh sách mã. */
  chuThich: string[]
  ghiChu: string
}

function muonCua(d: BkDong, ma: BkMa[]): Muon {
  const coQuyDoi = d.per_buy_unit != null && d.per_buy_unit > 0
  // Các mã cùng một đơn vị, không quy đổi, có so: bảng kê tính 1 : 1 với đơn vị của mã.
  const dvtMa = gon(ma[0]?.unit)
  const mot = dvtMa !== '' && ma.every((m) => normUnit(m.unit) === normUnit(dvtMa))
  const dvt = mot && !coQuyDoi && !d.no_compare ? dvtMa : gon(d.unit)
  return {
    ten: gon(d.name),
    nhom: gon(d.group_name),
    quyCach: gon(d.spec),
    dm: d.qty_per_product != null && d.qty_per_product > 0 ? r4(d.qty_per_product) : null,
    dvt,
    ma: ma.map((m) => m.code),
    chuThich: [
      coQuyDoi && gon(d.buy_unit)
        ? `1 ${gon(d.buy_unit)} = ${so(d.per_buy_unit)} ${gon(d.unit)}`.trim()
        : '',
      ma.length > 1 ? `Mã kho dùng được: ${ma.map((m) => m.code).join(', ')}` : '',
    ].filter(Boolean),
    ghiChu: gon(d.note),
  }
}

/** Ghi chú đang có + các chú thích bảng kê chưa nằm trong đó. */
function gopGhiChu(cu: string | null, them: string[]): string | null {
  const co = gon(cu)
  const thieu = them.filter((t) => !co.includes(t))
  return [co, ...thieu].filter(Boolean).join(' · ') || null
}

/** Dòng bảng kê chưa có ở hồ sơ → dòng định mức mới. */
function dongThem(m: Muon, maNhom: string, nhanChuan: string): HsThem {
  return {
    group_code: maNhom,
    // Bảng kê chia một loại thành vài nhóm (BAO BÌ, XỐP): giữ tên nhóm làm tiêu đề khối.
    section_title: m.nhom && khoaNhom(m.nhom) !== nhanChuan ? m.nhom : null,
    part_name: m.ten,
    material_code: m.ma[0] ?? null,
    material_note: m.quyCach || null,
    qty: m.dm,
    unit: m.dvt || null,
    note: gopGhiChu(m.ghiChu, m.chuThich),
  }
}

/** Dòng đã có ở hồ sơ → ô nào sửa, và câu ngắn cho từng ô. */
function dongSua(m: Muon, p: HsDong): { patch: HsSua; doi: string[]; chinh: boolean } {
  const patch: HsSua = {}
  const doi: string[] = []
  if (m.dm != null && (p.qty == null || r4(p.qty) !== m.dm)) {
    patch.qty = m.dm
    doi.push(`định mức ${so(p.qty)} → ${so(m.dm)}`)
  }
  if (m.dvt && !cungDvt(m.dvt, p.unit)) {
    patch.unit = m.dvt
    doi.push(`đơn vị ${chu(p.unit)} → ${m.dvt}`)
  }
  const ma = m.ma.find((c) => cungMa(c, p.material_code)) ?? m.ma[0] ?? null
  if (ma && !cungMa(ma, p.material_code)) {
    patch.material_code = ma
    doi.push(`mã ${chu(p.material_code)} → ${ma}`)
  }
  const chinh = doi.length > 0
  if (m.quyCach && !gon(p.material_note)) {
    patch.material_note = m.quyCach
    doi.push('thêm quy cách')
  }
  const ghiChu = gopGhiChu(p.note, m.chuThich)
  if (ghiChu !== (gon(p.note) || null)) {
    patch.note = ghiChu
    doi.push('thêm ghi chú')
  }
  return { patch, doi, chinh }
}

/** Vướng gì thì chưa cập nhật được một loại vào hồ sơ; null = được. */
export function chanVeHoSo(input: {
  loai: string
  /** Số dòng bảng kê của loại. */
  soDong: number
  /** Số dòng sẽ thêm mới. */
  soThem: number
  /** Hồ sơ đang khoá. */
  khoa: boolean
  /** Mã nhóm định mức cho dòng mới; null = danh mục không có nhóm cho loại này. */
  maNhom: string | null
}): string | null {
  if (input.loai.startsWith('ten:'))
    return 'Nhóm này không thuộc loại vật tư nào của định mức — đổi nhóm của các dòng trước.'
  if (KHONG_MUA.has(input.loai))
    return 'Khung, gỗ không cập nhật vào hồ sơ từ bảng kê mua.'
  if (input.soDong === 0)
    return 'Bảng kê mua của sản phẩm chưa có dòng nào thuộc loại này.'
  if (input.khoa)
    return 'Hồ sơ sản phẩm đã khoá — mở khoá ở hồ sơ sản phẩm rồi mới cập nhật được.'
  if (input.soThem > 0 && !input.maNhom)
    return `Danh mục nhóm định mức chưa có nhóm ${nhanLoai(input.loai)} — thêm nhóm ở hồ sơ sản phẩm trước.`
  return null
}

/** Băm ngắn một chuỗi (djb2) — chỉ để nhận ra "đã đổi", không phải để bảo mật. */
function bam(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i += 1) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0
  return h.toString(16)
}

/** Bản xem trước của một (sản phẩm × loại) — màn bày, máy chủ ghi đúng thứ này. */
export function xemVeHoSo(input: {
  loai: string
  dong: BkDong[]
  ma: BkMa[]
  /** Mọi dòng định mức của sản phẩm. */
  hs: HsDong[]
  khoa: boolean
  /** Mã nhóm định mức có trong danh mục. */
  maHopLe: readonly string[]
}): XemVeHoSo & { ghi: GhiVeHoSo } {
  const hsCuaLoai = hoSoCuaLoai(input.hs, input.loai)
  const cua = bangKeCuaLoai(input.dong, input.loai)
  const maNhom = maNhomGhi(input.loai, hsCuaLoai, input.maHopLe)
  const nhanChuan = khoaNhom(nhanLoai(input.loai))

  const maCua = new Map<string, BkMa[]>()
  for (const m of input.ma) {
    const ds = maCua.get(m.need_id) ?? []
    if (!ds.some((x) => cungMa(x.code, m.code))) ds.push(m)
    maCua.set(m.need_id, ds)
  }
  // Ghép theo tên (bỏ hoa thường, dấu cách thừa); trùng tên thì ghép theo thứ tự.
  const con = new Map<string, HsDong[]>()
  for (const p of hsCuaLoai) {
    const k = chuanTen(p.part_name)
    con.set(k, [...(con.get(k) ?? []), p])
  }

  const ghi: GhiVeHoSo = { them: [], sua: [] }
  const dong: DongXem[] = cua.map((d) => {
    const m = muonCua(d, maCua.get(d.id) ?? [])
    const p = con.get(chuanTen(m.ten))?.shift()
    if (!p) {
      const g = dongThem(m, maNhom ?? input.loai, nhanChuan)
      ghi.them.push(g)
      return {
        ten: m.ten,
        kieu: 'moi',
        doi: [
          g.qty != null
            ? `định mức ${so(g.qty)} ${g.unit ?? ''}`.trim()
            : 'chưa có định mức',
          g.material_code ? `mã ${g.material_code}` : 'chưa gắn mã',
        ],
      }
    }
    const s = dongSua(m, p)
    if (s.doi.length === 0) return { ten: m.ten, kieu: 'giu', doi: [] }
    ghi.sua.push({ id: p.id, patch: s.patch })
    return { ten: m.ten, kieu: s.chinh ? 'doi' : 'dien', doi: s.doi }
  })
  const chiHoSo = [...con.values()].flat().map((p) => p.part_name)
  const dem = { moi: 0, doi: 0, dien: 0, giu: 0, chiHoSo: chiHoSo.length }
  for (const d of dong) dem[d.kieu] += 1

  const hsVet = hsCuaLoai.map((p) => [
    p.id,
    p.part_name,
    p.qty,
    p.unit,
    p.material_code,
    p.material_note,
    p.note,
  ])
  return {
    loai: input.loai,
    nhan: nhanLoai(input.loai),
    dong,
    chiHoSo,
    dem,
    nhieuMa: cua.filter((d) => (maCua.get(d.id)?.length ?? 0) > 1).length,
    quyDoi: cua.filter((d) => d.per_buy_unit != null && d.per_buy_unit > 0).length,
    chan: chanVeHoSo({
      loai: input.loai,
      soDong: cua.length,
      soThem: ghi.them.length,
      khoa: input.khoa,
      maNhom,
    }),
    phien: bam(JSON.stringify([ghi, hsVet])),
    ghi,
  }
}
