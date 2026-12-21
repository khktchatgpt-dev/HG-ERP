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
 *
 * B2 bước 3b — phiếu gia công là PHIẾU CHUYỂN của xưởng (tồn theo phiếu, 10/12/2026):
 *  - Giao từ xưởng = "đã giao" ở công đoạn LIỀN TRƯỚC khoảng, trên ô thành phần đi vào
 *    đầu khoảng (cụm bắt đầu ở hàn thì là chi tiết ở phôi — cùng khoá với phiếu giao tổ).
 *  - Đạt nhận về xưởng = "đã nhận" ở công đoạn LIỀN SAU khoảng (có thể là công đoạn đầu
 *    của dòng gộp nó: cụm, thành phẩm) — công đoạn sau thấy hàng về là khả dụng.
 *  - Ở điểm = hàng đang nằm ở điểm, bày trên ô công đoạn liền trước khoảng.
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
  /** Các công đoạn TRONG khoảng, theo thứ tự danh mục. */
  stages: string[]
  dat: number
}

export type OSo = { component_id: string; stage: string; qty: number }

const r2 = (n: number) => Math.round(n * 100) / 100

type ThanhVien = {
  id: string
  /** Hệ số so với đơn vị phương án (chi tiết / cụm, chi tiết / bộ…). */
  ti: number
  /** Công đoạn của chính ô (chi tiết bị gộp: kèm công đoạn cụm mặc nhiên). */
  own: string[]
  /** `own` + công đoạn đầu của dòng gộp nó — để biết hàng từ khoảng đi tới đâu. */
  ext: string[]
}

/** Rót một số của phương án xuống các dòng cùng mã: lần lượt, không chia tỉ lệ đợt. */
function rot(
  p: Omit<DatPhuongAn, 'dat'>,
  amount: number,
  lines: DongLenhSo[],
  comps: ThanhPhanSo[],
  defaultName: string,
): { d: number; tv: ThanhVien[] }[] {
  if (amount <= 0) return []
  const ds = lines.filter((l) => l.product_code === p.product_code)
  const compsOf = (l: DongLenhSo) => comps.filter((c) => c.line_id === l.id)
  const cumThat = (l: DongLenhSo, ten: string | null) =>
    ten == null
      ? null
      : (compsOf(l).find(
          (c) => c.kind === 'assembly' && !c.is_finish && c.name === ten,
        ) ??
        compsOf(l).find(
          (c) => c.kind === 'assembly' && !c.is_finish && c.cluster === ten,
        ) ??
        null)
  const laMacNhien = (l: DongLenhSo) =>
    p.cluster_name === defaultName && l.virtual_stages.length > 0
  const can = (l: DongLenhSo) => {
    if (p.cluster_name == null || laMacNhien(l)) return l.qty
    return cumThat(l, p.cluster_name)?.total_needed ?? 0
  }

  // Công đoạn đầu của dòng gộp thành phần c (chi tiết → cụm thật; còn lại → thành phẩm).
  const dauGop = (l: DongLenhSo, c: ThanhPhanSo): string[] => {
    if (c.kind === 'part' && c.cluster) {
      const cum = cumThat(l, c.cluster)
      if (cum && cum.id !== c.id) return cum.route.slice(0, 1)
    }
    return l.finish?.route.slice(0, 1) ?? []
  }
  const tvCua = (l: DongLenhSo, c: ThanhPhanSo, ti: number): ThanhVien => {
    const own = l.absorbed.includes(c.id) ? [...c.route, ...l.virtual_stages] : c.route
    return { id: c.id, ti, own, ext: [...own, ...dauGop(l, c)] }
  }

  const out: { d: number; tv: ThanhVien[] }[] = []
  let con = amount
  const coCan = ds.filter((l) => can(l) > 0)
  coCan.forEach((l, i) => {
    const d = i === coCan.length - 1 ? con : Math.min(con, can(l))
    con -= d
    if (d <= 0) return
    const lc = compsOf(l)
    const tv: ThanhVien[] = []
    if (p.cluster_name == null) {
      if (l.qty > 0)
        for (const c of lc) if (!c.is_finish) tv.push(tvCua(l, c, c.total_needed / l.qty))
      if (l.finish)
        tv.push({ id: l.finish.id, ti: 1, own: l.finish.route, ext: l.finish.route })
    } else if (laMacNhien(l)) {
      if (l.qty > 0)
        for (const c of lc)
          if (l.absorbed.includes(c.id)) tv.push(tvCua(l, c, c.total_needed / l.qty))
    } else {
      const cum = cumThat(l, p.cluster_name)
      if (cum && cum.total_needed > 0) {
        tv.push(tvCua(l, cum, 1))
        if (cum.cluster)
          for (const c of lc)
            if (c.kind === 'part' && c.cluster === cum.cluster)
              tv.push(tvCua(l, c, c.total_needed / cum.total_needed))
      }
    }
    out.push({ d, tv })
  })
  return out
}

