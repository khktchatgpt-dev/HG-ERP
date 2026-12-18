/**
 * PHƯƠNG ÁN LÀM NGOÀI (gia công ngoài B1, 17/12/2026 — bản vẽ
 * https://claude.ai/artifact/XjhnTj3ksfKYmBZrchjSDa, duyệt B1-1…B1-7).
 *
 * Một phương án = một phần của lệnh đi ngoài: MÃ SP (gộp mọi đợt — B1-3) × phạm vi
 * (cả SP hoặc một cụm theo TÊN trên lệnh) × khoảng công đoạn × điểm × SL (null =
 * theo thực tế giao — B1-4). Thuần, dùng chung màn (client) và service (server) để
 * câu chặn trên màn và lỗi máy chủ là MỘT luật.
 */

export type StageRef = { code: string; label: string }

export type PhuongAn = {
  id: string
  product_code: string
  /** null = cả SP. */
  cluster_name: string | null
  stage_from: string
  stage_to: string
  supplier_id: string
  supplier_name: string
  /** null = theo thực tế giao. */
  qty: number | null
  due_date: string | null
  po_id: string | null
  po_code: string | null
  note: string | null
  auto_created: boolean
}

export type CumLenh = { name: string; qty_per_unit: number; can: number }

/** Một mã SP của lệnh, gộp mọi dòng (đợt). */
export type PhamVi = {
  product_code: string
  product_name: string
  unit: string
  /** Σ SL các dòng cùng mã. */
  qty: number
  /** Số dòng (đợt) gộp vào. */
  dot: number
  clusters: CumLenh[]
}

type LineIn = {
  product_code: string
  product_name: string
  unit: string
  qty: number
  rows: { tier: string; name: string; qty_per_unit: number }[]
}

/** Gộp dòng lệnh theo mã SP; cụm lấy theo TÊN (dòng `cluster` đầu tiên của mỗi tên). */
export function phamViTuLenh(lines: LineIn[]): PhamVi[] {
  const out = new Map<string, PhamVi & { qpu: Map<string, number> }>()
  for (const l of lines) {
    const code = l.product_code.trim()
    if (!code) continue
    let pv = out.get(code)
    if (!pv) {
      pv = {
        product_code: code,
        product_name: l.product_name,
        unit: l.unit,
        qty: 0,
        dot: 0,
        clusters: [],
        qpu: new Map(),
      }
      out.set(code, pv)
    }
    pv.qty += l.qty
    pv.dot += 1
    for (const r of l.rows) {
      if (r.tier !== 'cluster' || pv.qpu.has(r.name)) continue
      pv.qpu.set(r.name, r.qty_per_unit > 0 ? r.qty_per_unit : 1)
    }
  }
  return [...out.values()].map(({ qpu, ...pv }) => ({
    ...pv,
    clusters: [...qpu.entries()].map(([name, q]) => ({
      name,
      qty_per_unit: q,
      can: pv.qty * q,
    })),
  }))
}

/** "Cần" của một phạm vi: cả SP = SL SP; cụm = SL SP × số cụm/SP. Không thấy cụm → null. */
export function canCua(pv: PhamVi, cluster: string | null): number | null {
  if (cluster == null) return pv.qty
  return pv.clusters.find((c) => c.name === cluster)?.can ?? null
}

/** Mã công đoạn trong khoảng [from..to] theo thứ tự danh mục; sai thứ tự / thiếu → []. */
export function khoang(stages: StageRef[], from: string, to: string): string[] {
  const a = stages.findIndex((s) => s.code === from)
  const b = stages.findIndex((s) => s.code === to)
  if (a < 0 || b < 0 || b < a) return []
  return stages.slice(a, b + 1).map((s) => s.code)
}

const giao = (x: string[], y: string[]) => x.some((c) => y.includes(c))

export type PhuongAnNhap = {
  product_code: string
  /** null = cả SP; mảng = một phương án mỗi cụm. */
  cluster_names: string[] | null
  stage_from: string
  stage_to: string
  supplier_id: string
  qty: number | null
}

const fmt = (n: number) => n.toLocaleString('vi-VN')

/**
 * Câu chặn của một lượt khai / sửa. Rỗng = lưu được. `plans` là các phương án MỞ
 * khác của lệnh (khi sửa, bỏ chính dòng đang sửa ra trước khi gọi).
 */
