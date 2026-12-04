/**
 * Tên SP phân biệt được trong MỘT lệnh (02/12/2026).
 *
 * Lệnh GIGA có nhiều mã khác nhau mà `name_vi` y hệt (BN0230 / BN0232 cùng
 * "Ghế bank II khung nhôm (20x80)"): chỉ khác sơn (Sơn đen ↔ Dán giấy) và mã
 * khách (…K ↔ …N). Hàm thuần, không chạm DB: nhận các dòng của MỘT lệnh, chỉ
 * những dòng có tên trùng với mã khác mới được nối thêm phần khác biệt — tên
 * không trùng giữ nguyên.
 */
export interface TenSpIn {
  id: string
  product_code: string
  name: string
  customer_item_code?: string | null
  paint?: string | null
}

/** Dòng đầu của ô sơn, gộp khoảng trắng ("Dán giấy \nMã BHA-78810" → "Dán giấy · Mã BHA-78810"). */
function sonGon(p?: string | null): string {
  return (p ?? '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' · ')
}

export function tenSpPhanBiet(lines: TenSpIn[]): Map<string, string> {
  const byName = new Map<string, TenSpIn[]>()
  for (const l of lines) {
    const k = l.name.trim().toLowerCase()
    byName.set(k, [...(byName.get(k) ?? []), l])
  }
  const out = new Map<string, string>()
  for (const group of byName.values()) {
    const codes = new Set(group.map((l) => l.product_code))
    if (codes.size < 2) {
      for (const l of group) out.set(l.id, l.name)
      continue
    }
    const paints = new Set(group.map((l) => sonGon(l.paint)))
    const kh = new Set(group.map((l) => (l.customer_item_code ?? '').trim()))
    for (const l of group) {
      const parts = [l.name]
      if (paints.size > 1 && sonGon(l.paint)) parts.push(sonGon(l.paint))
      if (kh.size > 1 && l.customer_item_code?.trim())
        parts.push(l.customer_item_code.trim())
      out.set(l.id, parts.join(' · '))
    }
  }
  return out
}
