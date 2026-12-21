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

/**
 * Tra điểm làm ngoài của một Ô (mã × cụm × công đoạn) cho tab Tiến độ (Màn 4): ô nằm
 * trong khoảng công đoạn của phương án cả SP, hoặc của phương án đúng cụm đó. `cluster`
 * null = dòng mã hàng (chỉ phương án cả SP). Trả tên điểm, không trùng.
 */
export function traDiemNgoai(
  plans: Pick<
    PhuongAn,
    'product_code' | 'cluster_name' | 'stage_from' | 'stage_to' | 'supplier_name'
  >[],
  stages: StageRef[],
): (productCode: string, cluster: string | null, stage: string) => string[] {
  const m = new Map<string, Set<string>>()
  for (const p of plans) {
    for (const st of khoang(stages, p.stage_from, p.stage_to)) {
      const k = `${p.product_code}\u0000${p.cluster_name ?? ''}\u0000${st}`
      const s = m.get(k) ?? new Set<string>()
      s.add(tenDiemGon(p.supplier_name))
      m.set(k, s)
    }
  }
  return (code, cluster, stage) => {
    const out = new Set(m.get(`${code}\u0000\u0000${stage}`) ?? [])
    if (cluster)
      for (const x of m.get(`${code}\u0000${cluster}\u0000${stage}`) ?? []) out.add(x)
    return [...out]
  }
}

/** Một đoạn công đoạn liền nhau cùng một tập phương án ngoài — vẽ thành MỘT dải gộp ô. */
export type DoanNgoai = {
  /** Mã công đoạn trong đoạn, theo thứ tự lộ trình chung. */
  stages: string[]
  /** Điểm (tên gọn) + số đang ở điểm, gộp các phương án cùng điểm. */
  diem: { ten: string; o_diem: number }[]
}

/**
 * Dải ô Tiến độ (UX vòng 1, U-5): với một dòng (mã, cụm) — cụm null là dòng mã — trả các
 * đoạn công đoạn liền nhau có cùng tập phương án đi ngoài. Dòng mã chỉ tính phương án cả
 * SP; dòng cụm tính cả SP + đúng cụm (cùng luật traDiemNgoai). `oDiem` = số ở điểm theo
 * phương án (lib/gia-cong-so), thiếu thì 0; chỉ cộng khi đơn vị của phương án trùng dòng.
 */
export function traDaiNgoai(
  plans: Pick<
    PhuongAn,
    'id' | 'product_code' | 'cluster_name' | 'stage_from' | 'stage_to' | 'supplier_name'
  >[],
  oDiem: Record<string, { o_diem: number } | undefined>,
  stages: StageRef[],
): (productCode: string, cluster: string | null) => DoanNgoai[] {
  const pham = new Map(plans.map((p) => [p.id, khoang(stages, p.stage_from, p.stage_to)]))
  return (code, cluster) => {
    const ps = plans.filter(
      (p) =>
        p.product_code === code &&
        (p.cluster_name == null || (cluster != null && p.cluster_name === cluster)),
    )
    const out: DoanNgoai[] = []
    let khoaTruoc = ''
    for (const st of stages) {
      const co = ps.filter((p) => pham.get(p.id)?.includes(st.code))
      const khoa = co.map((p) => p.id).join(',')
      if (!khoa) {
        khoaTruoc = ''
        continue
      }
      if (khoa === khoaTruoc) {
        out[out.length - 1].stages.push(st.code)
        continue
      }
      khoaTruoc = khoa
      const diem = new Map<string, number>()
      for (const p of co) {
        const t = tenDiemGon(p.supplier_name)
        // Số ở điểm của phương án cả SP đếm theo BỘ — trên dòng cụm chỉ ghi tên, không ghi
        // số (12 bộ ≠ 12 cụm khi cụm 4/SP).
        const cungDonVi = (p.cluster_name ?? null) === cluster
        diem.set(
          t,
          (diem.get(t) ?? 0) + (cungDonVi ? Math.max(0, oDiem[p.id]?.o_diem ?? 0) : 0),
        )
      }
      out.push({
        stages: [st.code],
        diem: [...diem].map(([ten, o_diem]) => ({ ten, o_diem })),
      })
    }
    return out
  }
}

