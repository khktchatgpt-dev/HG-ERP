/**
 * LỘ TRÌNH THEO SẢN PHẨM — lưới mã SP × công đoạn ở `/thongke/lo-trinh` (bản vẽ
 * 21/12/2026 https://claude.ai/artifact/9H2dqyyoyk7jCZF21G48Ut, duyệt Q1–Q9).
 *
 * Chủ dự án 21/12: "chỉ cần hiện các công đoạn, tên SP và mã SP nào có những công
 * đoạn thì đánh dấu có, công đoạn nào không thì đánh dấu không — sao lại có cụm
 * hay chi tiết ở đây". Cụm / chi tiết là việc của CẤU HÌNH công đoạn (bậc đếm), nên
 * màn chỉ hỏi một câu: mã này có đi qua công đoạn này không.
 *
 * Dữ liệu vẫn là bản chụp lộ trình trên từng dòng `production_components` (0288) —
 * file này DỊCH giữa hai cách nhìn, thuần, không chạm DB:
 *   - đọc: một ô (mã × công đoạn) = có / một phần / không, suy từ lộ trình HIỆU LỰC
 *     của các dòng (`componentRoute`, cùng hàm sổ sản lượng dùng);
 *   - ghi: bấm một ô = thêm / bỏ công đoạn trên ĐÚNG các dòng mang bậc đếm của nó
 *     (`dichCua`): công đoạn đếm CỤM vào dòng cụm (BOM phẳng: chi tiết khung rời),
 *     công đoạn đếm CHI TIẾT vào chi tiết thuộc nhóm vật tư "áp cho" (Q4).
 * Chặng thành phẩm (đếm BỘ) mọi mã đều qua — ô khoá (Q3).
 */
import { componentRoute } from './stage-route'
import { countLevelOf, type StageConfig } from './stage-config'

/** Phần một dòng bảng chi tiết mà lưới cần — `Draft` của màn định hình khớp kiểu này. */
export type DongLt = {
  key: string
  id?: string | null
  production_order_line_id: string
  kind: 'part' | 'assembly'
  /** Tên cụm của chi tiết; '' = chi tiết rời. */
  cluster: string
  group_code: string | null
  stages: string[] | null
  first_stage: string | null
  final_stage: string | null
}

/** Ba trường lộ trình của một dòng — thứ bấm ô ghi vào. */
export type LoTrinhDong = Pick<DongLt, 'stages' | 'first_stage' | 'final_stage'>

/**
 * ÁP CHO (Q4): công đoạn đếm chi tiết gắn vào chi tiết thuộc nhóm vật tư nào khi
 * một mã được tick. Bước sau đọc từ Cấu hình công đoạn; công đoạn không có trong
 * bảng thì gắn vào chi tiết đang có công đoạn đếm chi tiết (chi tiết gia công).
 */
export const AP_CHO_MAC_DINH: Readonly<Record<string, readonly string[]>> = {
  phoi: ['FRAME'],
  moc: ['WOOD', 'PANEL', 'POLYWOOD'],
  may: ['CUSHION', 'FABRIC'],
}

const nhom = (r: Pick<DongLt, 'group_code'>) => (r.group_code ?? '').trim().toUpperCase()

/** Lộ trình hiệu lực của một dòng — cùng `componentRoute` sổ sản lượng dùng. */
export function tuyenCua(r: Omit<DongLt, 'key' | 'production_order_line_id'>): string[] {
  return componentRoute(undefined, {
    group_code: r.group_code || null,
    stages: r.stages,
    first_stage: r.first_stage,
    final_stage: r.final_stage,
  })
}

/**
 * Các dòng NHẬN công đoạn `s` khi cả mã được tick.
 *   - đếm bộ: không dòng nào (chặng thành phẩm, mọi mã đều qua);
 *   - đếm cụm: dòng cụm + chi tiết rời đang chạy công đoạn cụm (BOM phẳng: cụm mặc
 *     nhiên lo) — dòng cụm nệm / vải không qua công đoạn cụm nào thì không nhận;
 *     không có ai thì mọi dòng cụm + chi tiết khung rời;
 *   - đếm chi tiết: chi tiết thuộc nhóm "áp cho"; công đoạn chưa khai "áp cho" thì
 *     chi tiết đang có công đoạn đếm chi tiết.
 */
