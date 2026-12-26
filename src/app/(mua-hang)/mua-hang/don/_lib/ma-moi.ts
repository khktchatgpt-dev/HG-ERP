import { kgPerM, isSheetLike, rhoFor } from '@/lib/metal-weight'
import { unitWarning } from '@/lib/material-form-guards'
import { nhomChoDongTuGo, NHOM_GO } from '@/lib/nhom-dong-tu-go'
import { sameUnit, type PastedPoLine } from '@/lib/po-paste'
import type { PoMaterial } from '@/lib/po-material.types'
import { guessTemplate } from '@/lib/po-template-guess'
import type { PoTemplate } from '@/lib/po-template'
import type { MaterialTaxonomy } from '@/modules/dept/warehouse/taxonomy.service'

/**
 * MÃ MỚI MỞ NGAY TRONG HỘP DÁN (B2, 25/12/2026) — phần thuần: điền sẵn từ tờ, soát
 * thiếu, dựng thân gửi `POST /api/dept/warehouse/materials`. Mã do máy chủ cấp theo nhóm
 * và cũng chính máy chủ chặn trùng tên + quy cách; ở đây không có đường ghi riêng.
 */
export type MaMoi = { name: string; spec: string; unit: string; group: string }

/** Nhóm đoán được thì điền sẵn, không chắc thì để trống bắt chọn — nhóm quyết định đầu mã. */
export function doanNhom(
  t: PoTemplate,
  name: string,
  candidates: PoMaterial[],
  tax: MaterialTaxonomy,
): string {
  const co = (g: string | null | undefined) =>
    g && tax.groups.some((x) => x.name === g) ? g : ''
  // Mã gần giống cùng nằm một nhóm là chỗ dựa tốt nhất.
  const nhom = new Set(candidates.map((c) => c.group_name))
  if (nhom.size === 1) {
    const g = co(candidates[0].group_name)
    if (g) return g
  }
  const theoTen = nhomChoDongTuGo(name)
  if (theoTen !== NHOM_GO || t === 'wood') return co(theoTen)
  const theoMau = tax.groups.filter((g) => g.po_template === t)
  return theoMau.length === 1 ? theoMau[0].name : ''
}

export function maMoiTuDong(
  t: PoTemplate,
  p: PastedPoLine,
  candidates: PoMaterial[],
  tax: MaterialTaxonomy,
): MaMoi {
  const unit = p.unit?.trim() ?? ''
  return {
    name: p.name.slice(0, 200),
    spec: (p.spec ?? '').slice(0, 200),
    // "cái" / "CÁI" trên tờ → nhãn chuẩn của danh mục.
    unit: unit ? (tax.units.find((u) => sameUnit(u, unit)) ?? unit.slice(0, 30)) : '',
    group: doanNhom(t, p.name, candidates, tax),
  }
}

/** Ô còn thiếu của một mã mới; rỗng = tạo được. */
export function thieuGi(m: MaMoi): string[] {
  return [!m.name.trim() && 'tên', !m.group && 'nhóm', !m.unit.trim() && 'ĐVT'].filter(
    (x): x is string => !!x,
  )
}

/** ĐVT không có trong danh mục: nói gần giống nhãn nào, hoặc là nhãn lạ. */
export function dvtLa(m: MaMoi, tax: MaterialTaxonomy): string | null {
  const w = unitWarning(m.unit, tax.units)
  if (!w) return null
  return w.kind === 'suggest'
    ? `ĐVT "${m.unit}" gần giống "${w.suggest}"`
    : `ĐVT "${m.unit}" chưa có trong danh mục`
}

/**
 * Barem kg/m như form khai vật tư: đọc từ tên cho hàng CÂY tính tiền theo cân. Số ghi
 * trên tờ chỉ nhận khi máy không đọc được hoặc hai số khớp nhau trong 5%; lệch thì để
 * trống — barem sai nhân vào tiền của mọi đơn sau.
 */
function kgM(t: PoTemplate, m: MaMoi, p: PastedPoLine, tax: MaterialTaxonomy) {
  const doc = kgPerM(m.name, rhoFor(m.name, m.group)).kg
  const g = guessTemplate(m.name, null, doc)
  const mau = !g.reason.startsWith('không suy được')
    ? g.template
    : (tax.groups.find((x) => x.name === m.group)?.po_template ?? t)
  if (mau !== 'aluminium' && mau !== 'metal_kg') return null
  if (isSheetLike(m.name) || /^(tấm|cuộn|tờ|khổ)/i.test(m.unit.trim())) return null
  if (p.kgm == null) return doc
  if (doc == null) return p.kgm
  return Math.abs(p.kgm - doc) / doc <= 0.05 ? p.kgm : null
}

export function thanMaMoi(
  t: PoTemplate,
  m: MaMoi,
  p: PastedPoLine,
  tax: MaterialTaxonomy,
) {
  return {
    name: m.name.trim(),
    unit: m.unit.trim(),
    spec: m.spec.trim() || null,
    group_name: m.group,
    material_grade: p.grade?.trim().slice(0, 100) || null,
    kg_per_m: kgM(t, m, p, tax),
  }
}
