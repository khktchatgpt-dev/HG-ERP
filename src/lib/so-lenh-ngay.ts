/**
 * SỔ CÔNG ĐOẠN · TRANG MỘT LỆNH — lưới tháng như tờ Excel (bản vẽ 01/12/2026
 * https://claude.ai/artifact/GDwpPjrfSVPL8xo8UUo93t, artboard B bản 2 — duyệt).
 *
 * Hàng: sản phẩm → cụm → chi tiết (lọc mức Cụm / Chi tiết / Cụm + chi tiết, lọc
 * một sản phẩm); cột: từng ngày trong tháng + Σ tháng; ô = Σ đạt CHÍNH THỨC của
 * dòng ở công đoạn đó trong ngày. Tab một công đoạn hoặc "Tất cả công đoạn" (mỗi
 * dòng một nhóm, mỗi công đoạn một hàng — như chồng các tờ PHÔI / HÀN / NGUỘI / SƠN).
 * Cần · Đã làm lấy nguyên ô Hồ sơ lệnh (lsxDossierService) — một ô một số.
 * Thuần, có test; client dựng lại khi đổi lọc, không tải lại máy chủ.
 */

export type SlnRow = {
  id: string
  /** 'finish' thành phẩm (bộ) · 'cluster' cụm · 'part' chi tiết — như Hồ sơ lệnh. */
  tier: 'finish' | 'cluster' | 'part'
  parent_id: string | null
  name: string
  cluster: string | null
  unit: string | null
  /** Số / 1 SP. */
  qty_per_unit: number
  total_needed: number
  route: string[]
  /** công đoạn → đã làm lũy kế (ô Hồ sơ lệnh). */
  done: Record<string, number>
}

export type SlnLine = {
  id: string
  code: string
  name: string
  /**
   * Nhãn đợt giao của dòng lệnh (null = không ghi). Ở bản gom (`gomTheoMa`): nhãn chung
   * khi mọi dòng gom vào cùng một đợt, khác đợt thì null.
   */
  dot: string | null
  /** Số dòng lệnh (đợt) đã gom vào dòng này — chỉ có ở bản `gomTheoMa`. */
  dots?: number
  qty: number
  unit: string
  rows: SlnRow[]
}

/**
 * MÃ HÀNG và ĐỢT GIAO là HAI ô lọc riêng (09/12/2026, chủ dự án: "không nên gộp phần đợt
 * giao vào, nên tách ra thành một phần riêng vì rất dễ gây rối"). Một mã SP nằm ở NHIỀU
 * dòng của lệnh, mỗi đợt một dòng (02 ROSCO: 6 mã × 6–9 đợt = 48 dòng) — bày 48 dòng thì
 * sáu dòng cùng mã trông y hệt nhau, nối đợt vào tên thì nhãn dài và rối. Nên: ô "Sản phẩm"
 * mỗi mã MỘT dòng, lưới gom các đợt của cùng mã (như Ghi sản lượng `ghi-gom-dot` và phiếu
 * giao tổ — xưởng làm cho cả lệnh, không làm riêng từng đợt), còn đợt là ô lọc thứ hai.
 */
export const KHONG_DOT = 'chưa ghi đợt'
const nhanDotLoc = (l: Pick<SlnLine, 'dot'>) => l.dot ?? KHONG_DOT

/** Mã hàng của lệnh — mỗi mã một dòng, đúng thứ tự soạn lệnh. */
export function dsMaHang(
  lines: readonly Pick<SlnLine, 'code' | 'name'>[],
): { code: string; name: string }[] {
  const out = new Map<string, { code: string; name: string }>()
  for (const l of lines)
    if (!out.has(l.code)) out.set(l.code, { code: l.code, name: l.name })
  return [...out.values()]
}

/** Các đợt giao của lệnh — hoặc của riêng một mã — theo thứ tự soạn lệnh. */
export function dsDot(
  lines: readonly Pick<SlnLine, 'code' | 'dot'>[],
  code: string | null,
): string[] {
  const out = new Set<string>()
  for (const l of lines) if (!code || l.code === code) out.add(nhanDotLoc(l))
  return [...out]
}

