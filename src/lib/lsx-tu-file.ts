/**
 * TẠO LỆNH TỪ FILE EXCEL (B1, 15/12/2026 — bản vẽ JB3XxQpmdvofkGMSoeGMmq, duyệt Q1–Q6;
 * B3 16/12/2026 — chi tiết của bộ / hàng bù, cùng bản vẽ, duyệt Q1–Q6).
 *
 * Logic THUẦN: lưới ô của tờ LSX → nhóm (PO) + dòng; khớp dòng với hồ sơ SP. Máy chủ
 * dùng để soát và để tạo (đọc lại file lúc bấm Tạo — hai nhịp cùng một hàm), màn
 * client dùng kiểu + `matchLines` để bày lại khi Sale chọn hồ sơ tay.
 *
 * Đo 15/12: 18/24 lệnh đang có nạp bằng script từ chính file Excel của Sale, và mỗi
 * khách một mẫu tờ — mẫu chuẩn 16 cột (LAURA), mẫu Bunnings (không cột mã, thêm Kích
 * thước / polywood / Sắt / Textilen / Fabric), mẫu ROSCO (PO + khách mua trên từng
 * dòng, hàng "Total Cube"). Vì thế đọc CỘT THEO TIÊU ĐỀ, không theo vị trí; cột không
 * nhận ra thì báo, không đoán.
 */

/** Ô lưới: chuỗi đã rút từ Excel (ngày → `YYYY-MM-DD`, giữ xuống dòng). */
export type Grid = string[][]

export type LsxField =
  | 'stt'
  | 'image'
  | 'code'
  | 'name_vi'
  | 'name_foreign'
  | 'name_customs'
  | 'unit'
  | 'qty'
  | 'dims'
  | 'may'
  | 'nem'
  | 'son'
  | 'kinh'
  | 'go'
  | 'packing'
  | 'cbm'
  | 'ship'
  | 'note'
  | 'po'
  | 'buyer'
  /** Quy cách không có ô riêng trên lệnh → ghi vào Note ("Sắt: …"). */
  | 'other'
  /** Cố ý không đọc (BOM là việc Kỹ thuật; tổng tính lại được). */
  | 'skip'

/** Khoá jsonb `specs` của dòng lệnh (lsx-template). */
export const SPEC_KEYS = ['may', 'nem', 'son', 'kinh', 'go'] as const
export type SpecKey = (typeof SPEC_KEYS)[number]

export const FIELD_LABEL: Record<LsxField, string> = {
  stt: 'STT',
  image: 'Ảnh (lấy ảnh nhúng)',
  code: 'Mã SP · dùng để khớp hồ sơ',
  name_vi: 'Tên tiếng Việt',
  name_foreign: 'Tên tiếng Anh',
  name_customs: 'Tên khai hải quan',
  unit: 'ĐVT',
  qty: 'Số lượng',
  dims: 'Đầu ô Note: "Kích thước: …"',
  may: 'Quy cách Mây',
  nem: 'Quy cách Nệm',
  son: 'Quy cách Sơn',
  kinh: 'Quy cách Kính',
  go: 'Quy cách Gỗ',
  packing: 'Đóng gói',
  cbm: 'CBM',
  ship: 'Ngày xuất',
  note: 'Note',
  po: 'Số PO → mỗi PO một đơn bán',
  buyer: 'Khách mua của nhóm',
  other: 'Note: "<tên cột>: …"',
  skip: 'Không đọc',
}

/** Bỏ dấu, hạ chữ, gọn khoảng trắng — để so tiêu đề / tên. */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Khoá so tên: bỏ dấu, chỉ giữ chữ + số. */
export function nameKey(s: string): string {
  return fold(s).replace(/[^a-z0-9]/g, '')
}

