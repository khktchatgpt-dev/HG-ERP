import { dungCay } from '@/lib/cay-cum'
import { docSo, hienSo, laSoSai } from '@/lib/so-o-luoi'
import type { StageConfig } from '@/lib/stage-config'

/**
 * Kiểu + hằng + helper dùng chung của màn Định hình (bản vẽ duyệt 03/11/2026,
 * https://claude.ai/artifact/DUtMtTWekhhBUUzh54XM9L). Không JSX, không state.
 */

export type InitialRow = {
  /** id dòng đang có trên lệnh — Lưu cập nhật tại chỗ, sổ gắn vào dòng không mất (30/11/2026). */
  id?: string | null
  production_order_line_id: string
  kind: 'part' | 'assembly'
  cluster: string | null
  name: string
  group_code: string | null
  material_id: string | null
  material_type: string | null
  spec_thickness_mm: number | null
  spec_width_mm: number | null
  spec_length_mm: number | null
  wall_thickness_mm: number | null
  unit: string | null
  qty_per_unit: number
  dm_kg: number | null
  pcs_per_bar: number | null
  qty_per_assembly: number | null
  first_stage: string | null
  final_stage: string | null
  stages?: string[] | null
  note: string | null
  /** Dòng CỤM mà hồ sơ SP chưa khai SL cụm / SP — ô CT/SP để trống, ghi "chưa có". */
  cum_chua_khai?: boolean
  /** Khoá lớp khi gom theo mã (lib/gom-dot-ma) — dòng tương ứng ở các đợt của mã. */
  lop?: string | null
}

/** Một dòng đang gõ. Ô số giữ CHUỖI để gõ "0,53" không bị nhảy. */
export type Draft = {
  key: string
  /** Xem `InitialRow.id`; dòng thêm mới / nạp gợi ý = trống. */
  id?: string | null
  production_order_line_id: string
  kind: 'part' | 'assembly'
  cluster: string
  name: string
  group_code: string
  material_id: string | null
  material_type: string | null
  spec_thickness_mm: string
  spec_width_mm: string
  spec_length_mm: string
  wall_thickness_mm: string
  unit: string
  qty_per_unit: string
  dm_kg: string
  pcs_per_bar: number | null
  qty_per_assembly: number | null
  first_stage: string | null
  final_stage: string | null
  stages: string[] | null
  note: string
  /** Xem `InitialRow.cum_chua_khai`. Gõ số vào thì lưu kèm ghi ngược hồ sơ SP. */
  cum_chua_khai: boolean
  /** Xem `InitialRow.lop`; dòng thêm mới = trống. */
  lop: string | null
}

export type OrderLine = {
  id: string
  /** Hồ sơ SP của dòng lệnh — lối "Cập nhật khung vào hồ sơ SP" cần (24/12/2026). */
  product_id?: string | null
  product_code: string
  product_name: string
  qty: number
  unit: string
  group_title: string
  /** SP đã có định mức ở hồ sơ chưa — quyết định ô "Khởi tạo hồ sơ SP". */
  has_profile: boolean
}

export type DinhHinhProps = {
  lsx: { id: string; code: string; customer_name: string; status: string }
  orderLines: OrderLine[]
  initialRows: InitialRow[]
  groups: { code: string; label: string }[]
  stageCfg: StageConfig[]
  /** Lệnh đã có số (sổ / phiếu giao) — chỉ để BÁO; từ 30/11/2026 bảng vẫn sửa được. */
  lockedByEntries: boolean
  /** id dòng đã có số — bỏ dòng đó = xoá kèm số, phải xác nhận (03/12/2026, lib/ghep-bang-chi-tiet). */
  usedIds: string[]
  /** id dòng → công đoạn đã có số — màn Lộ trình khoá ô ✓ đó (01/12/2026). */
  usedStages: Record<string, string[]>
  /** id dòng → số dòng sổ / gia công / giao nhận gắn vào nó — câu "Xoá + số" nói mất bao nhiêu. */
  usedCounts?: Record<string, number>
  /** Số phiếu PBS đang khoá bảng — để câu chặn nói đúng số. */
  pbsCount: number
  /** Mã các phiếu đó — câu chặn bày link tới từng phiếu ở Sổ theo ngày (15/11/2026). */
  pbsNos?: string[]
  /** Mã phiếu giao nhận còn hiệu lực đang khoá bảng (dòng giao cascade theo chi tiết). */
  pgtNos?: string[]
  lsxClosed: boolean
  canEdit: boolean
  /** SP mở sẵn — id dòng lệnh (Lộ trình công đoạn) hoặc MÃ HÀNG (`?sp=` từ Ghi sản lượng). */
  initialSp?: string
  /**
   * Mỗi mã hàng MỘT bảng: các đợt cùng mã bày một nhóm (hợp các dòng theo tên), lưu
   * áp cho mọi đợt (bản vẽ 15/11 SNZSog1E… Q2; từ 10/12/2026 gom cả khi các đợt đang
   * lệch — lib/gom-dot-ma). Chỉ màn Bảng chi tiết bật.
   */
  gomTheoMa?: boolean
  /**
   * Được bày ô "Khởi tạo hồ sơ SP" (ghi ngược định mức Kỹ thuật) — Kỹ thuật / Kế
   * hoạch / GĐ; thống kê KHÔNG (Q5): bảng thống kê khai chỉ thuộc lệnh.
   */
  canSeedProfile?: boolean
}

