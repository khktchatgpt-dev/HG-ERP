import { chuanTen } from './bom-chua-ma'
import { convertPartNeed, normUnit, type PartQuantities } from './bom-unit'
import {
  PART_GROUP_LABEL,
  PART_GROUP_ORDER,
  partGroupLabel,
  partGroupRank,
} from './part-groups'
import {
  gomVatTu,
  khongDauVtl,
  NGUON_HO_SO,
  type VtlLink,
  type VtlMat,
  type VtlNeed,
} from './vat-tu-theo-lenh'

/**
 * SỐ CẦN TỪ ĐỊNH MỨC HỒ SƠ SẢN PHẨM (24/12/2026). Trang Theo dõi dựng dòng định mức
 * thành dòng "như bảng kê" rồi đi CÙNG phép tính với bảng kê mua (`tinhVatTuLenh`) —
 * một cách so cần – đặt – về cho cả hai nguồn.
 *
 * MỘT NGUỒN CHO MỖI (SẢN PHẨM × LOẠI) — chủ dự án 24/12/2026: "bảng kê của cung ứng
 * trực tiếp từ định mức của hồ sơ sản phẩm; không có định mức thì cung ứng lên bảng kê
 * cho từng loại". Loại nào bảng kê mua của sản phẩm ĐANG có dòng thì lấy bảng kê (bản
 * Cung ứng tự lập, không tự đổi số của lệnh đang chạy); loại còn lại lấy định mức hồ sơ.
 * Hai nguồn không bao giờ cùng góp số cho một loại của một sản phẩm.
 *
 * CHỐT CHỐNG ĐẾM ĐÔI: hai nguồn có thể xếp cùng một vật tư vào hai loại khác nhau (đo
 * 24/12 trên Bàn tròn IBIZA: bảng kê ghi "Mặt bàn tròn Cemboard" ở nhóm MẶT BÀN, hồ
 * sơ ghi ở Bao bì). Nên dòng hồ sơ trùng MÃ KHO hoặc trùng TÊN với một dòng bảng kê
 * của cùng sản phẩm cũng đứng ngoài, dù khác loại.
 *
 * Luật:
 *  · Mọi loại vật tư MUA; trừ khung và gỗ (`LOAI_KHONG_MUA`, chủ dự án 21/11/2026:
 *    không đặt được y như định mức — phần này Thống kê định hình trên lệnh).
 *  · Cùng (sản phẩm, mã kho) gom MỘT dòng, định mức đã đổi sang đơn vị mua của mã
 *    (`convertPartNeed` — cùng phép với bảng kê /planning và tab "Còn phải đặt").
 *  · Dòng chưa có mã kho, mã không có trong danh mục, hoặc không đổi được đơn vị:
 *    vẫn LIỆT KÊ nhưng không so cần – đặt, kèm lý do. Không đoán số.
 *  · Dòng dựng ra KHÔNG nằm trong DB: id dạng `hs-…`, không rà, không sửa được ở đây.
 */

export const LY_DO_CHUA_MA = 'Định mức chưa gắn mã kho'
export const LY_DO_LECH_DON_VI = 'Khác đơn vị với bảng kê mua của sản phẩm khác'
export const NGUON_HO_SO_GHI = 'Định mức hồ sơ sản phẩm'

/** Loại KHÔNG lấy số cần từ định mức: khung và gỗ. Mọi loại còn lại là vật tư mua. */
export const LOAI_KHONG_MUA = ['FRAME', 'WOOD'] as const
const KHONG_MUA = new Set<string>(LOAI_KHONG_MUA)
/** Dòng hồ sơ xếp SAU dòng bảng kê mua của cùng sản phẩm — không chen vào thứ tự của file. */
const SAU_BANG_KE = 100_000
const r4 = (n: number) => Math.round(n * 10_000) / 10_000

/** Mã loại chuẩn của một `group_code` định mức — HARDWARE là tên cũ của NGU_KIM. */
export function loaiCuaMa(code: string | null | undefined): string {
  const k = (code ?? '').trim().toUpperCase()
  if (!k) return 'OTHER'
  return k === 'HARDWARE' ? 'NGU_KIM' : k
}

/** Loại này có lấy số cần từ định mức không (không phải khung, gỗ). */
export const laLoaiMua = (code: string | null | undefined): boolean =>
  !KHONG_MUA.has(loaiCuaMa(code))

