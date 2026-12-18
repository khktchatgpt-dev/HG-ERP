/**
 * ĐẠT GIA CÔNG → SỔ SẢN LƯỢNG (B2 bước 3a, bản vẽ CqEaovg9… Màn 4, Q7).
 *
 * Phiếu gia công ghi theo ĐƠN VỊ CỦA PHƯƠNG ÁN: cụm (phương án một cụm) hoặc bộ (cả
 * SP). Sổ sản lượng đếm theo (thành phần × công đoạn): chi tiết, cụm, bộ. Hàm này
 * quy một số đạt về đúng các ô sổ mà khoảng công đoạn của phương án đi qua — để Hồ
 * sơ lệnh, Ghi sản lượng đọc CÙNG một số qua `entriesService.summary`.
 *
 * Luật:
 *  - Một mã nằm ở nhiều dòng (đợt): KHÔNG chia đợt theo tỉ lệ — rót lần lượt theo thứ
 *    tự dòng, mỗi dòng tới đủ "cần" của nó, phần dư dồn dòng cuối (như Thống kê ghi
 *    theo tổng đơn của mã, 10/12/2026).
 *  - Cả SP: mọi thành phần của dòng có công đoạn trong khoảng nhận đạt × (cần của nó /
 *    SL dòng). Chi tiết bị gộp vào cụm mặc nhiên nhận thêm ở các công đoạn của cụm mặc
 *    nhiên (từ hàn) — cụm mặc nhiên SUY từ chúng nên phải có số ở đó.
 *  - Một cụm: dòng cụm nhận đạt; chi tiết trong cụm nhận đạt × (cần chi tiết / cần cụm).
 *    Cụm mặc nhiên: chi tiết bị gộp nhận đạt × (cần / SL dòng).
 *  - Chỉ ĐẠT vào sổ. Lỗi về không (B2-3). Không gắn tổ (không vào Năng suất tổ).
 */

export type DongLenhSo = {
  id: string
  product_code: string
  qty: number
  /** Công đoạn cụm mặc nhiên đảm nhận; rỗng = dòng không có cụm mặc nhiên. */
  virtual_stages: string[]
  /** id chi tiết bị gộp vào cụm mặc nhiên. */
  absorbed: string[]
  /** id dòng thành phẩm (thật hoặc ảo) + lộ trình của nó; null = dòng chưa có bảng. */
  finish: { id: string; route: string[] } | null
}

export type ThanhPhanSo = {
  id: string
  line_id: string
  kind: 'part' | 'assembly'
  name: string
  cluster: string | null
  total_needed: number
  /** Lộ trình hiệu lực (đã cắt nếu bị gộp vào cụm mặc nhiên). */
  route: string[]
  /** Dòng thành phẩm thật — xử lý qua `DongLenhSo.finish`, bỏ qua ở đây. */
  is_finish: boolean
}

export type DatPhuongAn = {
  product_code: string
  cluster_name: string | null
  stages: string[]
  dat: number
}

export type OSo = { component_id: string; stage: string; qty: number }

const r2 = (n: number) => Math.round(n * 100) / 100

export function datVaoSo(
  plans: DatPhuongAn[],
  lines: DongLenhSo[],
  comps: ThanhPhanSo[],
  defaultName: string,
): OSo[] {
  const out = new Map<string, OSo>()
  const emit = (id: string, stage: string, qty: number) => {
    if (qty <= 0) return
    const k = `${id}|${stage}`
    const cur = out.get(k)
    if (cur) cur.qty = r2(cur.qty + qty)
    else out.set(k, { component_id: id, stage, qty: r2(qty) })
  }
  const trong = (route: string[], R: Set<string>) => route.filter((s) => R.has(s))

  for (const p of plans) {
    if (p.dat <= 0) continue
    const R = new Set(p.stages)
    const ds = lines.filter((l) => l.product_code === p.product_code)
    if (!ds.length) continue
    const compsOf = (l: DongLenhSo) => comps.filter((c) => c.line_id === l.id)
    const cumThat = (l: DongLenhSo) =>
      p.cluster_name == null
        ? null
        : (compsOf(l).find(
            (c) => c.kind === 'assembly' && !c.is_finish && c.name === p.cluster_name,
          ) ??
          compsOf(l).find(
            (c) => c.kind === 'assembly' && !c.is_finish && c.cluster === p.cluster_name,
          ) ??
          null)
    const laMacNhien = (l: DongLenhSo) =>
      p.cluster_name === defaultName && l.virtual_stages.length > 0
    // "Cần" của dòng tính theo đơn vị phương án.
    const can = (l: DongLenhSo) => {
      if (p.cluster_name == null || laMacNhien(l)) return l.qty
      return cumThat(l)?.total_needed ?? 0
    }

    // Rót lần lượt (không chia tỉ lệ đợt).
    let con = p.dat
    const phan = new Map<string, number>()
    const coCan = ds.filter((l) => can(l) > 0)
    coCan.forEach((l, i) => {
      const d = i === coCan.length - 1 ? con : Math.min(con, can(l))
      if (d > 0) phan.set(l.id, d)
      con -= d
    })

    for (const l of coCan) {
      const d = phan.get(l.id) ?? 0
      if (!d) continue
      const lc = compsOf(l)
      const absorbed = new Set(l.absorbed)
      if (p.cluster_name == null) {
        for (const c of lc) {
          if (c.is_finish || l.qty <= 0) continue
          const ti = c.total_needed / l.qty
          for (const s of trong(c.route, R)) emit(c.id, s, d * ti)
          if (absorbed.has(c.id))
            for (const s of trong(l.virtual_stages, R)) emit(c.id, s, d * ti)
        }
        if (l.finish) for (const s of trong(l.finish.route, R)) emit(l.finish.id, s, d)
      } else if (laMacNhien(l)) {
        for (const c of lc) {
          if (!absorbed.has(c.id) || l.qty <= 0) continue
          const ti = c.total_needed / l.qty
          for (const s of trong([...c.route, ...l.virtual_stages], R))
            emit(c.id, s, d * ti)
        }
      } else {
        const cum = cumThat(l)
        if (!cum || cum.total_needed <= 0) continue
        for (const s of trong(cum.route, R)) emit(cum.id, s, d)
        if (cum.cluster)
          for (const c of lc) {
            if (c.kind !== 'part' || c.cluster !== cum.cluster) continue
            const ti = c.total_needed / cum.total_needed
            for (const s of trong(c.route, R)) emit(c.id, s, d * ti)
          }
      }
    }
  }
  return [...out.values()]
}
