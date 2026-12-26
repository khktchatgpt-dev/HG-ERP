import type { PoLastLine } from './po-material.types'
import { normalizeUnit } from './unit'

/**
 * NHỚ THÔNG TIN VẬT TƯ TỪ CÁC ĐƠN ĐÃ LÊN (27/12/2026) — chủ dự án: "mỗi lần lên đơn phải
 * thêm lại thông tin chứ không tự lưu". Trước đây chỉ nhìn đúng MỘT dòng gần nhất: ô nào
 * dòng ấy để trống là mất, dù đơn trước nữa có ghi; kg, dài cây, m³, giá thì không đọc.
 * Đo 27/12: 360/899 mã đã mua có giá trên đơn cũ mà lên đơn mới vẫn trống giá.
 *
 * Nay mỗi ô lấy số MỚI NHẤT CÓ GHI. Số đi thành cụm (ba cạnh, giá + cách tính, đóng gói)
 * lấy trọn cụm từ một dòng — ghép hai đơn vào nhau là ra số không có thật.
 */
export type DongCu = {
  created_at: string
  template: string | null
  currency: string | null
  /** ĐVT riêng của dòng; null = theo danh mục. */
  line_unit: string | null
  material_grade: string | null
  dimension_text: string | null
  finish: string | null
  open_style: string | null
  carton_basis: string | null
  spec: string | null
  warranty_text: string | null
  unit2: string | null
  price_basis: string | null
  pack_unit: string | null
} & Record<
  | 'pcs_per_ctn'
  | 'dm_per_sp'
  | 'area_m2'
  | 'inner_l_mm'
  | 'inner_w_mm'
  | 'inner_h_mm'
  | 'price_per_m2'
  | 'print_fee'
  | 'weight_per_m'
  | 'bar_length_m'
  | 'weight_per_unit'
  | 'm3_per_unit'
  | 'unit2_per_unit'
  | 'unit_price'
  | 'pack_size',
  unknown
>

const so = (v: unknown): number | null => {
  const n = v == null || v === '' ? NaN : Number(v)
  return Number.isFinite(n) && n > 0 ? n : null
}
const chu = (v: string | null | undefined): string | null => v?.trim() || null

export function gopDongCu(rows: readonly DongCu[], dvt: string): PoLastLine | null {
  if (rows.length === 0) return null
  const moi = [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at))
  // Số tính trên MỘT ĐVT chỉ còn nghĩa khi dòng cũ đặt cùng ĐVT (từng có Cây ↔ Kg).
  const dv = (u: string) => normalizeUnit(u).toLowerCase()
  const cungDvt = moi.filter((r) => !chu(r.line_unit) || dv(r.line_unit!) === dv(dvt))
  const dau = <T>(ds: readonly DongCu[], f: (r: DongCu) => T | null): T | null => {
    for (const r of ds) {
      const v = f(r)
      if (v != null) return v
    }
    return null
  }
  const canh = moi.find((r) => so(r.inner_l_mm) && so(r.inner_w_mm) && so(r.inner_h_mm))
  const qd = cungDvt.find((r) => so(r.unit2_per_unit) && chu(r.unit2))
  const goi = cungDvt.find((r) => so(r.pack_size) && chu(r.pack_unit))
  const gia = cungDvt.find((r) => so(r.unit_price))
  return {
    material_grade: dau(moi, (r) => chu(r.material_grade)),
    dimension_text: dau(moi, (r) => chu(r.dimension_text)),
    finish: dau(moi, (r) => chu(r.finish)),
    open_style: dau(moi, (r) => chu(r.open_style)),
    pcs_per_ctn: dau(moi, (r) => so(r.pcs_per_ctn)),
    dm_per_sp: dau(moi, (r) => so(r.dm_per_sp)),
    area_m2: dau(moi, (r) => so(r.area_m2)),
    inner_l_mm: so(canh?.inner_l_mm),
    inner_w_mm: so(canh?.inner_w_mm),
    inner_h_mm: so(canh?.inner_h_mm),
    price_per_m2: dau(moi, (r) => so(r.price_per_m2)),
    print_fee: dau(moi, (r) => so(r.print_fee)),
    carton_basis: dau(moi, (r) => chu(r.carton_basis)),
    spec: dau(moi, (r) => chu(r.spec)),
    warranty_text: dau(moi, (r) => chu(r.warranty_text)),
    weight_per_m: dau(moi, (r) => so(r.weight_per_m)),
    bar_length_m: dau(moi, (r) => so(r.bar_length_m)),
    weight_per_unit: dau(cungDvt, (r) => so(r.weight_per_unit)),
    m3_per_unit: dau(cungDvt, (r) => so(r.m3_per_unit)),
    unit2_per_unit: so(qd?.unit2_per_unit),
    unit2: chu(qd?.unit2),
    pack_size: so(goi?.pack_size),
    pack_unit: chu(goi?.pack_unit),
    gia: gia
      ? {
          so: so(gia.unit_price)!,
          currency: gia.currency ?? 'VND',
          template: gia.template,
          theo: gia.price_basis === 'unit2' ? 'unit2' : 'unit',
          ngay: gia.created_at.slice(0, 10),
        }
      : null,
  }
}
