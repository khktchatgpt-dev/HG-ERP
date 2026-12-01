/**
 * SỔ CÔNG ĐOẠN · TẦNG TỔNG QUAN (bản vẽ 01/12/2026
 * https://claude.ai/artifact/GDwpPjrfSVPL8xo8UUo93t, artboard A — duyệt Q1–Q7).
 *
 * Mỗi lệnh một dòng, mỗi công đoạn một cột: đã làm LŨY KẾ / cần theo ĐÚNG đơn vị
 * (chi tiết · cụm · bộ — không cộng hai đơn vị). Số lấy từ `khoiLuongOf` (cùng hàm
 * khối "Khối lượng theo công đoạn" của Hồ sơ lệnh). Cột "Vướng" chỉ chỗ phải nhìn:
 * vượt cần (đỏ), công đoạn sau vượt công đoạn trước cùng đơn vị (cam), mã chưa định
 * hình (xám). Thuần, có test; client dùng chung.
 */

export type TqO = {
  level: 'part' | 'cluster' | 'unit'
  unit: string
  needed: number
  done: number
}

export type TqLenh = {
  id: string
  code: string
  customer: string | null
  status: string
  n_ma: number
  /** Số dòng SP chưa có bảng chi tiết — số cần chưa gồm chúng. */
  unshaped: number
  /** Ngày sổ gần nhất của lệnh (null = chưa ghi) — ô bấm sang mở đúng tháng đó. */
  ghi_cuoi: string | null
  /** công đoạn → các đơn vị (đơn vị chính trước). Thiếu khoá = lệnh không đi qua. */
  o: Record<string, TqO[]>
}

export type TqVuong = { tone: 'stop' | 'warn' | 'mut'; text: string }

export type TqChip = 'co-so' | 'chua' | 'vuot' | 'tat-ca'

const LEVEL_RANK: Record<TqO['level'], number> = { unit: 0, cluster: 1, part: 2 }

/** Đã có số ở bất kỳ công đoạn nào. */
export const coSo = (l: TqLenh) =>
  Object.values(l.o).some((us) => us.some((u) => u.done > 0))

const vuotCan = (l: TqLenh, nhan: (c: string) => string) =>
  Object.entries(l.o)
    .filter(([, us]) => us.some((u) => u.needed > 0 && u.done > u.needed))
    .map(([c]) => nhan(c))

/**
 * Vướng của một lệnh — theo thứ tự công đoạn `thuTu` (danh mục). Cam khi công
 * đoạn SAU (cùng đơn vị) có số lớn hơn công đoạn TRƯỚC liền kề đi qua: thường
 * là thiếu sổ ở công đoạn trước hoặc ghi nhầm.
 */
export function vuongOf(
  l: TqLenh,
  thuTu: readonly string[],
  nhan: (code: string) => string,
): TqVuong[] {
  const out: TqVuong[] = []
  const vuot = vuotCan(l, nhan)
  if (vuot.length) out.push({ tone: 'stop', text: `Vượt cần ở ${vuot.join(', ')}` })
  const cd = thuTu.filter((c) => l.o[c])
  const sauHon: string[] = []
  for (let i = 1; i < cd.length; i++) {
    const truoc = l.o[cd[i - 1]]
    const sau = l.o[cd[i]]
    for (const u of sau) {
      const t = truoc.find((x) => x.level === u.level && x.unit === u.unit)
      if (t && u.done > t.done) {
        sauHon.push(`${nhan(cd[i])} > ${nhan(cd[i - 1])}`)
        break
      }
    }
  }
  if (sauHon.length) out.push({ tone: 'warn', text: sauHon.join(' · ') })
  if (l.unshaped > 0)
    out.push({ tone: 'mut', text: `${l.unshaped} dòng SP chưa định hình` })
  return out
}

export function locChip(l: TqLenh, chip: TqChip): boolean {
  if (chip === 'tat-ca') return true
  if (chip === 'co-so') return coSo(l)
  if (chip === 'chua') return !coSo(l)
  return Object.values(l.o).some((us) =>
    us.some((u) => u.needed > 0 && u.done > u.needed),
  )
}

/** Đếm chip bằng ĐÚNG vị từ lọc — số trên chip là lời hứa (nguyên tắc 3). */
export function demChip(ds: readonly TqLenh[]): Record<TqChip, number> {
  const c = (k: TqChip) => ds.filter((l) => locChip(l, k)).length
  return { 'co-so': c('co-so'), chua: c('chua'), vuot: c('vuot'), 'tat-ca': ds.length }
}

/** Cột: công đoạn có ít nhất một lệnh đang bày đi qua, theo thứ tự danh mục. */
export function cotCongDoan(ds: readonly TqLenh[], thuTu: readonly string[]): string[] {
  return thuTu.filter((c) => ds.some((l) => l.o[c]))
}

export const sapDonVi = (us: readonly TqO[]) =>
  [...us].sort((a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level])

/** % đã làm / cần (cắt 0–100 để vẽ thanh); cần 0 → null. */
export function phanTram(u: TqO): number | null {
  if (!(u.needed > 0)) return null
  return Math.round((u.done / u.needed) * 100)
}

export function timKhop(l: TqLenh, q: string): boolean {
  const s = q.trim().toLowerCase()
  if (!s) return true
  return [l.code, l.customer ?? ''].some((x) => x.toLowerCase().includes(s))
}
