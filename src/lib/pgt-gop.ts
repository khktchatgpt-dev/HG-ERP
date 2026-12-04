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
    // Vết ghi số của TỪNG dòng thật ("16 → 6") — mục nhiều đợt thì số đó
    // không khớp số người dùng đã sửa (40 → 30), nên bỏ số, giữ ngày + lý do.
    sua_vet: noi(
      parts.map((l) =>
        parts.length > 1 && l.sua_vet
          ? l.sua_vet.replace(/sửa giao [\d.,]+ → [\d.,]+/g, 'sửa số giao')
          : l.sua_vet,
      ),
    ),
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

/**
 * NHẬN THEO CỤM (04/12/2026, Thống kê: "giao là giao chi tiết nhưng nhận về
 * sẽ là cụm"): trang phiếu bày chi tiết GOM dưới tên cụm — tổ nhận xác nhận cả
 * cụm một lượt, thiếu mới mở ra sửa từng chi tiết. Chỉ gom khi một cụm có ≥ 2
 * chi tiết; dòng là cả cụm (tên = tên cụm) hay chi tiết rời đứng một mình.
 * Thứ tự theo lần xuất hiện đầu. Thuần, có test.
 */
export type NhomCum<M> =
  | { kind: 'cum'; key: string; product_code: string; cluster: string; muc: M[] }
  | { kind: 'muc'; muc: M }

export const cumKey = (l: { product_code: string; cluster: string | null }) =>
  `${l.product_code}|${l.cluster ?? ''}`

export function nhomCum<
  M extends { product_code: string; cluster: string | null; name: string },
>(muc: M[]): NhomCum<M>[] {
  const laChiTiet = (m: M) => !!m.cluster && m.cluster !== m.name
  const dem = new Map<string, number>()
  for (const m of muc) if (laChiTiet(m)) dem.set(cumKey(m), (dem.get(cumKey(m)) ?? 0) + 1)
  const out: NhomCum<M>[] = []
  const nhom = new Map<string, Extract<NhomCum<M>, { kind: 'cum' }>>()
  for (const m of muc) {
    const k = cumKey(m)
    if (!laChiTiet(m) || (dem.get(k) ?? 0) < 2) {
      out.push({ kind: 'muc', muc: m })
      continue
    }
    let g = nhom.get(k)
    if (!g) {
      g = {
        kind: 'cum',
        key: k,
        product_code: m.product_code,
        cluster: m.cluster!,
        muc: [],
      }
      nhom.set(k, g)
      out.push(g)
    }
    g.muc.push(m)
  }
  return out
}