export const khoaNhom = (s: string | null | undefined): string =>
  khongDauVtl(s ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()

/** Tên nhóm mà file bảng kê của Cung ứng dùng, ngoài nhãn chuẩn của định mức. */
const NHOM_RIENG: [string, string][] = [
  ['MAT BAN', 'PANEL'],
  ['XOP', 'PACKAGING'],
  ['BO SUA MAT BAN', 'PACKAGING'],
  ['SON', 'SON_HC'],
  ['PHOI', 'OTHER'],
]
const LOAI_THEO_NHAN = new Map<string, string>([
  ...Object.entries(PART_GROUP_LABEL).map(([ma, nhan]): [string, string] => [
    khoaNhom(nhan),
    loaiCuaMa(ma),
  ]),
  ...NHOM_RIENG,
])

/**
 * Loại của một nhóm ghi trên bảng kê mua — `group_name` là chữ tự do ("BAO BÌ", "XỐP",
 * "Ngũ kim"…). Tên lạ thành loại riêng `ten:…`: không trùng mã loại nào của định mức,
 * nên không che dòng hồ sơ nào.
 */
export function loaiCuaNhom(nhom: string | null | undefined): string {
  const k = khoaNhom(nhom)
  if (!k) return 'OTHER'
  const theoNhan = LOAI_THEO_NHAN.get(k)
  if (theoNhan) return theoNhan
  return k in PART_GROUP_LABEL ? loaiCuaMa(k) : `ten:${k}`
}

/**
 * Thứ mà bảng kê mua của từng sản phẩm ĐANG lo — định mức hồ sơ của sản phẩm đó không
 * góp số cho những thứ này. Khoá của ba bảng là id sản phẩm.
 */
export type BangKeLo = {
  /** Loại có ít nhất một dòng bảng kê. */
  loai: Map<string, Set<string>>
  /** Mã kho mà dòng bảng kê đã chọn (không tính mã gợi ý). */
  ma: Map<string, Set<string>>
  /** Tên dòng bảng kê, đã chuẩn hoá (`chuanTen`). */
  ten: Map<string, Set<string>>
}

const themVao = (m: Map<string, Set<string>>, k: string, v: string) => {
  const cu = m.get(k)
  if (cu) cu.add(v)
  else m.set(k, new Set([v]))
}

/** Dựng `BangKeLo` từ dòng bảng kê mua và mã đã chọn. Bỏ qua dòng dựng từ hồ sơ. */
export function bangKeLo(
  needs: Pick<VtlNeed, 'id' | 'product_id' | 'group_name' | 'name' | 'source'>[],
  links: Pick<VtlLink, 'need_id' | 'material_id' | 'is_suggestion'>[] = [],
): BangKeLo {
  const out: BangKeLo = { loai: new Map(), ma: new Map(), ten: new Map() }
  const spCuaDong = new Map<string, string>()
  for (const n of needs) {
    if (n.source === NGUON_HO_SO) continue
    spCuaDong.set(n.id, n.product_id)
    themVao(out.loai, n.product_id, loaiCuaNhom(n.group_name))
    const ten = chuanTen(n.name ?? '')
    if (ten) themVao(out.ten, n.product_id, ten)
  }
  for (const l of links) {
    const sp = spCuaDong.get(l.need_id)
    if (sp && !l.is_suggestion) themVao(out.ma, sp, l.material_id)
  }
  return out
}

/**
 * Người CHỈ có quyền sửa định mức vật tư mua (Cung ứng, 0331) định sửa một dòng định mức
 * ở hồ sơ sản phẩm: trả câu chặn, hoặc null khi được. `nhom` là mọi nhóm mà lượt sửa
 * chạm tới (nhóm đang có của dòng và nhóm sắp chuyển sang). Khung, gỗ không đặt theo định
 * mức (chủ dự án 21/11/2026) và cụm là cấu trúc sản xuất — cả hai do Kỹ thuật, Thống kê
 * khai. Máy chủ (`productsService`) và lưới tab Định mức dùng chung luật này.
 */
export function chanSuaDongMua(input: {
  nhom: (string | null | undefined)[]
  doiCum: boolean
}): string | null {
  if (input.nhom.some((g) => !laLoaiMua(g)))
    return 'Tài khoản này chỉ sửa được định mức vật tư mua. Khung và gỗ do Kỹ thuật, Thống kê khai.'
  if (input.doiCum)
    return 'Tài khoản này không đổi được cụm của dòng định mức. Cụm do Kỹ thuật, Thống kê khai.'
  return null
}

/** Nhãn bày của một mã loại: "PACKAGING" → "Bao bì". */
export const nhanLoai = (loai: string): string => partGroupLabel(loai) ?? loai

/**
 * Loại vật tư MUA mà định mức hồ sơ của từng sản phẩm có dòng — mã loại chuẩn, xếp theo
 * thứ tự của biểu mẫu định mức. Không gồm khung, gỗ.
 */
export function loaiHoSoCo(
  parts: { product_id: string; group_code: string | null }[],
): Map<string, string[]> {
  const gom = new Map<string, Set<string>>()
  for (const p of parts) {
    const loai = loaiCuaMa(p.group_code)
    if (!KHONG_MUA.has(loai)) themVao(gom, p.product_id, loai)
  }
  return new Map(
    [...gom].map(([sp, s]) => [
      sp,
      [...s].sort((a, b) => partGroupRank(a) - partGroupRank(b)),
    ]),
  )
}

/**
 * Loại mà định mức hồ sơ ĐANG là nguồn số cần của một sản phẩm: hồ sơ có dòng
 * (`hsLoai`), bảng kê mua của sản phẩm chưa có dòng nào (`nhomBangKe` = tên nhóm của
 * các dòng bảng kê đang có).
 */
export function loaiHoSoLo(
  hsLoai: readonly string[] | null | undefined,
  nhomBangKe: Iterable<string | null>,
): string[] {
  if (!hsLoai || hsLoai.length === 0) return []
  const bk = new Set([...nhomBangKe].map(loaiCuaNhom))
  return hsLoai.filter((l) => !bk.has(l))
}

/**
 * CHẶN LẬP LOẠI MÀ HỒ SƠ ĐANG LO — thêm một dòng bảng kê vào nhóm `nhom` của sản phẩm.
 * Loại đó bảng kê đã có dòng thì thêm được (bảng kê đang là nguồn của loại). Chưa có mà
 * hồ sơ có định mức thì chặn: thêm một dòng là bảng kê thay hồ sơ làm nguồn của CẢ loại,
 * số cần của mọi dòng định mức loại đó biến khỏi trang Theo dõi. Trả câu chặn, hoặc null.
 * Màn (khoá nhóm trong ô chọn) và máy chủ (`themDong`) dùng chung hàm này.
 */
export function chanLapLoai(input: {
  nhom: string
  nhomBangKe: Iterable<string | null>
  hsLoai: readonly string[] | null | undefined
}): string | null {
  const loai = loaiCuaNhom(input.nhom)
  if (!loaiHoSoLo(input.hsLoai, input.nhomBangKe).includes(loai)) return null
  return `${nhanLoai(loai)} của sản phẩm này đang lấy số cần từ định mức hồ sơ — thêm, sửa ở hồ sơ sản phẩm.`
}

/** Loại vật tư mua theo thứ tự biểu mẫu định mức — mỗi loại một lần, không khung, gỗ. */
const LOAI_MUA: string[] = [...new Set(PART_GROUP_ORDER.map(loaiCuaMa))].filter(
  (l) => !KHONG_MUA.has(l),
)

/**
 * Nhóm để chọn khi thêm một dòng bảng kê: nhóm của sản phẩm, rồi nhóm của sản phẩm khác
 * trong lệnh, rồi nhãn chuẩn của những LOẠI chưa nhóm nào ở trên thuộc về — để lập bảng
 * kê cho loại mà cả lệnh chưa có (tem nhãn, dây kéo…). Lệnh chưa có bảng kê nào thì danh
 * sách là các nhãn chuẩn. Không thêm nhãn cho loại đã có nhóm: "SƠN" và "Sơn & hoá chất"
 * cùng một loại, bày cả hai là mời người gõ tách một loại thành hai nhóm.
 */
export function nhomDeThem(
  nhomSp: readonly string[],
  nhomLenh: readonly string[],
): string[] {
  const ds = [...new Set([...nhomSp, ...nhomLenh])].filter(Boolean)
  const coLoai = new Set(ds.map(loaiCuaNhom))
  return [...ds, ...LOAI_MUA.filter((l) => !coLoai.has(l)).map(nhanLoai)]
}

/**
 * Dòng dựng từ hồ sơ mang nhãn loại của định mức ("Bao bì"); bảng kê của lệnh có thể
 * ghi cùng tên theo lối khác ("BAO BÌ"). Cùng tên (không kể hoa thường, dấu) thì dòng hồ
 * sơ theo cách ghi của bảng kê — ô lọc Nhóm không ra hai nhóm một tên.
 */
export function theoTenNhomBangKe(
  hs: VtlNeed[],
  bangKe: Pick<VtlNeed, 'group_name'>[],
): VtlNeed[] {
  const ten = new Map<string, string>()
  for (const n of bangKe) {
    const k = khoaNhom(n.group_name)
    if (k && n.group_name && !ten.has(k)) ten.set(k, n.group_name)
  }
  if (ten.size === 0) return hs
  return hs.map((n) => {
    const t = ten.get(khoaNhom(n.group_name))
    return t && t !== n.group_name ? { ...n, group_name: t } : n
  })
}

/** Một dòng định mức của hồ sơ sản phẩm (`technical_product_parts`). */
export type HoSoPart = PartQuantities & {
  product_id: string
  sort_order: number
  material_code: string | null
  part_name: string | null
  group_code: string | null
  /** Ghi chú vật liệu của dòng — bày ở cột Quy cách khi dòng chưa có mã. */
  material_note: string | null
}

export type HoSoMat = {
  id: string
  code: string
  name: string
  unit: string
  nhom: string | null
  default_bar_length_m: number | null
}

/**
 * Số dòng định mức của một sản phẩm: `tong` mọi loại; `mua` loại vật tư mua (không
 * phải khung, gỗ); `thay` trong `mua`, số dòng KHÔNG dùng vì bảng kê mua của sản phẩm
 * đang lo (cùng loại, cùng mã kho hoặc cùng tên).
 */
export type HoSoDem = { tong: number; mua: number; thay: number }

type Gop = {
  nhom: string
  ten: string
  dvt: string
  quyCach: string | null
  matId: string | null
  dm: number
  loi: string | null
  /** Tên ghi trên các dòng định mức đã gom vào đây. */
  tenDm: string[]
}

/**
 * Dựng dòng "như bảng kê" từ định mức hồ sơ của các sản phẩm trong `spIds`. `parts`
 * có thể chứa dòng của sản phẩm khác (bị bỏ qua) và mọi loại định mức (để đếm).
 * `daCo` (`bangKeLo`): thứ bảng kê mua của sản phẩm đang lo — bỏ qua, chỉ đếm vào `thay`.
 */
export function nhuCauTuHoSo(input: {
  spIds: string[]
  parts: HoSoPart[]
  mats: HoSoMat[]
  daCo?: BangKeLo
}): {
  needs: VtlNeed[]
  links: VtlLink[]
  mats: VtlMat[]
  dem: Record<string, HoSoDem>
} {
  const matByCode = new Map(input.mats.map((m) => [m.code.trim().toUpperCase(), m]))
  const needs: VtlNeed[] = []
  const links: VtlLink[] = []
  const matDung = new Map<string, VtlMat>()
  const dem: Record<string, HoSoDem> = {}

  for (const spId of input.spIds) {
    const cua = input.parts
      .filter((p) => p.product_id === spId)
      .sort(
        (a, b) =>
          partGroupRank(a.group_code) - partGroupRank(b.group_code) ||
          a.sort_order - b.sort_order,
      )
    const d: HoSoDem = { tong: cua.length, mua: 0, thay: 0 }
    dem[spId] = d
    const loaiLo = input.daCo?.loai.get(spId)
    const maLo = input.daCo?.ma.get(spId)
    const tenLo = input.daCo?.ten.get(spId)

    const gop = new Map<string, Gop>()
    for (const p of cua) {
      const loai = loaiCuaMa(p.group_code)
      if (KHONG_MUA.has(loai)) continue
      d.mua += 1
      const nhom = partGroupLabel(loai) ?? 'Khác'
      const ten = (p.part_name ?? '').trim()
      const code = p.material_code?.trim() || null
      const mat = code ? matByCode.get(code.toUpperCase()) : undefined
      // Bảng kê mua của sản phẩm đang lo: cùng loại, cùng mã kho, hoặc cùng tên.
      if (
        loaiLo?.has(loai) ||
        (mat && (maLo?.has(mat.id) || tenLo?.has(chuanTen(mat.name)))) ||
        (ten && tenLo?.has(chuanTen(ten)))
      ) {
        d.thay += 1
        continue
      }

      if (mat) {
        const key = `m:${mat.id}`
        const g =
          gop.get(key) ??
          gop
            .set(key, {
              nhom,
              ten: mat.name || ten,
              dvt: mat.unit,
              quyCach: null,
              matId: mat.id,
              dm: 0,
              loi: null,
              tenDm: [],
            })
            .get(key)!
        const conv = convertPartNeed(p, {
          unit: mat.unit,
          default_bar_length_m: mat.default_bar_length_m,
        })
        if (!conv.ok) g.loi ??= conv.reason
        else g.dm = r4(g.dm + conv.qty_per_unit)
        if (ten && !g.tenDm.includes(ten)) g.tenDm.push(ten)
        if (!matDung.has(mat.id))
          matDung.set(mat.id, {
            id: mat.id,
            code: mat.code,
            name: mat.name,
            unit: mat.unit,
            nhom: mat.nhom,
          })
        continue
      }

      // Chưa có mã kho (hoặc mã không có trong danh mục): gom theo tên + đơn vị.
      if (!ten) continue
      const key = `t:${loai}|${chuanTen(ten)}|${normUnit(p.unit)}`
      const g =
        gop.get(key) ??
        gop
          .set(key, {
            nhom,
            ten,
            dvt: (p.unit ?? '').trim(),
            quyCach: (p.material_note ?? '').trim() || null,
            matId: null,
            dm: 0,
            loi: code ? `Mã ${code} không có trong danh mục kho` : LY_DO_CHUA_MA,
            tenDm: [],
          })
          .get(key)!
      if (typeof p.qty === 'number' && p.qty > 0) g.dm = r4(g.dm + p.qty)
    }

    let i = 0
    for (const g of gop.values()) {
      i += 1
      const id = `hs-${spId}-${i}`
      // Dòng có mã mà một chi tiết không đổi được đơn vị: tổng còn lại không đủ tin —
      // bỏ trống định mức thay vì bày số thiếu.
      const dm = g.matId && g.loi ? null : g.dm > 0 ? g.dm : null
      // Tên Kỹ thuật ghi trên dòng định mức, khi khác tên của mã trong danh mục kho.
      const tenDm = g.tenDm.filter((t) => chuanTen(t) !== chuanTen(g.ten))
      needs.push({
        id,
        product_id: spId,
        sort_order: SAU_BANG_KE + i,
        group_name: g.nhom,
        name: g.ten,
        spec: g.quyCach,
        unit: g.dvt || null,
        qty_per_product: dm,
        buy_unit: null,
        per_buy_unit: null,
        shared_name: null,
        no_compare: g.loi != null,
        no_compare_reason: g.loi,
        uncertain: false,
        source: NGUON_HO_SO,
        source_note: NGUON_HO_SO_GHI,
        note: tenDm.length > 0 ? `Tên ở định mức: ${tenDm.join(' · ')}` : null,
        question: null,
        question_to: null,
        reviewed_at: null,
        reviewed_by_name: null,
        created_at: '',
        updated_at: '',
      })
      if (g.matId)
        links.push({
          need_id: id,
          material_id: g.matId,
          spec_match: null,
          is_suggestion: false,
        })
    }
  }
  return { needs, links, mats: [...matDung.values()], dem }
}

/** Hai đơn vị cộng được với nhau: trùng nhau, hoặc cùng là đơn vị đếm chiếc (cái / con). */
const cungDonVi = (a: string | null, b: string | null): boolean => {
  if (normUnit(a) === normUnit(b)) return true
  const conv = convertPartNeed({ qty: 1, unit: a }, { unit: b ?? '' })
  return conv.ok && conv.basis === 'count'
}

/**
 * Lệnh có cả sản phẩm theo bảng kê mua lẫn sản phẩm theo hồ sơ, dùng CHUNG một mã:
 * hai nguồn có thể ghi khác đơn vị (bảng kê ghi mét + quy đổi ra cuộn, hồ sơ đã đổi
 * sang đơn vị của mã). Cộng thẳng là sai số — khi đó dòng hồ sơ thành "không so", và
 * theo luật của `tinhCanVtl` cả vật tư không so, kèm lý do.
 */
export function chanLechDonVi(needs: VtlNeed[], links: VtlLink[]): VtlNeed[] {
  const laHs = (n: VtlNeed) => n.source === NGUON_HO_SO
  if (!needs.some(laHs) || needs.every(laHs)) return needs
  const byId = new Map(needs.map((n) => [n.id, n]))
  const lech = new Set<string>()
  for (const ids of gomVatTu(needs, links)) {
    const ds = ids.map((id) => byId.get(id)!)
    const hs = ds.filter(laHs)
    const bk = ds.filter((n) => !laHs(n))
    if (hs.length === 0 || bk.length === 0) continue
    const khac =
      bk.some((n) => n.per_buy_unit != null) ||
      hs.some((h) => bk.some((b) => !cungDonVi(h.unit, b.unit)))
    if (khac) for (const n of hs) lech.add(n.id)
  }
  if (lech.size === 0) return needs
  return needs.map((n) =>
    lech.has(n.id) ? { ...n, no_compare: true, no_compare_reason: LY_DO_LECH_DON_VI } : n,
  )
}