/** Một dòng chữ: gộp xuống dòng + khoảng trắng. */
const one = (s: string) => s.replace(/\s+/g, ' ').trim()
/** Nhiều dòng: gọn từng dòng, bỏ dòng trống. */
const multi = (s: string) =>
  s
    .split(/\r?\n/)
    .map((x) => x.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')

/**
 * Tiêu đề cột → trường. Thứ tự quan trọng: luật cụ thể đứng trước ("total cbm"
 * trước "cbm", "ten khai hai quan" trước "ten").
 */
const RULES: [RegExp, LsxField][] = [
  [/^stt$|^so tt$/, 'stt'],
  [/hinh anh|^anh$|^image|picture/, 'image'],
  [
    /^bom$|carton size|total cbm|total cube|thanh tien|don gia|^gia$|^price|amount/,
    'skip',
  ],
  [/khai hai quan/, 'name_customs'],
  [/ten tieng anh|ten tieng nuoc ngoai|english|^description$|^mo ta$/, 'name_foreign'],
  [/ten tieng viet|ten sp|ten san pham|dien giai/, 'name_vi'],
  [/^ma sp|^ma hang|^ma khach|sku|item no|^art|^code$|^ma$/, 'code'],
  [/^dvt$|^don vi|^unit$/, 'unit'],
  [/^so luong|^sl$|^qty|quantity/, 'qty'],
  [/kich thuoc|dimension|^size$/, 'dims'],
  [/^may|rattan|wicker/, 'may'],
  [/^nem|fabric|textilen|cushion|^vai$/, 'nem'],
  [/^son$|^mau son|paint|^mau$/, 'son'],
  [/^kinh$|glass/, 'kinh'],
  [/^go$|^loai go|^wood|timber/, 'go'],
  [/dong goi|packing/, 'packing'],
  [/^cbm$/, 'cbm'],
  [
    /thoi gian xuat|thoi gian giao|ngay xuat|ngay giao|ngay yeu cau|giao hang|ship|etd/,
    'ship',
  ],
  [/^note$|ghi chu|^notes$|remark/, 'note'],
  [/^so po$|^po$|^po no|^po#|purchase order/, 'po'],
  [/^khach hang$|^buyer$|^customer$/, 'buyer'],
  [/polywood|^sat$|^inox$|^nhom$|^finish$|^vat lieu|^khung$/, 'other'],
]

export function fieldOfHeader(header: string): LsxField | null {
  const h = fold(header).replace(/[:.]$/, '').trim()
  if (!h) return null
  for (const [re, f] of RULES) if (re.test(h)) return f
  return null
}

export type ColumnRead = {
  /** Cột 0-based. */
  col: number
  header: string
  field: LsxField | null
}

export type SheetLine = {
  /** Hàng Excel (1-based) — để chỉ cho Sale và để ghép ảnh nhúng. */
  row: number
  group: number
  stt: string
  code: string
  name_vi: string
  name_foreign: string
  name_customs: string
  unit: string
  qty: number
  dims: string
  specs: Partial<Record<SpecKey, string>>
  packing: string
  cbm: number | null
  /** Ngày xuất đọc được; ô ghi chữ ("xác nhận sau") → null + `ship_text`. */
  ship_date: string | null
  ship_text: string
  note: string
  /** "Tên cột: giá trị" của cột `other`. */
  others: string[]
}

export type SheetGroup = {
  title: string
  po: string
  buyer: string
}

export type SheetHead = {
  customer_text: string
  lsx_text: string
  received_date: string | null
}

export type ParsedSheet = {
  head: SheetHead
  /** Hàng tiêu đề cột (1-based); 0 = không tìm thấy. */
  header_row: number
  columns: ColumnRead[]
  groups: SheetGroup[]
  lines: SheetLine[]
  /** Lỗi chặn đọc cả tờ (sai mẫu). */
  fatal: string | null
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/

/** "2027-01-05" | "05/01/2027" | "05.01.27" | " 11/01/27" → ISO; khác → null. */
export function parseDateVn(raw: string): string | null {
  const s = one(raw)
  if (ISO.test(s)) return s
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s)
  if (!m) return null
  const d = Number(m[1])
  const mo = Number(m[2])
  const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null
  const dt = new Date(Date.UTC(y, mo - 1, d))
  if (dt.getUTCMonth() !== mo - 1) return null
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** Số theo kiểu VN hoặc Excel: "1.390" = 1390, "0,335" = 0.335, "42" = 42. */
export function parseNum(raw: string): number | null {
  const s = one(raw).replace(/\s/g, '')
  if (!s) return null
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    // "1.390" (một dấu chấm, đúng 3 chữ số sau) là nghìn kiểu VN.
    if (/^\d{1,3}\.\d{3}$/.test(s) && !/^0\./.test(s)) return Number(s.replace('.', ''))
    return Number(s)
  }
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s))
    return Number(s.replace(/\./g, '').replace(',', '.'))
  if (/^-?\d+,\d+$/.test(s)) return Number(s.replace(',', '.'))
  return null
}

