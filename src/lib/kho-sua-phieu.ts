/**
 * SỬA SỐ LƯỢNG PHIẾU NHẬP TẠI CHỖ (09/12/2026, chủ dự án: "khi chỉnh sửa phiếu nhập
 * chỉ có thể đảo phiếu chứ không cho sửa trực tiếp").
 *
 * Luật thuần, dùng chung cho hộp sửa (client) và máy chủ: so số gõ với dòng sổ, ra
 * danh sách đổi + câu "đã đổi gì" + câu chặn. Số đổi NGAY trên dòng sổ của phiếu
 * (không phiếu đảo, không phiếu điều chỉnh); số gốc chỉ còn ở lịch sử sửa (0317).
 */
import { parseNum } from './cut-plan/paste'

export type DongSua = {
  /** id dòng sổ (warehouse_movements.id) */
  id: string
  code: string
  name: string
  unit: string
  qty: number
  /** Hàng QC loại trên dòng — có thì không sửa được dòng đó (đã vào đối chiếu NCC). */
  qty_rejected?: number
}

export type DoiDong = {
  id: string
  code: string
  name: string
  unit: string
  truoc: number
  sau: number
}

const lam6 = (n: number) => Math.round(n * 1e6) / 1e6
const soVn = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 6 })

/** Đọc ô gõ: trống = giữ số cũ; gõ sai = NaN. */
export function docO(s: string | undefined): number | null {
  if (s == null || s.trim() === '') return null
  const n = parseNum(s.trim())
  return n == null || !Number.isFinite(n) ? Number.NaN : lam6(n)
}

export function soSanhSua(
  dong: DongSua[],
  go: Record<string, string>,
): { doi: DoiDong[]; chan: string | null; tomTat: string } {
  const doi: DoiDong[] = []
  for (const d of dong) {
    const n = docO(go[d.id])
    if (n == null) continue
    if (Number.isNaN(n)) return { doi: [], chan: `${d.code}: số gõ không đọc được`, tomTat: '' } // prettier-ignore
    if (n < 0) return { doi: [], chan: `${d.code}: số lượng không được âm`, tomTat: '' }
    if (Math.abs(n - d.qty) < 1e-9) continue
    if ((d.qty_rejected ?? 0) > 0)
      return {
        doi: [],
        chan: `${d.code}: dòng có hàng QC loại — xử bằng phiếu trả NCC, không sửa tại chỗ`,
        tomTat: '',
      }
    doi.push({ id: d.id, code: d.code, name: d.name, unit: d.unit, truoc: d.qty, sau: n })
  }
  if (doi.length === 0) return { doi, chan: 'Chưa đổi số dòng nào', tomTat: '' }
  const conLai = dong.filter((d) => {
    const x = doi.find((c) => c.id === d.id)
    return (x ? x.sau : d.qty) > 0
  })
  if (conLai.length === 0)
    return {
      doi,
      chan: 'Mọi dòng về 0 — muốn bỏ cả phiếu thì dùng Đảo phiếu',
      tomTat: '',
    }
  return { doi, chan: null, tomTat: tomTatDoi(doi) }
}

/** "NK-0236: 2 → 0 Kg · NK-0042: 1 → 1,5 Cây" — câu ghi vào lịch sử sửa. */
export function tomTatDoi(doi: DoiDong[]): string {
  return doi.map((d) => `${d.code}: ${soVn(d.truoc)} → ${soVn(d.sau)} ${d.unit}`.trim()).join(' · ') // prettier-ignore
}

/**
 * Phần bớt theo vật tư (chỉ phần giảm) — máy chủ kiểm tồn còn đủ để trừ: hàng đã
 * xuất dùng thì không bớt được trên phiếu nhập.
 */
export function phanBot(doi: (DoiDong & { material_id: string })[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const d of doi) {
    const bot = d.truoc - d.sau
    if (bot > 1e-9) m.set(d.material_id, lam6((m.get(d.material_id) ?? 0) + bot))
  }
  return m
}
