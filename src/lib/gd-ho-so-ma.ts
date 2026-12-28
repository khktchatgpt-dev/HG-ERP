import { FRAME_MATERIALS } from './product-code'

/**
 * Thông tin sản phẩm ở đầu màn Chi tiết một mã của Giám đốc: kích thước, vật liệu, ngày
 * giao gom từ hồ sơ và từ các dòng của lệnh. Thuần, có test; null / rỗng = chưa khai.
 */
export type DotGiao = { ngay: string | null; sl: number }
export type VatLieu = { ten: string; mo_ta: string }

/** Cột yêu cầu trên tờ lệnh, theo thứ tự đọc. */
const COT_LENH: readonly (readonly [string, string])[] = [
  ['son', 'Sơn'],
  ['may', 'Mây, dây'],
  ['nem', 'Nệm'],
  ['go', 'Gỗ'],
  ['kinh', 'Kính'],
]

const gon = (s: unknown) =>
  typeof s === 'string' ? s.replace(/\s+/g, ' ').replace(/ ,/g, ',').trim() : ''

export function kichThuoc(p: {
  length_mm: number | null
  width_mm: number | null
  height_mm: number | null
}): string | null {
  const d = [p.length_mm, p.width_mm, p.height_mm].map((x) => Number(x ?? 0))
  if (d.some((x) => !(x > 0))) return null
  return `${d.map((x) => x.toLocaleString('vi-VN')).join(' × ')} mm`
}

/**
 * Khung lấy theo hồ sơ (mã XX nghĩa là chưa xác định nên bỏ), rồi mô tả chất liệu của hồ
 * sơ, rồi yêu cầu trên tờ lệnh. Các dòng của lệnh ghi khác nhau thì giữ đủ từng cách.
 */
export function vatLieu(
  p: {
    material: string | null
    frame_material: string | null
    base_material: string | null
  } | null,
  specs: readonly unknown[],
): VatLieu[] {
  const out: VatLieu[] = []
  const khung = [p?.frame_material, p?.base_material].find((x) => x && x !== 'XX')
  if (khung)
    out.push({
      ten: 'Khung',
      mo_ta: FRAME_MATERIALS.find((m) => m.code === khung)?.label ?? khung,
    })
  const chat = gon(p?.material)
  if (chat) out.push({ ten: 'Chất liệu', mo_ta: chat })
  for (const [k, ten] of COT_LENH) {
    const ds = new Map<string, string>()
    for (const s of specs) {
      const v = s && typeof s === 'object' ? gon((s as Record<string, unknown>)[k]) : ''
      if (v && !ds.has(v.toLowerCase())) ds.set(v.toLowerCase(), v)
    }
    if (ds.size) out.push({ ten, mo_ta: [...ds.values()].join('; ') })
  }
  return out
}

/** Cộng số lượng theo ngày giao, ngày gần trước, phần chưa có ngày đứng cuối. */
export function dotGiao(
  dong: readonly { ship_date: string | null; qty: number | string }[],
): DotGiao[] {
  const m = new Map<string | null, number>()
  for (const d of dong) {
    const k = d.ship_date?.slice(0, 10) ?? null
    m.set(k, (m.get(k) ?? 0) + Number(d.qty))
  }
  return [...m]
    .map(([ngay, sl]) => ({ ngay, sl }))
    .sort((a, b) => (a.ngay ?? '9999').localeCompare(b.ngay ?? '9999'))
}