/** Chữ ký nội dung một dòng đang gõ (bỏ khoá React) — so bảng đang bày với lúc mở màn. */
export const chuKyNhap = (d: Draft): string => JSON.stringify({ ...d, key: '' })

/** Cột GÕ ĐƯỢC theo thứ tự trên lưới — trục ngang của bàn phím và vùng dán. */
export type EditCol = {
  key: keyof Draft & string
  label: string
  kind: 'text' | 'num' | 'select'
  width: number
  /** Chỉ hiện khi bật "Cột quy cách". */
  spec?: boolean
  required?: boolean
}
// Bản vẽ 15/12/2026 (WScZrpDSyD99QucxpyXKWb, Q2–Q3): Tên đứng đầu, Cụm là ô CHỌN ở
// cuối (vẫn nhận dán tên cụm); "CT/SP" hai nghĩa đổi thành "SL / SP" — cột SL / cụm
// suy ra (chỉ đọc) không nằm trong danh sách này vì không gõ được.
export const EDIT_COLS: EditCol[] = [
  { key: 'name', label: 'Tên chi tiết', kind: 'text', width: 210, required: true },
  { key: 'group_code', label: 'Nhóm vật tư', kind: 'select', width: 110 },
  { key: 'unit', label: 'ĐVT', kind: 'text', width: 52 },
  { key: 'qty_per_unit', label: 'SL / SP', kind: 'num', width: 70, required: true },
  { key: 'dm_kg', label: 'ĐM kg', kind: 'num', width: 84 },
  { key: 'spec_thickness_mm', label: 'Dày', kind: 'num', width: 56, spec: true },
  { key: 'spec_width_mm', label: 'Rộng', kind: 'num', width: 56, spec: true },
  { key: 'spec_length_mm', label: 'Dài cắt', kind: 'num', width: 70, spec: true },
  { key: 'wall_thickness_mm', label: 'δ', kind: 'num', width: 48, spec: true },
  { key: 'note', label: 'Ghi chú', kind: 'text', width: 0 },
  { key: 'cluster', label: 'Cụm', kind: 'text', width: 130 },
]

/** Cột SL / cụm (chỉ đọc) đứng ngay sau cột này. */
export const SL_CUM_SAU: EditCol['key'] = 'qty_per_unit'
export const SL_CUM_W = 76

/** Cây của một mã trên lưới: cụm → chi tiết, rồi rời, thành phẩm, ngoài khung. */
export type CayDong = {
  cum: { asm: Draft; con: { dr: Draft; slCum: number | null }[] }[]
  /** Khung rời + chi tiết gõ tên cụm chưa có dòng CỤM (`moCoi`). */
  roi: Draft[]
  moCoi: ReadonlySet<string>
  /** Dòng thành phẩm + dòng CỤM trùng tên — bày phẳng sau khung rời. */
  khac: Draft[]
  ngoai: Draft[]
}