export function dichCua<T extends DongLt>(
  s: StageConfig,
  rows: readonly T[],
  cfg: StageConfig[],
  apCho: Readonly<Record<string, readonly string[]>> = AP_CHO_MAC_DINH,
): T[] {
  const lv = s.meta.count_level
  if (lv === 'unit') return []
  const co = (r: T, muc: 'part' | 'cum') =>
    tuyenCua(r).some((c) =>
      muc === 'part' ? countLevelOf(cfg, c) === 'part' : countLevelOf(cfg, c) !== 'part',
    )
  if (lv === 'part') {
    const nhoms = apCho[s.code]
    if (nhoms && nhoms.length)
      return rows.filter((r) => r.kind === 'part' && nhoms.includes(nhom(r)))
    return rows.filter((r) => r.kind === 'part' && co(r, 'part'))
  }
  const mang = rows.filter(
    (r) => (r.kind === 'assembly' || !r.cluster.trim()) && co(r, 'cum'),
  )
  if (mang.length) return mang
  return rows.filter(
    (r) => r.kind === 'assembly' || (!r.cluster.trim() && nhom(r) === 'FRAME'),
  )
}

/**
 * Trạng thái một ô:
 *   khoa      — chặng thành phẩm, mọi mã qua (Q3);
 *   co        — mọi dòng nhận đều qua;
 *   mot_phan  — có dòng qua nhưng chưa đủ (vd 1/6 cụm dán giấy);
 *   khong     — không dòng nào qua;
 *   khong_ap  — mã không có dòng nào nhận được công đoạn này (chưa có bảng chi tiết,
 *               hoặc vd May cho bàn khung không có nệm).
 */
export type TrangThaiO = 'khoa' | 'co' | 'mot_phan' | 'khong' | 'khong_ap'

export function trangThaiO(
  s: StageConfig,
  rows: readonly DongLt[],
  cfg: StageConfig[],
  apCho?: Readonly<Record<string, readonly string[]>>,
): TrangThaiO {
  if (s.meta.count_level === 'unit') return 'khoa'
  const qua = rows.filter((r) => tuyenCua(r).includes(s.code)).length
  const dich = dichCua(s, rows, cfg, apCho)
  if (dich.length === 0) return qua > 0 ? 'co' : 'khong_ap'
  if (dich.every((r) => tuyenCua(r).includes(s.code))) return 'co'
  return qua > 0 ? 'mot_phan' : 'khong'
}

/** Mã đang "đi qua" công đoạn — đếm ở chân cột (có hoặc một phần). */
export const diQua = (t: TrangThaiO) => t === 'co' || t === 'mot_phan' || t === 'khoa'

export type KetQuaBam = {
  /** key dòng → ba trường lộ trình mới. */
  doi: Map<string, LoTrinhDong>
  /** Dòng KHÔNG bỏ được công đoạn: đã có số ở công đoạn đó, hoặc là công đoạn cuối cùng của chi tiết khung. */
  giu: { key: string; ly_do: 'co_so' | 'cuoi_cung' }[]
}

/**
 * Bấm ô (mã × công đoạn) — Q2: áp cho CẢ mã. Ô đang "có" thì bỏ khỏi mọi dòng đang
 * qua; ô "không" / "một phần" thì thêm vào mọi dòng nhận còn thiếu.
 *
 * Dòng quay về đúng lộ trình lúc mở thì trả lại NGUYÊN ba trường lúc mở (`goc`) —
 * bật rồi tắt không biến dòng "theo nhóm vật tư" thành dòng khai riêng, không để
 * lại mốc cuối thừa.
 */
