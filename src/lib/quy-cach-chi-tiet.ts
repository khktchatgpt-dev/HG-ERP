/**
 * QUY CÁCH một dòng của Bảng chi tiết lệnh, viết gọn cho phiếu giao tổ và phiếu in
 * (02/12/2026): `Sắt · 20×20×1.0 · 520` = vật liệu · tiết diện (rộng × dày, × thành
 * ống nếu có) · dài cắt (mm). Thiếu phần nào thì bỏ phần đó; trống cả thì null.
 * Thuần, client dùng được.
 */
export type QuyCachInput = {
  material_type: string | null
  spec_width_mm: number | null
  spec_thickness_mm: number | null
  wall_thickness_mm: number | null
  spec_length_mm: number | null
}

const so = (n: number) => String(Math.round(n * 100) / 100)

export function quyCachChiTiet(c: QuyCachInput): string | null {
  const tietDien = [c.spec_width_mm, c.spec_thickness_mm, c.wall_thickness_mm]
    .filter((x): x is number => x != null && x > 0)
    .map(so)
    .join('×')
  const parts = [
    c.material_type?.trim() || null,
    tietDien || null,
    c.spec_length_mm != null && c.spec_length_mm > 0 ? so(c.spec_length_mm) : null,
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : null
}