export function chanPhuongAn(
  v: PhuongAnNhap,
  ctx: { stages: StageRef[]; phamVi: PhamVi[]; plans: PhuongAn[] },
): string[] {
  const out: string[] = []
  const pv = ctx.phamVi.find((p) => p.product_code === v.product_code)
  if (!pv) return ['Chọn sản phẩm của lệnh']
  if (v.cluster_names && v.cluster_names.length === 0) out.push('Chọn ít nhất một cụm')
  for (const c of v.cluster_names ?? [])
    if (!pv.clusters.some((x) => x.name === c)) out.push(`Cụm "${c}" không có trên lệnh`)
  if (!v.stage_from || !v.stage_to) out.push('Chọn công đoạn Từ – Đến')
  const ks = khoang(ctx.stages, v.stage_from, v.stage_to)
  if (v.stage_from && v.stage_to && ks.length === 0)
    out.push('"Đến công đoạn" đứng trước "Từ công đoạn"')
  if (!v.supplier_id) out.push('Chọn điểm gia công')
  if (v.qty != null && !(v.qty > 0)) out.push('Số lượng phải lớn hơn 0, hoặc để trống')

  for (const cluster of v.cluster_names ?? [null]) {
    const ten = cluster ?? 'cả SP'
    const cung = ctx.plans.filter(
      (p) => p.product_code === v.product_code && p.cluster_name === cluster,
    )
    if (
      cung.some(
        (p) =>
          p.supplier_id === v.supplier_id &&
          p.stage_from === v.stage_from &&
          p.stage_to === v.stage_to,
      )
    )
      out.push(`${ten}: điểm này đã có phương án cùng khoảng công đoạn — sửa dòng đó`)
    if (v.qty == null || ks.length === 0) continue
    const can = canCua(pv, cluster)
    if (can == null) continue
    const khac = cung
      .filter(
        (p) => p.qty != null && giao(khoang(ctx.stages, p.stage_from, p.stage_to), ks),
      )
      .reduce((s, p) => s + (p.qty ?? 0), 0)
    if (v.qty + khac > can)
      out.push(
        `${ten}: SL ${fmt(v.qty)} + đã khai ${fmt(khac)} ở điểm khác vượt cần ${fmt(can)}`,
      )
  }
  return out
}

/**
 * Phần XƯỞNG còn làm của một phạm vi = Cần − Σ SL đi ngoài. Có phương án "theo thực
 * tế" (SL trống) thì chưa biết trước → null (B2 tính từ phiếu giao).
 */
export function xuongLam(
  pv: PhamVi,
  cluster: string | null,
  plans: PhuongAn[],
): number | null {
  const can = canCua(pv, cluster)
  if (can == null) return null
  const cung = plans.filter(
    (p) => p.product_code === pv.product_code && p.cluster_name === cluster,
  )
  if (cung.some((p) => p.qty == null)) return null
  return Math.max(0, can - cung.reduce((s, p) => s + (p.qty ?? 0), 0))
}

/**
 * Mã đi ngoài CẢ SP trọn số lượng (B1-6): các màn kế hoạch thôi đòi bảng chi tiết /
 * giao tổ cho mã này. Đi ngoài một phần hoặc "theo thực tế" thì vẫn đòi.
 */
export function maDiNgoaiTron(
  plans: Pick<PhuongAn, 'product_code' | 'cluster_name' | 'qty'>[],
  canTheoMa: Map<string, number>,
): Set<string> {
  const sum = new Map<string, number>()
  for (const p of plans) {
    if (p.cluster_name != null || p.qty == null) continue
    sum.set(p.product_code, (sum.get(p.product_code) ?? 0) + p.qty)
  }
  const out = new Set<string>()
  for (const [code, s] of sum) {
    const can = canTheoMa.get(code)
    if (can != null && can > 0 && s >= can) out.add(code)
  }
  return out
}

/** Bảng: phương án gom theo mã SP (thứ tự mã trên lệnh), trong mã xếp cả SP trước rồi theo cụm. */
export function gomTheoMa(
  phamVi: PhamVi[],
  plans: PhuongAn[],
): { pv: PhamVi; plans: PhuongAn[] }[] {
  return phamVi
    .map((pv) => ({
      pv,
      plans: plans
        .filter((p) => p.product_code === pv.product_code)
        .sort(
          (a, b) =>
            (a.cluster_name ?? '').localeCompare(b.cluster_name ?? '', 'vi') ||
            a.supplier_name.localeCompare(b.supplier_name, 'vi'),
        ),
    }))
    .filter((g) => g.plans.length > 0)
}
