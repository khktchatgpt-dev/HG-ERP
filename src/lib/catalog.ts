/**
 * CATALOG SP GỬI KHÁCH (25/11/2026) — hàm thuần: chỉ những trường khách được
 * thấy. Không có giá vốn, định mức, lệnh, hồ sơ nội bộ: mapper chỉ chọn đúng các
 * cột dưới đây, nên thêm trường nội bộ vào `ExistingSp` cũng không lọt ra file.
 */
import { FRAME_MATERIALS, PRODUCT_TYPES } from './product-code'
import type { ExistingSp } from './sp-excel'

/** Khoá sessionStorage để màn Thư viện truyền danh sách id sang trang in. */
export const CATALOG_KEY = 'catalog-ids'

export type CatalogItem = {
  id: string
  code: string
  name: string
  customer: string | null
  customerCode: string | null
  /** "R×S×C mm" — rỗng nếu thiếu đủ ba kích thước. */
  kichThuoc: string
  vatLieu: string
  /** Mã loại (2 chữ đầu mã HG: CH, TB…) và tên loại để nhóm trang. */
  loai: string
  loaiTen: string
  imageUrl: string | null
}

export function kichThuocText(
  l: number | null,
  w: number | null,
  h: number | null,
): string {
  if (!l || !w || !h) return ''
  const n = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 0 })
  return `${n(l)} × ${n(w)} × ${n(h)} mm`
}

export function vatLieuText(code: string | null): string {
  if (!code) return ''
  return FRAME_MATERIALS.find((m) => m.code === code)?.label ?? ''
}

/** Sắp theo mã HG — file gửi khách đọc theo mã là dễ nhất. */
export function catalogItems(
  sps: ExistingSp[],
  imageUrlOf: (fileId: string) => string,
): CatalogItem[] {
  return [...sps]
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      customer: p.customer_name,
      customerCode: p.customer_item_code,
      kichThuoc: kichThuocText(p.length_mm, p.width_mm, p.height_mm),
      vatLieu: vatLieuText(p.frame_material),
      loai: p.code.slice(0, 2),
      loaiTen: PRODUCT_TYPES.find((t) => t.code === p.code.slice(0, 2))?.label ?? 'Khác',
      imageUrl: p.image_file_id ? imageUrlOf(p.image_file_id) : null,
    }))
}