/** Xếp các dòng của MỘT mã thành cây (lib/cay-cum.dungCay), giữ thứ tự gốc trong nhóm. */
export function cayDong(rs: readonly Draft[]): CayDong {
  const c = dungCay(
    rs.map((dr) => ({
      key: dr.key,
      kind: dr.kind,
      cluster: dr.cluster.trim() || null,
      name: dr.name,
      group_code: dr.group_code || null,
      qty_per_unit: num(dr.qty_per_unit),
      first_stage: dr.first_stage,
      final_stage: dr.final_stage,
      stages: dr.stages,
      dr,
    })),
  )
  const moCoi = new Set(c.moCoi.map((x) => x.key))
  const roi = new Set([...c.roi, ...c.moCoi].map((x) => x.key))
  const khac = new Set([...c.thanhPham, ...c.cumTrung].map((x) => x.key))
  return {
    cum: c.cum.map((n) => ({
      asm: n.cum.dr,
      con: n.chiTiet.map((x) => ({ dr: x.dong.dr, slCum: x.slCum })),
    })),
    roi: rs.filter((r) => roi.has(r.key)),
    moCoi,
    khac: rs.filter((r) => khac.has(r.key)),
    ngoai: c.ngoai.map((x) => x.dr),
  }
}

/** Thứ tự dòng đúng như lưới bày — trục dọc của bàn phím và vùng dán. */
export const thuTuCay = (c: CayDong): Draft[] => [
  ...c.cum.flatMap((n) => [n.asm, ...n.con.map((x) => x.dr)]),
  ...c.roi,
  ...c.khac,
  ...c.ngoai,
]
export const visibleCols = (more: boolean) => EDIT_COLS.filter((c) => more || !c.spec)

let seq = 0
export const newKey = () => `r${++seq}`
// Số trong ô: MỘT luật cho gõ tay, dán và số đã lưu (lib/so-o-luoi, 15/11/2026) —
// trước đó gõ "1.390" ra 1,39 còn dán ra 1390. Bày phẩy thập phân ("1,125").
const s = hienSo
export const num = (v: string): number | null => docSo(v)
export const fmt = (n: number) => n.toLocaleString('vi-VN')
export const cx = (...xs: (string | false | null | undefined | 0)[]) =>
  xs.filter(Boolean).join(' ')

export function toDraft(r: InitialRow): Draft {
  return {
    key: newKey(),
    id: r.id ?? null,
    production_order_line_id: r.production_order_line_id,
    kind: r.kind ?? 'part',
    cluster: r.cluster ?? '',
    name: r.name,
    group_code: r.group_code ?? '',
    material_id: r.material_id ?? null,
    material_type: r.material_type ?? null,
    spec_thickness_mm: s(r.spec_thickness_mm),
    spec_width_mm: s(r.spec_width_mm),
    spec_length_mm: s(r.spec_length_mm),
    wall_thickness_mm: s(r.wall_thickness_mm),
    unit: r.unit ?? '',
    // Cụm chưa khai: ô TRỐNG (không bày số 1 máy tạm tính) — 13/11/2026.
    qty_per_unit: r.cum_chua_khai ? '' : s(r.qty_per_unit),
    dm_kg: s(r.dm_kg),
    pcs_per_bar: r.pcs_per_bar ?? null,
    qty_per_assembly: r.qty_per_assembly ?? null,
    first_stage: r.first_stage ?? null,
    final_stage: r.final_stage ?? null,
    stages: r.stages ?? null,
    note: r.note ?? '',
    cum_chua_khai: !!r.cum_chua_khai,
    lop: r.lop ?? null,
  }
}

export function emptyDraft(lineId: string): Draft {
  return toDraft({
    production_order_line_id: lineId,
    kind: 'part',
    cluster: null,
    name: '',
    // Khung mặc định (bản vẽ 15/11 SNZSog1E… Q4): chi tiết KHÔNG có nhóm vật tư thì
    // không có công đoạn nào để ghi sổ (resolveComponentRoute trả []). Đổi được.
    group_code: 'FRAME',
    material_id: null,
    material_type: null,
    spec_thickness_mm: null,
    spec_width_mm: null,
    spec_length_mm: null,
    wall_thickness_mm: null,
    unit: 'cái',
    qty_per_unit: 1,
    dm_kg: null,
    pcs_per_bar: null,
    qty_per_assembly: null,
    first_stage: null,
    final_stage: null,
    stages: null,
    note: null,
  })
}