const lam2 = (n: number) => Math.round(n * 100) / 100

/**
 * Gom các dòng lệnh CÙNG MÃ thành một dòng (lọc trước theo `dot` nếu có): cụm / chi tiết
 * cùng bậc + cụm + tên cộng Cần, Đã làm, ô ngày; dòng sổ của ô nối lại, mỗi dòng mang nhãn
 * đợt của nó để ngăn sửa nói được số nằm ở đợt nào. Hai dòng TRÙNG TÊN trong cùng một dòng
 * lệnh vẫn là hai dòng (khớp theo thứ tự xuất hiện), không bị nhập làm một.
 * `id` dòng gom là khoá nội dung — ổn định giữa các lần tải.
 */
export function gomTheoMa<D extends object>(
  lines: readonly SlnLine[],
  o: Readonly<Record<string, Readonly<Record<string, number>>>>,
  dong: Readonly<Record<string, readonly D[]>>,
  dot: string | null,
): {
  lines: SlnLine[]
  o: Record<string, Record<string, number>>
  dong: Record<string, (D & { dot: string | null })[]>
} {
  const out: SlnLine[] = []
  const theoMa = new Map<string, SlnLine>()
  const hang = new Map<string, SlnRow>()
  const oG: Record<string, Record<string, number>> = {}
  const dG: Record<string, (D & { dot: string | null })[]> = {}
  for (const l of lines) {
    if (dot != null && nhanDotLoc(l) !== dot) continue
    let g = theoMa.get(l.code)
    if (!g) {
      g = { ...l, id: l.code, dots: 0, qty: 0, rows: [] }
      theoMa.set(l.code, g)
      out.push(g)
    }
    g.dots = (g.dots ?? 0) + 1
    g.qty = lam2(g.qty + l.qty)
    if (g.dot !== l.dot) g.dot = null

    const lan = new Map<string, number>()
    const idGom = new Map<string, string>()
    for (const r of l.rows) {
      const goc = [l.code, r.tier, r.cluster ?? '', r.name].join('~')
      const k = lan.get(goc) ?? 0
      lan.set(goc, k + 1)
      idGom.set(r.id, `${goc}~${k}`)
    }
    for (const r of l.rows) {
      const gid = idGom.get(r.id) as string
      let m = hang.get(gid)
      if (!m) {
        m = {
          ...r,
          id: gid,
          parent_id: r.parent_id ? (idGom.get(r.parent_id) ?? null) : null,
          total_needed: 0,
          route: [],
          done: {},
        }
        hang.set(gid, m)
        g.rows.push(m)
      }
      for (const s of r.route) if (!m.route.includes(s)) m.route.push(s)
      m.total_needed = lam2(m.total_needed + r.total_needed)
      for (const [s, v] of Object.entries(r.done)) m.done[s] = lam2((m.done[s] ?? 0) + v)
      for (const s of r.route) {
        const k = khoaO(r.id, s)
        const src = o[k]
        if (!src) continue
        const kg = khoaO(gid, s)
        const dst = (oG[kg] ??= {})
        for (const [ng, v] of Object.entries(src)) {
          dst[ng] = lam2((dst[ng] ?? 0) + v)
          const ds = dong[`${k}|${ng}`]
          if (ds?.length)
            (dG[`${kg}|${ng}`] ??= []).push(...ds.map((x) => ({ ...x, dot: l.dot })))
        }
      }
    }
  }
  return { lines: out, o: oG, dong: dG }
}

export type SlnMuc = 'cum' | 'ct' | 'ca'

