import { raiSo } from './pgt-nhom'

/**
 * GỘP dòng phiếu giao theo MỤC (chi tiết / cụm) cho trang phiếu + tờ in
 * (03/12/2026, chủ dự án: "đợt xuất thì đâu có liên quan gì đến bảng chi
 * tiết" → "gộp luôn"). Dòng thật vẫn tách theo dòng lệnh (mỗi đợt một
 * production_transfers); người dùng chỉ thấy MỘT dòng mỗi mục, và số sửa /
 * số nhận gõ ở mục được rải xuống dòng thật bằng `raiTheoGiao`. Thuần, có test.
 */
export type GopLine = {
  id: string
  product_code: string
  cluster: string | null
  name: string
  spec: string | null
  unit: string
  qty: number
  received_qty: number | null
  diff_reason: string | null
  note: string | null
  sua_vet: string | null
}

export type Muc<L extends GopLine> = L & {
  /** Dòng thật của mục, giữ thứ tự phiếu. */
  parts: L[]
}

const r3 = (x: number) => Math.round(x * 1000) / 1000
const noi = (xs: (string | null)[]) => {
  const u = [...new Set(xs.map((x) => x?.trim()).filter(Boolean))]
  return u.length ? u.join(' · ') : null
}

export const mucKey = (l: GopLine) =>
  `${l.product_code}|${l.cluster ?? ''}|${l.name}|${l.spec ?? ''}|${l.unit}`

/** Gộp theo SP · cụm · tên · quy cách · đơn vị, thứ tự xuất hiện đầu tiên. */
export function gopDong<L extends GopLine>(lines: L[]): Muc<L>[] {
  const m = new Map<string, L[]>()
  for (const l of lines) m.set(mucKey(l), [...(m.get(mucKey(l)) ?? []), l])
  return [...m].map(([key, parts]) => ({
    ...parts[0],
    id: key,
    qty: r3(parts.reduce((a, l) => a + l.qty, 0)),
    received_qty: parts.some((l) => l.received_qty == null)
      ? null
      : r3(parts.reduce((a, l) => a + (l.received_qty ?? 0), 0)),
    diff_reason: noi(parts.map((l) => l.diff_reason)),
    note: noi(parts.map((l) => l.note)),
    sua_vet: noi(parts.map((l) => l.sua_vet)),
    parts,
  }))
}

/**
 * Rải `total` của một mục xuống dòng thật: mỗi dòng nhận tối đa số đang giao
 * của nó theo thứ tự, dư dồn dòng cuối. Giảm số thì dòng CUỐI về 0 trước.
 * Trả đủ mọi id (dòng không nhận gì = 0).
 */
export function raiTheoGiao(
  parts: { id: string; qty: number }[],
  total: number,
): Record<string, number> {
  const rai = raiSo(
    parts.map((p) => ({ component_id: p.id, on_hand: p.qty })),
    total,
  )
  return Object.fromEntries(parts.map((p) => [p.id, rai[p.id] ?? 0]))
}