/** "SỐ: 05/26 - BUNNINGS" → "05/26 - BUNNINGS". */
export function lsxCodeFrom(text: string): string {
  return one(text)
    .replace(/^s[oố]\s*[:.]?\s*/i, '')
    .slice(0, 50)
}

/** "PO#3103…", "PO: 12", "P.O. No 7", "PO 3103…" → số PO; "Polywood…" → null. */
export function poOf(text: string): string | null {
  const t = one(text)
  const m =
    /^p\.?\s?o\.?\s*(?:#|no\.?(?=\s|:|#|\d)|number\b|s[ốo]\b|:)\s*[:.#]?\s*(\S.*)$/i.exec(
      t,
    ) ?? /^p\.?\s?o\.?\s+(\d.*)$/i.exec(t)
  return m ? one(m[1]).replace(/^#/, '') : null
}
const END_RE = /^(ghi chu|noi nhan|giam doc|nguoi lap|phu cat|tong|total)/

/** Ô đứng sau nhãn "Khách hàng:" — cùng ô sau dấu ":" hoặc ô có chữ kế bên phải. */
function labelValue(grid: Grid, re: RegExp, maxRow: number): string {
  for (let r = 0; r < Math.min(maxRow, grid.length); r++) {
    const row = grid[r] ?? []
    for (let c = 0; c < row.length; c++) {
      const t = one(row[c] ?? '')
      if (!t || !re.test(fold(t))) continue
      const after = t.split(':').slice(1).join(':').trim()
      if (after) return after
      for (let k = c + 1; k < row.length; k++) {
        const v = one(row[k] ?? '')
        if (v && v !== t) return v
      }
    }
  }
  return ''
}

function readHead(grid: Grid, headerRow: number): SheetHead {
  const lim = headerRow > 0 ? headerRow - 1 : 15
  let lsx = ''
  for (let r = 0; r < Math.min(lim, grid.length) && !lsx; r++)
    for (const c of grid[r] ?? []) {
      const t = one(c ?? '')
      if (/^s[oố]\s*[:.]?\s*\d/i.test(t)) {
        lsx = t
        break
      }
    }
  const received =
    labelValue(grid, /^ngay nhan/, lim) || labelValue(grid, /^ngay phat hanh/, lim)
  return {
    customer_text: labelValue(grid, /^(ten )?(ten )?khach hang/, lim),
    lsx_text: lsx,
    received_date: received ? parseDateVn(received) : null,
  }
}

/**
 * Tìm hàng tiêu đề: hàng CUỐI trong 30 hàng đầu có cả cột Số lượng lẫn một cột
 * tên/mã. Tiêu đề hai tầng (Bunnings: "Chi tiết mẫu" gộp trên "Gỗ | Sơn | …") → ô
 * trống ở hàng dưới lấy chữ hàng trên.
 */
function findHeader(grid: Grid): { row: number; columns: ColumnRead[] } {
  let found = -1
  for (let r = 0; r < Math.min(30, grid.length); r++) {
    const fields = (grid[r] ?? []).map((c) => fieldOfHeader(c ?? ''))
    const hasQty = fields.includes('qty')
    const hasName =
      fields.includes('name_vi') ||
      fields.includes('name_foreign') ||
      fields.includes('code')
    if (hasQty && hasName) found = r
    else if (found >= 0) break
  }
  if (found < 0) return { row: 0, columns: [] }
  const width = Math.max(grid[found]?.length ?? 0, grid[found - 1]?.length ?? 0)
  const columns: ColumnRead[] = []
  const seen = new Set<LsxField>()
  for (let c = 0; c < width; c++) {
    const own = one(grid[found]?.[c] ?? '')
    const up = found > 0 ? one(grid[found - 1]?.[c] ?? '') : ''
    const header = own || up
    if (!header) continue
    let field = fieldOfHeader(header)
    // Hai cột cùng nhận một trường: quy cách (Textilen + Fabric → Nệm) thì GHÉP, còn
    // lại (ô gộp lặp chữ) chỉ cột đầu được đọc.
    const many =
      field === 'other' || field === 'skip' || SPEC_KEYS.includes(field as SpecKey)
    if (field && !many && seen.has(field)) field = 'skip'
    if (field) seen.add(field)
    columns.push({ col: c, header, field })
  }
  return { row: found + 1, columns }
}

/** Đọc cả tờ. Hàm thuần — không biết gì về DB. */
export function parseSheet(grid: Grid): ParsedSheet {
  const { row: headerRow, columns } = findHeader(grid)
  const head = readHead(grid, headerRow)
  const empty = { head, header_row: headerRow, columns, groups: [], lines: [] }
  if (!headerRow)
    return {
      ...empty,
      fatal:
        'Không tìm thấy hàng tiêu đề có cột "Số lượng" và cột "Tên SP" / "Mã SP" trong 30 hàng đầu của sheet đầu tiên.',
    }
  const colOf = (f: LsxField) => columns.find((c) => c.field === f)?.col ?? -1
  const cell = (row: string[], f: LsxField) => {
    const c = colOf(f)
    return c < 0 ? '' : (row[c] ?? '')
  }

  const groups: SheetGroup[] = []
  const lines: SheetLine[] = []
  const byPo = new Map<string, number>()
  let cur = -1
  const ensureCur = () => {
    if (cur < 0) {
      groups.push({ title: '', po: '', buyer: '' })
      cur = groups.length - 1
    }
    return cur
  }

  for (let r = headerRow; r < grid.length; r++) {
    const row = grid[r] ?? []
    const texts = [...new Set(row.map((c) => one(c ?? '')).filter(Boolean))]
    if (!texts.length) continue
    const qty = parseNum(cell(row, 'qty'))
    const name = one(cell(row, 'name_vi')) || one(cell(row, 'name_foreign'))
    const code = one(cell(row, 'code'))

    if (qty == null || qty <= 0) {
      // Hàng một nội dung (ô gộp ngang): tiêu đề nhóm hoặc "PO#…".
      if (texts.length !== 1) continue
      const t = texts[0]
      const po = poOf(t)
      if (po) {
        const g = groups[ensureCur()]
        if (g.po) groups.push({ title: g.title, po: '', buyer: '' })
        cur = groups.length - 1
        // "31032193880 (PI 26/26-27HG-LAURA)" → PO là số đầu, phần ngoặc theo tiêu đề.
        const [num, ...rest] = po.split(/\s+/)
        groups[cur].po = num
        if (rest.length) groups[cur].title = one(`${groups[cur].title} ${rest.join(' ')}`)
        continue
      }
      if (END_RE.test(fold(t))) continue
      groups.push({ title: t, po: '', buyer: '' })
      cur = groups.length - 1
      continue
    }
    if (!name && !code) continue // hàng tổng ("Tổng hàng bù: 1441")
    if (END_RE.test(fold(name || code))) continue

    let gi: number
    const poCell = one(cell(row, 'po'))
    if (colOf('po') >= 0 && poCell) {
      const key = fold(poCell)
      if (!byPo.has(key)) {
        groups.push({ title: '', po: poCell, buyer: one(cell(row, 'buyer')) })
        byPo.set(key, groups.length - 1)
      }
      gi = byPo.get(key)!
    } else gi = ensureCur()

    const specs: Partial<Record<SpecKey, string>> = {}
    for (const k of SPEC_KEYS) {
      const v = columns
        .filter((c) => c.field === k)
        .map((c) => multi(row[c.col] ?? ''))
        .filter(Boolean)
        .join('\n')
      if (v) specs[k] = v
    }
    const shipRaw = one(cell(row, 'ship'))
    const others = columns
      .filter((c) => c.field === 'other' && one(row[c.col] ?? ''))
      .map((c) => `${c.header}: ${multi(row[c.col] ?? '')}`)
    lines.push({
      row: r + 1,
      group: gi,
      stt: one(cell(row, 'stt')),
      code,
      name_vi: one(cell(row, 'name_vi')),
      name_foreign: one(cell(row, 'name_foreign')),
      name_customs: one(cell(row, 'name_customs')),
      unit: one(cell(row, 'unit')).toLowerCase(),
      qty,
      dims: one(cell(row, 'dims')),
      specs,
      packing: multi(cell(row, 'packing')),
      cbm: parseNum(cell(row, 'cbm')),
      ship_date: shipRaw ? parseDateVn(shipRaw) : null,
      ship_text: shipRaw,
      note: multi(cell(row, 'note')),
      others,
    })
  }

  // Nhóm không dòng (ghi chú cuối tờ, tiêu đề lặp) bỏ đi; đánh lại chỉ số.
  const used = [...new Set(lines.map((l) => l.group))].sort((a, b) => a - b)
  const remap = new Map(used.map((g, i) => [g, i]))
  return {
    head,
    header_row: headerRow,
    columns,
    groups: used.map((g) => groups[g]),
    lines: lines.map((l) => ({ ...l, group: remap.get(l.group)! })),
    fatal: lines.length
      ? null
      : 'Tờ có hàng tiêu đề nhưng không có dòng nào ghi số lượng.',
  }
}

/** Note của dòng lệnh: kích thước + cột phụ + ngày chưa chốt + ghi chú của tờ. */
export function lineNote(l: SheetLine): string {
  return [
    l.dims && `Kích thước: ${l.dims}`,
    ...l.others,
    l.ship_text && !l.ship_date && `Thời gian xuất: ${l.ship_text}`,
    l.note,
  ]
    .filter(Boolean)
    .join('\n')
}

/** Giá trị gặp nhiều nhất (hoà → gặp trước). */
export function mode<T>(xs: T[]): T | null {
  const n = new Map<T, number>()
  let best: T | null = null
  let bn = 0
  for (const x of xs) {
    const c = (n.get(x) ?? 0) + 1
    n.set(x, c)
    if (c > bn) {
      best = x
      bn = c
    }
  }
  return best
}

// ── Khớp hồ sơ SP ───────────────────────────────────────────────────────────

export type ProductLite = {
  id: string
  code: string
  name: string
  customer_item_code: string | null
  description_en: string | null
  /** Hồ sơ thuộc đúng khách của tờ. */
  own: boolean
}

export type MatchStatus = 'ok' | 'review' | 'none' | 'many'
/**
 * Cách ra hồ sơ. Ba cách cuối chỉ cho dòng CHI TIẾT CỦA BỘ (B3): `ma11` = hồ sơ mang
 * mã khách "gốc.11"; `lenh` = mã gốc đã gắn SP ở một lệnh trước.
 */
export type MatchHow = 'ma' | 'ten' | 'chon' | 'ma11' | 'lenh' | null

export type LineMatch = {
  row: number
  status: MatchStatus
  how: MatchHow
  /** SP của dòng; dòng chi tiết thì là SP GỐC. */
  product_id: string | null
  /** Hồ sơ khả dĩ khi nhiều hồ sơ cùng mã / cùng tên. */
  candidates: string[]
  /** Mã gốc khi dòng là chi tiết của bộ (`1705778.P1` → `1705778`); null = SP nguyên chiếc. */
  parent: string | null
}

/**
 * B3 Q1: mã dạng "gốc.xxx" → mã gốc. Chỉ dùng khi CẢ mã không khớp hồ sơ nào (tờ ghi
 * `1705777.11` mà hồ sơ mang đúng mã đó là SP nguyên chiếc).
 */
export function parentCodeOf(code: string): string | null {
  const m = /^([^.\s]+)\.([^.\s]+)$/.exec(code.trim())
  return m ? m[1] : null
}

/** Ngữ cảnh khớp chi tiết của bộ: mã gốc → SP đã gắn ở lệnh trước, và SP Sale chọn. */
export type PartCtx = {
  learned?: Record<string, string>
  chosenParent?: Record<string, string | null | undefined>
}

/** B3 Q2: hồ sơ mã khách = gốc → = gốc.11 → lệnh trước → Sale chọn (một lần cho cả nhóm). */
function matchParent(
  row: number,
  parent: string,
  products: ProductLite[],
  ctx: PartCtx,
): LineMatch {
  const base = { row, candidates: [] as string[], parent }
  const chosen = ctx.chosenParent?.[parent]
  if (chosen && products.some((p) => p.id === chosen))
    return { ...base, status: 'ok', how: 'chon', product_id: chosen }
  const by = (code: string) => {
    const c = fold(code)
    const hit = products.filter(
      (p) => p.customer_item_code && fold(p.customer_item_code) === c,
    )
    const own = hit.filter((p) => p.own)
    return own.length ? own : hit
  }
  for (const [code, how] of [
    [parent, 'ma'],
    [`${parent}.11`, 'ma11'],
  ] as const) {
    const hit = by(code)
    if (hit.length === 1) return { ...base, status: 'ok', how, product_id: hit[0].id }
    if (hit.length > 1)
      return { ...base, status: 'many', how: null, product_id: null, candidates: hit.map((p) => p.id) } // prettier-ignore
  }
  const learned = ctx.learned?.[parent]
  if (learned && products.some((p) => p.id === learned))
    return { ...base, status: 'ok', how: 'lenh', product_id: learned }
  return { ...base, status: 'none', how: null, product_id: null }
}

const head4 = (s: string) => nameKey(one(s).split(' ').slice(0, 4).join(' '))

/**
 * Q1: có Mã SP thì khớp theo mã (mã HG hoặc mã khách; mã khách ưu tiên hồ sơ của
 * đúng khách) — mã không khớp thì "chưa khớp", KHÔNG lùi sang tên. Không có mã thì
 * theo tên, CHỈ trong hồ sơ của đúng khách. Nhiều hồ sơ → để Sale chọn, không đoán.
 * Q3: tên khác hồ sơ nhưng bốn chữ đầu trùng đúng một hồ sơ → "cần xem", không chặn.
 */
export function matchLine(
  l: SheetLine,
  products: ProductLite[],
  chosen?: string | null,
  ctx: PartCtx = {},
): LineMatch {
  const base = { row: l.row, candidates: [] as string[], parent: null }
  if (chosen && products.some((p) => p.id === chosen))
    return { ...base, status: 'ok', how: 'chon', product_id: chosen }
  if (l.code) {
    const c = fold(l.code)
    const byHg = products.filter((p) => fold(p.code) === c)
    if (byHg.length === 1)
      return { ...base, status: 'ok', how: 'ma', product_id: byHg[0].id }
    const byCus = products.filter(
      (p) => p.customer_item_code && fold(p.customer_item_code) === c,
    )
    const own = byCus.filter((p) => p.own)
    const pick = own.length ? own : byCus
    if (pick.length === 1)
      return { ...base, status: 'ok', how: 'ma', product_id: pick[0].id }
    if (pick.length > 1)
      return { ...base, status: 'many', how: null, product_id: null, candidates: pick.map((p) => p.id) } // prettier-ignore
    const parent = parentCodeOf(l.code)
    if (parent) return matchParent(l.row, parent, products, ctx)
    return { ...base, status: 'none', how: null, product_id: null }
  }
  const mine = products.filter((p) => p.own)
  const vi = nameKey(l.name_vi)
  const en = nameKey(l.name_foreign)
  const exact = mine.filter(
    (p) =>
      (vi && nameKey(p.name) === vi) ||
      (en && p.description_en && nameKey(p.description_en) === en),
  )
  if (exact.length === 1)
    return { ...base, status: 'ok', how: 'ten', product_id: exact[0].id }
  if (exact.length > 1)
    return { ...base, status: 'many', how: null, product_id: null, candidates: exact.map((p) => p.id) } // prettier-ignore
  const h = head4(l.name_vi || l.name_foreign)
  const near = h ? mine.filter((p) => head4(p.name) === h) : []
  if (near.length === 1)
    return { ...base, status: 'review', how: 'ten', product_id: near[0].id }
  return { ...base, status: 'none', how: null, product_id: null, candidates: near.map((p) => p.id) } // prettier-ignore
}

export function matchLines(
  lines: SheetLine[],
  products: ProductLite[],
  chosen: Record<number, string | null | undefined> = {},
  ctx: PartCtx = {},
): LineMatch[] {
  return lines.map((l) => matchLine(l, products, chosen[l.row], ctx))
}

/** Mã gốc của mọi dòng có mã dạng "gốc.xxx" — máy chủ tra hồ sơ / lệnh trước theo đây. */
export function parentCodes(lines: SheetLine[]): string[] {
  return [...new Set(lines.map((l) => parentCodeOf(l.code)).filter((c): c is string => !!c))]
}

// ── B3 Q5: ngày xuất trước ngày nhận ────────────────────────────────────────

/** Dòng tờ ghi ngày xuất TRƯỚC ngày nhận (thường gõ nhầm năm) — cần xem, không chặn. */
export function shipBeforeReceived(l: SheetLine, received: string | null): boolean {
  return !!received && !!l.ship_date && l.ship_date < received
}

/** "Đổi sang năm sau": cộng một năm cho dòng ngày xuất trước ngày nhận. Chỉ chạy khi Sale bấm. */
export function fixShipYear(lines: SheetLine[], received: string | null): SheetLine[] {
  return lines.map((l) => {
    if (!shipBeforeReceived(l, received)) return l
    const d = `${Number(l.ship_date!.slice(0, 4)) + 1}${l.ship_date!.slice(4)}`
    return { ...l, ship_date: d, ship_text: d }
  })
}

/** Dòng còn chặn nút Tạo: chưa khớp hoặc nhiều hồ sơ. */
export const isBlocking = (m: LineMatch) => m.status === 'none' || m.status === 'many'

/** Mã đơn bán của từng nhóm (Q3 cũ): số PO; nhóm không PO → số lệnh (+ "-n" khi nhiều nhóm). */
export function orderCodeOf(
  g: SheetGroup,
  index: number,
  total: number,
  lsxCode: string,
): string {
  if (g.po) return g.po.slice(0, 50)
  return (total > 1 ? `${lsxCode}-${index + 1}` : lsxCode).slice(0, 50)
}

// ── Hình dữ liệu máy chủ ↔ màn soát ─────────────────────────────────────────

export type CustomerLite = { id: string; code: string; name: string }

export type PreviewProduct = ProductLite & {
  image_src: string | null
  has_image: boolean
}

/** Nhịp 1 (soát): máy chủ đọc file, KHÔNG ghi gì. */
export type TuFilePreview = {
  file_name: string
  sheet_name: string
  sheet: ParsedSheet
  /** Hàng có ảnh nhúng — chỉ đếm/đánh dấu; ảnh thật đọc lại lúc Tạo. */
  image_rows: number[]
  /** Khách nhận ra từ tờ (hoặc Sale đã chọn); null = phải chọn. */
  customer: CustomerLite | null
  customers: CustomerLite[]
  lsx_code: string
  /** Số lệnh gợi ý đã có trên hệ thống → chặn, chỉ sang nạp file điều chỉnh (B4). */
  lsx_taken: { id: string; code: string } | null
  /** Mã đơn bán (theo số lệnh gợi ý) đã có. */
  orders_taken: string[]
  received_date: string | null
  products: PreviewProduct[]
  /** B3: mã gốc → SP mà lệnh trước đã gắn cho dòng `gốc.xxx` (đúng một hồ sơ của khách). */
  learned: Record<string, string>
  /**
   * C2 (0320): id hồ sơ → mã phần (HOA) → tên cụm mang mã đó. Chi tiết `gốc.P1` không
   * có cụm P1 vẫn tạo được lệnh (K2) — dòng "chờ Kỹ thuật chia cụm".
   */
  cum_phan: Record<string, Record<string, string>>
}

/** Nhịp 2 (Tạo): kết quả. */
export type TuFileCreated = {
  lsx_id: string
  lsx_code: string
  order_codes: string[]
  lines: number
  images_attached: number
  images_failed: number
  /** C2: mảnh khách đã nối cụm / còn chờ Kỹ thuật chia cụm. null = nối lỗi (lệnh vẫn tạo). */
  cum: { co_cum: number; cho: number } | null
}