function gom() {
  const out = new Map<string, OSo>()
  return {
    emit(id: string, stage: string, qty: number) {
      if (qty <= 0) return
      const k = `${id}|${stage}`
      const cur = out.get(k)
      if (cur) cur.qty = r2(cur.qty + qty)
      else out.set(k, { component_id: id, stage, qty: r2(qty) })
    },
    list: () => [...out.values()],
  }
}

export function datVaoSo(
  plans: DatPhuongAn[],
  lines: DongLenhSo[],
  comps: ThanhPhanSo[],
  defaultName: string,
): OSo[] {
  const g = gom()
  for (const p of plans) {
    const R = new Set(p.stages)
    for (const { d, tv } of rot(p, p.dat, lines, comps, defaultName))
      for (const t of tv) for (const s of t.own) if (R.has(s)) g.emit(t.id, s, d * t.ti)
  }
  return g.list()
}

export type PhuongAnXuong = DatPhuongAn & {
  /** Σ giao từ xưởng (phiếu giao) trừ trả nguyên (B3); không gồm hàng chuyển từ điểm khác tới. */
  giao_xuong: number
  /** Σ đạt nhận về xưởng (phiếu nhận; không gồm "làm xong, chuyển tiếp"). */
  ve_xuong: number
  o_diem: number
  /** Ngày → đạt (nhận + chuyển "làm xong") — cho sổ theo ngày. */
  dat_ngay: Record<string, number>
}

export type OSoNgay = OSo & { ngay: string }

export type GiaCongVaoO = {
  /** Đạt vào "đã làm" ở các công đoạn trong khoảng (= datVaoSo). */
  dat: OSo[]
  /** Như `dat`, tách theo ngày phiếu — Σ theo ngày = `dat`. */
  dat_ngay: OSoNgay[]
  /**
   * "Đã giao" thêm: ở công đoạn liền trước khoảng (giao ra điểm) và ở từng công đoạn
   * trong khoảng (đạt đi tiếp) — trừ công đoạn cuối lộ trình.
   */
  ship: OSo[]
  /** "Đã nhận" thêm ở công đoạn liền sau khoảng. */
  recv: OSo[]
  /** Hàng đang ở điểm, bày trên ô công đoạn liền trước khoảng. */
  o_diem: OSo[]
  /** Ngày → phiếu PGC đem đạt về (lối "sửa ở PGC-… ›" của ngăn Sổ công đoạn). */
  phieu_dat_ngay?: Record<string, string[]>
}

export const GC_RONG: GiaCongVaoO = {
  dat: [],
  dat_ngay: [],
  ship: [],
  recv: [],
  o_diem: [],
}

/**
 * Mọi số phiếu gia công của MỘT lệnh quy về ô (thành phần × công đoạn).
 * `catalog` = mã công đoạn theo thứ tự danh mục (để biết trước / sau khoảng).
 */