export type SlnHang = {
  key: string
  row_id: string
  stage: string
  ten: string
  /** 'cum' cụm / thành phẩm · 'ct' chi tiết · 'cd' hàng công đoạn (tab Tất cả). */
  cap: 'cum' | 'ct' | 'cd' | 'nhom'
  /** Thụt: 0 đầu dòng, 1 dưới cụm / dưới nhóm. */
  thut: 0 | 1
  can: number
  da: number
  /** Cụm: phôi của chi tiết đủ cho bao nhiêu cụm (null = không suy được). */
  du: number | null
  /** Cụm đã làm nhiều hơn phôi đủ cho / chi tiết là chỗ ít nhất. */
  canh: boolean
  /** Ghi chú chi tiết bày dưới cụm: "phôi · 2/cụm". */
  phu: string | null
  ngay: Record<string, number>
  sum: number
}

export type SlnNhom = {
  line_id: string
  code: string
  name: string
  /** Số đợt đã gom vào nhóm (1 = không gom). */
  dots: number
  qty: number
  unit: string
  hang: SlnHang[]
}

export type SlnOpt = {
  /** Mã công đoạn, hoặc null = Tất cả công đoạn. */
  cd: string | null
  muc: SlnMuc
  /** id dòng lệnh (null = mọi sản phẩm). */
  sp: string | null
  chiCoGhi: boolean
  /** Công đoạn theo thứ tự danh mục. */
  thuTu: readonly string[]
  nhan: (stage: string) => string
}

/** Khoá ô ngày của một dòng ở một công đoạn. */
export const khoaO = (rowId: string, stage: string) => `${rowId}|${stage}`

const tong = (o: Record<string, number> | undefined) =>
  Object.values(o ?? {}).reduce((a, b) => a + b, 0)

/** Công đoạn bậc chi tiết của một chi tiết (thường là Phôi): công đoạn ĐẦU lộ trình. */
const cdChiTiet = (r: SlnRow) => r.route[0] ?? null

/** Mức mặc định theo bậc đếm của công đoạn: phôi (bậc chi tiết) → Chi tiết, còn lại → Cụm. */
export function mucMacDinh(cd: string | null, bacChiTiet: ReadonlySet<string>): SlnMuc {
  return cd && bacChiTiet.has(cd) ? 'ct' : 'cum'
}

/**
 * Phôi đủ cho bao nhiêu cụm = MIN qua chi tiết con ⌊phôi đã làm ÷ chi tiết/cụm⌋.
 * Trả kèm id chi tiết "ít nhất". null khi cụm không có chi tiết con có lộ trình.
 */
export function phoiDuCho(
  cum: SlnRow,
  con: readonly SlnRow[],
): { du: number; itNhat: string } | null {
  let best: { du: number; itNhat: string } | null = null
  for (const p of con) {
    const st = cdChiTiet(p)
    if (!st || !(cum.qty_per_unit > 0) || !(p.qty_per_unit > 0)) continue
    const moiCum = p.qty_per_unit / cum.qty_per_unit
    const du = Math.floor((p.done[st] ?? 0) / moiCum + 1e-9)
    if (!best || du < best.du) best = { du, itNhat: p.id }
  }
  return best
}