/**
 * Tên gọn của điểm cho ô hẹp: bỏ phần pháp nhân đứng đầu ("CÔNG TY TNHH SẢN XUẤT VÀ
 * XUẤT KHẨU DRAGON" → "DRAGON"). NCC không có tên ngắn thì ô Tiến độ chỉ còn chữ
 * "Công ty…" — đo 18/12: 3/5 điểm gia công không có tên ngắn. Tên đầy đủ vẫn ở tooltip.
 */
export function tenDiemGon(ten: string): string {
  const BO =
    /^(CÔNG TY|CTY|TNHH|CỔ PHẦN|CP|MTV|MỘT THÀNH VIÊN|SẢN XUẤT|SX|THƯƠNG MẠI|TM|DỊCH VỤ|DV|XUẤT NHẬP KHẨU|XUẤT KHẨU|NHẬP KHẨU|VÀ|&|-)\s+/iu
  // "Cá nhân — Anh Cảnh" → "Anh Cảnh" (UX vòng 1, U-3): nhãn cá nhân bày riêng nơi cần.
  let t = ten.trim().replace(/^cá nhân\s*[—–-]\s*/iu, '')
  for (let i = 0; i < 12; i++) {
    const n = t.replace(BO, '')
    if (n === t) break
    t = n
  }
  return t || ten.trim()
}

/**
 * Điểm là cá nhân hay công ty (UX vòng 1, U-3 — nhãn nhỏ cạnh tên gọn). Danh mục NCC
 * đặt tên điểm cá nhân dạng "Cá nhân — Anh Cảnh"; còn lại coi là công ty.
 */
export const laCaNhan = (ten: string): boolean => /^cá nhân\b/iu.test(ten.trim())

/** Nhãn ngắn trong ô: một điểm thì tên, nhiều thì "n điểm". */
export const nhanDiem = (ten: string[]): string =>
  ten.length === 1 ? ten[0] : `${ten.length} điểm`

/**
 * Lệnh đi ngoài TRỌN (B1-6): mọi mã SP của lệnh đều đi ngoài cả SP đủ số. Các màn kế
 * hoạch (Vào việc, Lệnh SX "Chưa định hình / Chưa giao tổ", Giao tổ & hạn) thôi đòi
 * bảng chi tiết và giao tổ cho lệnh này. Đi ngoài một phần thì vẫn đòi phần còn lại.
 */
export function lenhDiNgoaiTron(
  plans: (Pick<PhuongAn, 'product_code' | 'cluster_name' | 'qty'> & {
    production_order_id: string
  })[],
  lines: { production_order_id: string; product_code: string | null; qty: number }[],
): Set<string> {
  const can = new Map<string, Map<string, number>>()
  for (const l of lines) {
    const code = (l.product_code ?? '').trim()
    const m = can.get(l.production_order_id) ?? new Map<string, number>()
    m.set(code, (m.get(code) ?? 0) + (Number(l.qty) || 0))
    can.set(l.production_order_id, m)
  }
  const out = new Set<string>()
  for (const [lsx, m] of can) {
    const ps = plans.filter((p) => p.production_order_id === lsx)
    if (!ps.length || m.has('')) continue
    const tron = maDiNgoaiTron(ps, m)
    if ([...m.keys()].every((k) => tron.has(k))) out.add(lsx)
  }
  return out
}

/** Dòng tham chiếu trên trang đơn gia công (Màn 4): mỗi lệnh một dòng "mã, mã · phạm vi". */
export type ThamChieuDon = { lsx_id: string; lsx_code: string; text: string }

export function thamChieuDon(
  rows: {
    production_order_id: string
    lsx_code: string
    product_code: string
    cluster_name: string | null
  }[],
): ThamChieuDon[] {
  const by = new Map<string, typeof rows>()
  for (const r of rows)
    by.set(r.production_order_id, [...(by.get(r.production_order_id) ?? []), r])
  return [...by.values()].map((rs) => {
    const ma = [...new Set(rs.map((r) => r.product_code))]
    const cum = [
      ...new Set(rs.map((r) => r.cluster_name).filter((c): c is string => !!c)),
    ]
    const caSp = rs.some((r) => r.cluster_name == null)
    const phamVi = [caSp ? 'cả SP' : null, cum.length ? `${cum.length} cụm` : null]
      .filter(Boolean)
      .join(' + ')
    return {
      lsx_id: rs[0].production_order_id,
      lsx_code: rs[0].lsx_code,
      text: `${ma.slice(0, 4).join(', ')}${ma.length > 4 ? ` +${ma.length - 4}` : ''} · ${phamVi}`,
    }
  })
}