export function giaCongVaoO(
  plans: PhuongAnXuong[],
  lines: DongLenhSo[],
  comps: ThanhPhanSo[],
  defaultName: string,
  catalog: string[],
): GiaCongVaoO {
  const ord = new Map(catalog.map((c, i) => [c, i]))
  const o = (s: string) => ord.get(s) ?? -1
  const ship = gom()
  const recv = gom()
  const oDiem = gom()
  for (const p of plans) {
    if (!p.stages.length) continue
    const R = new Set(p.stages)
    const from = o(p.stages[0])
    const to = o(p.stages[p.stages.length - 1])
    const truoc = (t: ThanhVien): string | null => {
      const pre = t.own.filter((s) => o(s) < from).at(-1)
      if (!pre) return null
      const ke = t.ext[t.ext.indexOf(pre) + 1]
      return ke && R.has(ke) ? pre : null
    }
    const sau = (t: ThanhVien): string | null => {
      for (let i = 0; i < t.ext.length - 1; i++)
        if (R.has(t.ext[i]) && o(t.ext[i + 1]) > to) return t.ext[i + 1]
      return null
    }
    const day = (
      amount: number,
      chon: (t: ThanhVien) => string | null,
      g: typeof ship,
    ) => {
      for (const { d, tv } of rot(p, amount, lines, comps, defaultName))
        for (const t of tv) {
          const s = chon(t)
          if (s) g.emit(t.id, s, d * t.ti)
        }
    }
    day(p.giao_xuong, truoc, ship)
    // Đạt ở một công đoạn trong khoảng đi tiếp ngay tại điểm (hoặc về xưởng ở công
    // đoạn sau) — tính là đã giao, để tồn ở đó không treo số ảo.
    for (const { d, tv } of rot(p, p.dat, lines, comps, defaultName))
      for (const t of tv)
        t.own.forEach((s) => {
          if (R.has(s) && t.ext[t.ext.indexOf(s) + 1]) ship.emit(t.id, s, d * t.ti)
        })
    day(p.o_diem, truoc, oDiem)
    day(p.ve_xuong, sau, recv)
  }

  // Đạt theo ngày: rót LUỸ KẾ tới từng ngày rồi lấy hiệu — mã nhiều đợt rót đúng thứ tự.
  const ngay = [...new Set(plans.flatMap((p) => Object.keys(p.dat_ngay)))].sort()
  const dat_ngay: OSoNgay[] = []
  let truocDo = new Map<string, number>()
  for (const n of ngay) {
    const luyKe = datVaoSo(
      plans.map((p) => ({
        ...p,
        dat: Object.entries(p.dat_ngay)
          .filter(([k]) => k <= n)
          .reduce((a, [, v]) => a + v, 0),
      })),
      lines,
      comps,
      defaultName,
    )
    const bay = new Map<string, number>()
    for (const x of luyKe) {
      const k = `${x.component_id}|${x.stage}`
      bay.set(k, x.qty)
      const q = r2(x.qty - (truocDo.get(k) ?? 0))
      if (q > 0)
        dat_ngay.push({ component_id: x.component_id, stage: x.stage, ngay: n, qty: q })
    }
    truocDo = bay
  }

  return {
    dat: datVaoSo(plans, lines, comps, defaultName),
    dat_ngay,
    ship: ship.list(),
    recv: recv.list(),
    o_diem: oDiem.list(),
  }
}

type TotalLike = {
  shipped: number
  received: number
  has_inbound: boolean
  delivered: number
  dang_sua: number
}

/**
 * Cộng phiếu gia công vào bảng "đã giao / đã nhận" của phiếu giao tổ (sửa tại chỗ) —
 * mọi màn đọc tồn theo phiếu (Hồ sơ lệnh, Ghi sản lượng, Giao nhận, Báo cáo) gọi hàm này.
 */
export function ghepGiaCongVaoTotals(
  totals: Map<string, TotalLike>,
  gc: Pick<GiaCongVaoO, 'ship' | 'recv'>,
): void {
  const get = (k: string) => {
    let t = totals.get(k)
    if (!t) {
      t = { shipped: 0, received: 0, has_inbound: false, delivered: 0, dang_sua: 0 }
      totals.set(k, t)
    }
    return t
  }
  for (const x of gc.ship) {
    const t = get(`${x.component_id}|${x.stage}`)
    t.shipped = r2(t.shipped + x.qty)
  }
  for (const x of gc.recv) {
    const t = get(`${x.component_id}|${x.stage}`)
    t.received = r2(t.received + x.qty)
    t.has_inbound = true
  }
}