export function bamO<T extends DongLt>(
  s: StageConfig,
  rows: readonly T[],
  cfg: StageConfig[],
  opts: {
    goc?: (r: T) => LoTrinhDong | undefined
    coSo?: (r: T, stage: string) => boolean
    apCho?: Readonly<Record<string, readonly string[]>>
  } = {},
): KetQuaBam {
  const doi = new Map<string, LoTrinhDong>()
  const giu: KetQuaBam['giu'] = []
  const tt = trangThaiO(s, rows, cfg, opts.apCho)
  if (tt === 'khoa' || tt === 'khong_ap') return { doi, giu }
  const thuTu = new Map(cfg.map((c, i) => [c.code, i]))
  const xep = (xs: string[]) =>
    [...new Set(xs)].sort((a, b) => (thuTu.get(a) ?? 99) - (thuTu.get(b) ?? 99))
  const giong = (a: readonly string[], b: readonly string[]) =>
    a.length === b.length && a.every((x) => b.includes(x))

  const dat = (r: T, moi: string[]) => {
    const g = opts.goc?.(r)
    if (g && giong(moi, tuyenCua({ ...r, ...g }))) {
      doi.set(r.key, { ...g })
      return
    }
    if (moi.length === 0) {
      // `stages` rỗng = theo nhóm vật tư: nhóm có lộ trình (khung) thì không bỏ hết được.
      if (tuyenCua({ ...r, stages: null }).length > 0) {
        giu.push({ key: r.key, ly_do: 'cuoi_cung' })
        return
      }
      doi.set(r.key, { stages: null, first_stage: r.first_stage, final_stage: r.final_stage })
      return
    }
    doi.set(r.key, { stages: moi, first_stage: moi[0], final_stage: moi[moi.length - 1] })
  }

  if (tt === 'co') {
    for (const r of rows) {
      const t = tuyenCua(r)
      if (!t.includes(s.code)) continue
      if (opts.coSo?.(r, s.code)) {
        giu.push({ key: r.key, ly_do: 'co_so' })
        continue
      }
      dat(
        r,
        t.filter((x) => x !== s.code),
      )
    }
    return { doi, giu }
  }
  for (const r of dichCua(s, rows, cfg, opts.apCho)) {
    const t = tuyenCua(r)
    if (t.includes(s.code)) continue
    dat(r, xep([...t, s.code]))
  }
  return { doi, giu }
}

/** Một hàng của lưới = một MÃ SP trên lệnh, gộp mọi đợt giao (Q1). */
export type HangSp = {
  ma: string
  ten: string
  /** Tổng SL mọi đợt của mã. */
  sl: number
  unit: string
  /** id các dòng lệnh (đợt) của mã. */
  lineIds: string[]
  /** Mã chưa có dòng bảng chi tiết nào. */
  chuaBang: boolean
  /** Hồ sơ SP đã có định mức (chưa có bảng là do chưa nạp, không phải chờ Kỹ thuật). */
  coDinhMuc: boolean
}

export function gomTheoMa(
  lines: readonly {
    id: string
    product_code: string
    product_name: string
    qty: number
    unit: string
    has_profile: boolean
  }[],
  rows: readonly Pick<DongLt, 'production_order_line_id'>[],
): HangSp[] {
  const coDong = new Set(rows.map((r) => r.production_order_line_id))
  const out = new Map<string, HangSp>()
  for (const l of lines) {
    const h = out.get(l.product_code) ?? {
      ma: l.product_code,
      ten: l.product_name,
      sl: 0,
      unit: l.unit,
      lineIds: [],
      chuaBang: true,
      coDinhMuc: false,
    }
    h.sl += l.qty
    h.lineIds.push(l.id)
    if (coDong.has(l.id)) h.chuaBang = false
    if (l.has_profile) h.coDinhMuc = true
    out.set(l.product_code, h)
  }
  return [...out.values()]
}

/**
 * Ô đổi so với lúc mở — so TRẠNG THÁI ô (không so từng dòng): bật rồi tắt là không
 * đổi gì. Trả số ô + số mã để thanh trạng thái nói "Đổi n ô ở m mã".
 */
export function oDoi(
  hangs: readonly HangSp[],
  cfg: StageConfig[],
  truoc: readonly DongLt[],
  sau: readonly DongLt[],
  apCho?: Readonly<Record<string, readonly string[]>>,
): { o: Set<string>; ma: number } {
  const theoLine = (xs: readonly DongLt[]) => {
    const m = new Map<string, DongLt[]>()
    for (const r of xs)
      m.set(r.production_order_line_id, [...(m.get(r.production_order_line_id) ?? []), r])
    return m
  }
  const a = theoLine(truoc)
  const b = theoLine(sau)
  const o = new Set<string>()
  const ma = new Set<string>()
  for (const h of hangs) {
    const ra = h.lineIds.flatMap((id) => a.get(id) ?? [])
    const rb = h.lineIds.flatMap((id) => b.get(id) ?? [])
    for (const s of cfg) {
      if (trangThaiO(s, ra, cfg, apCho) !== trangThaiO(s, rb, cfg, apCho)) {
        o.add(`${h.ma}|${s.code}`)
        ma.add(h.ma)
      }
    }
  }
  return { o, ma: ma.size }
}