export function dungLuoi(
  lines: readonly SlnLine[],
  o: Readonly<Record<string, Record<string, number>>>,
  opt: SlnOpt,
): SlnNhom[] {
  const out: SlnNhom[] = []
  for (const l of lines) {
    if (opt.sp && l.id !== opt.sp) continue
    const conCua = (id: string) => l.rows.filter((r) => r.parent_id === id)
    const hang: SlnHang[] = []
    const mk = (
      r: SlnRow,
      stage: string,
      cap: SlnHang['cap'],
      thut: 0 | 1,
      extra: Partial<SlnHang> = {},
    ): SlnHang => {
      const ngay = o[khoaO(r.id, stage)] ?? {}
      return {
        key: `${r.id}|${stage}|${cap}|${thut}`,
        row_id: r.id,
        stage,
        ten: r.name,
        cap,
        thut,
        can: r.total_needed,
        da: r.done[stage] ?? 0,
        du: null,
        canh: false,
        phu: null,
        ngay,
        sum: tong(ngay),
        ...extra,
      }
    }
    const laCum = (r: SlnRow) => r.tier !== 'part'
    const chon = (r: SlnRow) =>
      opt.muc === 'cum' ? laCum(r) : opt.muc === 'ct' ? !laCum(r) : true

    if (opt.cd) {
      const cd = opt.cd
      for (const r of l.rows) {
        if (!chon(r)) continue
        if (opt.muc === 'ca' && r.tier === 'part' && r.parent_id) continue // bày dưới cụm
        if (!r.route.includes(cd)) continue
        if (laCum(r)) {
          const con = conCua(r.id)
          const pd = r.tier === 'cluster' ? phoiDuCho(r, con) : null
          const da = r.done[cd] ?? 0
          hang.push(mk(r, cd, 'cum', 0, pd ? { du: pd.du, canh: da > pd.du } : {}))
          if (opt.muc === 'ca')
            for (const p of con) {
              const st = cdChiTiet(p)
              if (!st) continue
              const moiCum = r.qty_per_unit > 0 ? p.qty_per_unit / r.qty_per_unit : null
              hang.push(
                mk(p, st, 'ct', 1, {
                  phu: `${opt.nhan(st).toLowerCase()}${moiCum ? ` · ${fmtSo(moiCum)}/cụm` : ''}`,
                  du:
                    moiCum && moiCum > 0
                      ? Math.floor((p.done[st] ?? 0) / moiCum + 1e-9)
                      : null,
                  canh: pd?.itNhat === p.id && da > pd.du,
                }),
              )
            }
        } else hang.push(mk(r, cd, 'ct', 0))
      }
    } else {
      // Tất cả công đoạn: mỗi dòng một nhóm, mỗi công đoạn lộ trình một hàng.
      for (const r of l.rows) {
        if (!chon(r)) continue
        const cds = opt.thuTu.filter((s) => r.route.includes(s))
        if (!cds.length) continue
        const nhom: SlnHang = {
          ...mk(r, cds[0], 'nhom', 0),
          key: `${r.id}|nhom`,
          ngay: {},
          sum: 0,
          da: 0,
          phu:
            r.tier === 'part'
              ? r.cluster
                ? `chi tiết · ${r.cluster}`
                : 'chi tiết'
              : null,
        }
        const con = cds.map((s) => ({ ...mk(r, s, 'cd', 1), ten: opt.nhan(s) }))
        hang.push(nhom, ...con)
      }
    }

    const loc = opt.chiCoGhi ? locCoGhi(hang) : hang
    if (loc.length)
      out.push({
        line_id: l.id,
        code: l.code,
        name: l.name,
        dots: l.dots ?? 1,
        qty: l.qty,
        unit: l.unit,
        hang: loc,
      })
  }
  return out
}

/** "Chỉ dòng có ghi trong tháng": giữ hàng có số; cụm / nhóm giữ khi chính nó hoặc hàng con có số. */
function locCoGhi(hang: SlnHang[]): SlnHang[] {
  const out: SlnHang[] = []
  for (let i = 0; i < hang.length; i++) {
    const h = hang[i]
    if (h.thut === 1) continue
    const con: SlnHang[] = []
    for (let j = i + 1; j < hang.length && hang[j].thut === 1; j++) con.push(hang[j])
    const conCo = con.filter((c) => c.sum > 0)
    if (h.sum > 0 || conCo.length) out.push(h, ...(h.cap === 'nhom' ? conCo : con))
  }
  return out
}

/** Số hàng có ghi mỗi ngày — chân tờ (không cộng dọc: dòng khác nhau, đơn vị khác nhau). */
export function demNgay(
  nhom: readonly SlnNhom[],
  ngay: readonly string[],
): Record<string, number> {
  const out: Record<string, number> = {}
  for (const d of ngay)
    out[d] = nhom.reduce(
      (a, n) => a + n.hang.filter((h) => h.cap !== 'nhom' && (h.ngay[d] ?? 0) > 0).length,
      0,
    )
  return out
}

const fmtSo = (n: number) =>
  Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100).replace('.', ',')