/** Ô bắt buộc còn trống / sai trên một dòng — mỗi phần tử trỏ đúng cột. */
export function rowProblems(d: Draft): { key: EditCol['key']; msg: string }[] {
  const out: { key: EditCol['key']; msg: string }[] = []
  if (!d.name.trim()) out.push({ key: 'name', msg: 'chưa có tên' })
  // Ô số gõ chữ / số âm: tô đỏ + chặn Lưu TẠI CHỖ (15/11/2026). Trước đó "abc" ở
  // ĐM kg lưu thành trống không một lời báo, số âm thì máy chủ từ chối SAU khi bấm.
  for (const c of EDIT_COLS) {
    if (c.kind !== 'num' || c.key === 'qty_per_unit') continue
    const raw = String(d[c.key] ?? '')
    if (laSoSai(raw))
      out.push({ key: c.key, msg: `${c.label} "${raw.trim()}" không phải số` })
    else if ((docSo(raw) ?? 0) < 0)
      out.push({ key: c.key, msg: `${c.label} không được âm` })
  }
  // Cụm chưa khai được để trống ("chưa có" — máy tạm tính 1 trên lệnh, không ghi
  // ngược hồ sơ); đã gõ thì phải > 0 như mọi dòng.
  const choTrong = d.kind === 'assembly' && d.cum_chua_khai && !d.qty_per_unit.trim()
  if (!choTrong && !((num(d.qty_per_unit) ?? 0) > 0))
    out.push({
      key: 'qty_per_unit',
      msg: laSoSai(d.qty_per_unit)
        ? `SL / SP "${d.qty_per_unit.trim()}" không phải số`
        : 'SL / SP phải > 0',
    })
  return out
}

export const cellId = (key: string, col: string) => `dh-${key}-${col}`

// ── Cột quy cách — nhớ theo máy (localStorage), đọc qua useSyncExternalStore ──
const MORE_KEY = 'hg:dinh-hinh-cot-quy-cach'
const moreListeners = new Set<() => void>()
export function subscribeMore(cb: () => void) {
  moreListeners.add(cb)
  return () => {
    moreListeners.delete(cb)
  }
}
export function readMore() {
  try {
    return localStorage.getItem(MORE_KEY) === '1'
  } catch {
    return false
  }
}
export function writeMore(v: boolean) {
  try {
    localStorage.setItem(MORE_KEY, v ? '1' : '0')
  } catch {
    /* riêng tư chặn storage — phiên này vẫn đổi */
  }
  for (const cb of moreListeners) cb()
}

/**
 * Xếp dòng theo CỤM để đọc được (12/12/2026, chủ dự án: "trong bảng chi tiết có cụm hiện
 * nút cụm, có cụm không"): DB giữ thứ tự nạp nên dòng CỤM nằm lẫn giữa chi tiết — đo
 * 02 ROSCO, mã 2722875 có hai dòng CỤM nằm sau 8 chi tiết; không lệnh nào THIẾU dòng cụm.
 * Trong mỗi dòng lệnh: cụm theo thứ tự xuất hiện đầu tiên, dòng CỤM đứng đầu khối rồi tới
 * chi tiết của nó (giữ thứ tự cũ); dòng không cụm xuống cuối. Chỉ gọi lúc NẠP (mở trang,
 * tải lại, Nạp từ BOM) — gọi khi đang gõ thì sửa ô Cụm là dòng nhảy chỗ.
 */
export function xepTheoCum<
  T extends Pick<Draft, 'production_order_line_id' | 'kind' | 'cluster'>,
>(rows: T[]): T[] {
  const kc = (r: T) => r.cluster.trim().toLowerCase()
  const thuLine = new Map<string, number>()
  const thuCum = new Map<string, number>()
  rows.forEach((r) => {
    if (!thuLine.has(r.production_order_line_id))
      thuLine.set(r.production_order_line_id, thuLine.size)
    const k = r.production_order_line_id + '|' + kc(r)
    if (kc(r) && !thuCum.has(k)) thuCum.set(k, thuCum.size)
  })
  return rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => {
      const la = thuLine.get(a.r.production_order_line_id)!
      const lb = thuLine.get(b.r.production_order_line_id)!
      if (la !== lb) return la - lb
      const ca = kc(a.r)
        ? thuCum.get(a.r.production_order_line_id + '|' + kc(a.r))!
        : Infinity
      const cb = kc(b.r)
        ? thuCum.get(b.r.production_order_line_id + '|' + kc(b.r))!
        : Infinity
      if (ca !== cb) return ca - cb
      const ka = a.r.kind === 'assembly' ? 0 : 1
      const kb = b.r.kind === 'assembly' ? 0 : 1
      return ka - kb || a.i - b.i
    })
    .map((x) => x.r)
}
