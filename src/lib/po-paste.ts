/**
 * DÁN TỪ EXCEL vào form đơn đặt hàng — phần PARSE thuần, testable.
 *
 * Vì sao có: BOM chưa hoàn thiện nên nhân viên Cung ứng vẫn TÍNH SL TRONG SỔ
 * EXCEL rồi gõ lại từng dòng vào form — đơn phụ kiện 20-30 dòng là 20-30 lượt
 * tìm-chọn-gõ. Cho dán thẳng vùng bảng (tên/mã · SL · giá) thì việc gõ lại chỉ
 * còn ở những dòng máy không khớp được mã.
 *
 * NHẬN CỘT THEO TIÊU ĐỀ trước, không có tiêu đề mới đoán theo nội dung — cùng
 * triết lý `bom-paste.ts` (biểu mẫu Excel của xưởng đổi cột theo thời kỳ, ánh
 * xạ cứng theo vị trí là sai hàng loạt khi ai đó chèn một cột).
 */

export type PastedPoLine = {
  /** Tên hàng như trong sổ — dùng để khớp mã ở server. */
  name: string
  /** Mã VT nếu sổ có cột mã — khớp thẳng, khỏi so mờ. */
  code: string | null
  qty: number | null
  price: number | null
  note: string | null
  /**
   * ĐVT ghi trên sổ — CHỈ đọc khi bảng có hàng tiêu đề (không đoán). Không dùng để
   * tính: app lấy ĐVT theo danh mục; chỉ để cảnh báo "sổ ghi kg, mã tính theo Cây"
   * (màn Kế hoạch mua, 22/10/2026). Không có cột thì không có thuộc tính.
   */
  unit?: string | null
  /*
   * Các ô dưới CHỈ có khi tờ có cột đó (25/12/2026). `amount` là thành tiền GHI TRÊN
   * TỜ — để đối chiếu, không bao giờ ghi vào đơn: tiền đơn luôn do app tính.
   */
  product?: string | null
  forProduct?: string | null
  spec?: string | null
  grade?: string | null
  amount?: number | null
  /** m³ của một SP (đơn gỗ). */
  m3?: number | null
  /** kg của một mét (đơn nhôm). */
  kgm?: number | null
  /** Giá tính theo gì, đọc từ tiêu đề: 'm3' | 'm2' | 'kg' | 'dvt'. */
  pricePer?: string
}

export type PoPasteResult = {
  lines: PastedPoLine[]
  /** Dòng bị bỏ (tổng/cộng, trống tên) — nói ra, không nuốt im lặng. */
  skipped: number
  /** Có nhận ra hàng tiêu đề không — UI nói rõ đang đoán cột hay đọc tiêu đề. */
  headerDetected: boolean
  /** Từng cột của tờ và vai máy hiểu — màn bày ra cho người dùng sửa. */
  cols: PasteCol[]
  /** Tiền hàng ghi ở dòng tổng của tờ. */
  total: number | null
  /** Tiền của cột giá, đọc từ tiêu đề; null = tờ không ghi. */
  priceCurrency: string | null
  /** Tờ chỉ có giá bằng tiền khác với đơn → giá KHÔNG được lấy. */
  giaKhacTien: boolean
}

/** Hạ thường + bỏ dấu để so tiêu đề ("Số Lượng" ≡ "so luong"). */
function nod(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/³/g, '3')
    .replace(/²/g, '2')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Đọc số kiểu sổ Việt lẫn Excel Anh: "1.234,5" · "1,234.5" · "1 234" · "1234".
 * Bỏ ký hiệu tiền đứng kèm ("80.290 đ", "$3.1"). Không ra số thì null — KHÔNG đoán.
 */
export function parsePasteNumber(raw: string): number | null {
  const s = raw
    .replace(/\s| /g, '')
    .replace(/^(?:\$|usd|vnd|vnđ)|(?:\$|usd|vnd|vnđ|đ|₫)$/gi, '')
  if (!s || /[^\d.,-]/.test(s)) return null
  let normalized: string
  // Phần nguyên là 0 thì không phải nhóm nghìn: "0.007" m³, không phải 7.
  if (/^-?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) {
    normalized = s.replace(/\./g, '').replace(',', '.') // vi: 1.234,5
  } else if (/^-?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(s)) {
    normalized = s.replace(/,/g, '') // en: 1,234.5
  } else {
    normalized = s.replace(',', '.') // "3,5" → 3.5 · "1234" giữ nguyên
  }
  const n = Number(normalized)
  return Number.isFinite(n) ? n : null
}

/** Số đo của MỘT đơn vị (m³/SP, kg/m): luôn nhỏ, dấu chấm hay phẩy đều là thập phân. */
function parseSoDo(raw: string): number | null {
  const s = raw.replace(/\s/g, '').replace(',', '.')
  return /^\d*\.?\d+$/.test(s) ? Number(s) : null
}

/** Vai của một cột trên tờ. `note` là vai duy nhất nhận NHIỀU cột (ghép bằng " · "). */
export type PasteRole =
  | 'name'
  | 'code'
  | 'product'
  | 'forProduct'
  | 'spec'
  | 'grade'
  | 'unit'
  | 'qty'
  | 'price'
  | 'amount'
  | 'm3'
  | 'kgm'
  | 'note'

export const PASTE_ROLE_LABEL: Record<PasteRole, string> = {
  name: 'Tên hàng',
  code: 'Mã vật tư',
  product: 'Mã SP',
  forProduct: 'Thuộc SP',
  spec: 'Quy cách',
  grade: 'Vật liệu',
  unit: 'ĐVT',
  qty: 'Số lượng',
  price: 'Đơn giá',
  amount: 'Thành tiền',
  m3: 'm³ / SP',
  kgm: 'kg / m',
  note: 'Ghi chú',
}

export type PasteCol = {
  /** Chữ ở hàng tiêu đề; trống khi tờ không có tiêu đề. */
  header: string
  role: PasteRole | null
  /** Vài ô đầu của cột, để người dùng nhận ra cột mà sửa vai. Rỗng = cột trống. */
  mau: string[]
}

export type PoPasteOptions = {
  /** Tiền của đơn — tờ có hai cột giá (USD và VND) thì lấy cột đúng tiền này. */
  currency?: string
  /** Mẫu đơn tính tiền theo kg / m³ / m² → ưu tiên cột giá theo đơn vị đó. */
  giaQuyDoi?: boolean
  /** Người dùng chỉnh vai cột: chỉ số cột → vai (null = bỏ cột). Thắng máy đoán. */
  roles?: Record<number, PasteRole | null>
}

type Nhan = { role: PasteRole; rank: number; cur: string | null; per: string | null }

/**
 * Đọc MỘT ô tiêu đề. `rank` nhỏ = đúng nghĩa hơn khi hai cột tranh một vai ("SL đặt"
 * thắng "SL đơn hàng"). Mẫu lấy từ tờ thật của phòng Cung ứng (25/12/2026).
 */
function docTieuDe(raw: string): Nhan | null {
  const full = nod(raw)
  if (!full || full.length > 60) return null
  const cur = /usd|\$/.test(full) ? 'USD' : /vnd|\bdong\b|₫/.test(full) ? 'VND' : /\beur\b|€/.test(full) ? 'EUR' : null // prettier-ignore
  const perM = /\/ ?(m3|m2|kg)\b/.exec(full)
  const per = perM ? perM[1] : /\/ ?1? ?(sp|cai|bo|cay|tam|con|don vi)\b/.test(full) ? 'dvt' : null // prettier-ignore
  const base = full
    .replace(/\(.*?\)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[\s:.*]+$/, '')
    .trim()
  const r = (role: PasteRole, rank = 0): Nhan => ({ role, rank, cur, per })
  if (/^(ma( vt| vat tu)|code|item code)$/.test(base)) return r('code')
  if (/^ma( hang( hoa)?)?$/.test(base)) return r('code', 1)
  if (/^ma (sp|san pham|chi tiet)$/.test(base)) return r('product')
  if (/^(ten (vat tu|vt|tv|chi tiet|hang|nvl|nguyen|san pham ?\/ ?vat tu)|(vat tu|hang hoa|chi tiet)$)/.test(base)) return r('name') // prettier-ignore
  if (/^ten (sp|san pham)$/.test(base)) return r('name', 1)
  if (/^(dien giai|mo ta|noi dung)( hang( hoa)?)?$|^ten$/.test(base)) return r('name', 2) // prettier-ignore
  if (/^(quy cach|kich thuoc( tinh( che)?)?|kt|size)$/.test(base)) return r('spec', base === 'quy cach' ? 0 : 1) // prettier-ignore
  if (/^(vat lieu|chat lieu|material|loai go|loai kinh|loai vai)$/.test(base))
    return r('grade')
  if (/^(dvt|d\.v\.t|don vi( tinh)?|unit|dv)$/.test(base)) return r('unit')
  if (/^(sl|so luong) (dat( hang| mua)?|mua)$/.test(base)) return r('qty')
  if (/^(sl|so luong|s\.luong|qty|quantity)$/.test(base)) return r('qty', /\((kg|m2|m3)\)/.test(full) ? 2 : 1) // prettier-ignore
  if (/^(sl|so luong) (don hang|theo don)$/.test(base)) return r('qty', 3)
  if (/^(don gia|gia|d\.gia|dg|price|unit price)( ?\/.*| vnd| usd| tinh)*$/.test(base)) return r('price') // prettier-ignore
  if (/^(thanh tien|so tien|tong tien|amount)( vnd| usd)?$/.test(base)) return r('amount')
  if (/^khoi luong go$|^m3 ?\/ ?(1? ?sp|cai)$/.test(base)) return r('m3')
  if (/^(trong luong|kg ?\/ ?m)\b/.test(base) && /kg ?\/ ?m\b/.test(full)) return r('kgm')
  if (/^(ghi chu|note|chu y|luu y|yeu cau|dien giai them)\b/.test(base)) return r('note')
  if (/^(so )?po$/.test(base)) return r('note', 1)
  return null
}

type Bang = { cols: PasteCol[]; priceCur: string | null; pricePer: string | null }

/** Chia vai cho một hàng tiêu đề; null khi hàng đó không phải tiêu đề. */
function nhanTieuDe(cells: string[], o: PoPasteOptions): Bang | null {
  const nhan = cells.map(docTieuDe)
  const vai: (PasteRole | null)[] = cells.map(() => null)
  const chon = (role: PasteRole, diem: (n: Nhan) => number) => {
    let best = -1
    let d = Infinity
    nhan.forEach((n, i) => {
      if (n?.role !== role || vai[i]) return
      const x = diem(n)
      if (x < d) [best, d] = [i, x]
    })
    if (best >= 0) vai[best] = role
    return best
  }
  const theoTien = (cur: string | null | undefined) => (n: Nhan) =>
    (cur && n.cur && n.cur !== cur ? 100 : cur && n.cur === cur ? 0 : 10) + n.rank
  const roles: PasteRole[] = ['name', 'code', 'product', 'spec', 'grade', 'unit', 'qty', 'm3', 'kgm'] // prettier-ignore
  for (const role of roles) chon(role, (n) => n.rank)
  const gia = chon('price', (n) => {
    const quyDoi = !!n.per && n.per !== 'dvt'
    return theoTien(o.currency)(n) + (quyDoi === !!o.giaQuyDoi ? 0 : 1)
  })
  const giaNhan = gia >= 0 ? nhan[gia] : null
  chon('amount', theoTien(giaNhan?.cur ?? o.currency))
  nhan.forEach((n, i) => {
    if (n?.role === 'note') vai[i] = 'note'
    // "Tên chi tiết" đã là tên hàng thì "Tên SP" nói dòng này thuộc SP nào.
    else if (n?.role === 'name' && !vai[i] && n.rank === 1) vai[i] = 'forProduct'
  })
  // Phải nhận được TÊN + ít nhất một cột nữa mới coi là tiêu đề — một chữ "SL"
  // lạc trong dòng dữ liệu không được phép chiếm quyền ánh xạ cả bảng.
  if (!vai.includes('name') || vai.filter(Boolean).length < 2) return null
  return {
    cols: cells.map((c, i) => ({
      header: c.replace(/\s+/g, ' ').trim(),
      role: vai[i],
      mau: [],
    })),
    priceCur: giaNhan?.cur ?? null,
    pricePer: giaNhan?.per ?? null,
  }
}

/** Cột trông như MÃ VT: ngắn, có chữ-số, dạng "NK-0012" / "PTBDDW-02N". */
const CODE_LIKE = /^[a-zA-Z]{1,8}[-_ ]?\d[\w-]*$/

/**
 * Không tiêu đề → đoán theo nội dung từng cột trên các dòng dữ liệu:
 *   tên  = cột chữ có độ dài trung bình lớn nhất
 *   mã   = cột chữ NGẮN mà đa số khớp dạng mã (trước cột tên)
 *   SL × giá = thành tiền: tìm bộ ba cột số thoả phép nhân đó trước; không có thì
 *          SL = cột số đầu tiên sau tên, giá = cột kế (thứ tự cột đáng tin hơn độ lớn)
 *   ghi chú = cột chữ còn lại sau cột tên
 */
function guessColumns(rows: string[][]): (PasteRole | null)[] | null {
  const width = Math.max(...rows.map((r) => r.length))
  if (width === 0) return null
  type Stat = { textLen: number; textN: number; numN: number; codeN: number; n: number }
  const stats: Stat[] = Array.from({ length: width }, () => ({
    textLen: 0,
    textN: 0,
    numN: 0,
    codeN: 0,
    n: 0,
  }))
  for (const r of rows) {
    r.forEach((cRaw, i) => {
      const c = cRaw.trim()
      if (!c) return
      const st = stats[i]
      st.n++
      if (parsePasteNumber(c) != null) st.numN++
      else {
        st.textN++
        st.textLen += c.length
        if (CODE_LIKE.test(c)) st.codeN++
      }
    })
  }
  const textCols = stats
    .map((s, i) => ({ i, s }))
    .filter(({ s }) => s.n > 0 && s.textN >= s.numN)
  if (textCols.length === 0) return null
  const name = textCols.reduce((a, b) =>
    b.s.textLen / Math.max(1, b.s.textN) > a.s.textLen / Math.max(1, a.s.textN) ? b : a,
  ).i
  const code =
    textCols.find(({ i, s }) => i !== name && s.codeN > s.textN / 2 && i < name)?.i ??
    null
  const numCols = stats
    .map((s, i) => ({ i, s }))
    .filter(({ i, s }) => i !== name && i !== code && s.numN > s.textN)
    .map(({ i }) => i)
    .filter((i) => i > name)
  const note = textCols.find(({ i }) => i !== name && i !== code && i > name)?.i ?? null
  const vai: (PasteRole | null)[] = Array.from({ length: width }, () => null)
  vai[name] = 'name'
  if (code != null) vai[code] = 'code'
  if (note != null) vai[note] = 'note'

  const so = (r: string[], i: number) => parsePasteNumber(r[i] ?? '')
  for (const c of numCols) {
    for (const a of numCols) {
      for (const b of numCols) {
        if (a >= b || b === c || a === c) continue
        const du = rows.filter((r) => so(r, a) && so(r, b) && so(r, c))
        if (du.length === 0 || du.length < rows.length / 2) continue
        const khop = (r: string[]) => {
          const t = so(r, c)!
          return t !== 1 && Math.abs(so(r, a)! * so(r, b)! - t) <= Math.abs(t) * 0.005
        }
        if (!du.every(khop)) continue
        // Cột có số lẻ là giá ("3.1" USD); cả hai đều chẵn thì theo thứ tự cột.
        const le = (i: number) => du.some((r) => !Number.isInteger(so(r, i)!))
        const [qty, price] = le(a) && !le(b) ? [b, a] : [a, b]
        vai[qty] = 'qty'
        vai[price] = 'price'
        vai[c] = 'amount'
        return vai
      }
    }
  }
  if (numCols[0] != null) vai[numCols[0]] = 'qty'
  if (numCols[1] != null) vai[numCols[1]] = 'price'
  return vai
}

/** Dòng tổng / thuế — không phải hàng. "Cổng sắt" là hàng, nên "cong" phải đi với tiền / hàng. */
const TOTAL_ROW =
  /^(tong( (cong|tien|gia|so|thanh|hang)\b.*)?\s*:?$|total\b|sum\b|cong( (tien|hang|so)\b.*)?\s*:?$|(thue )?(vat|gtgt)( ?\(?\d.*)?\s*:?$)/

/**
 * Tách vùng dán của Excel. Ô có xuống dòng bên trong được Excel bọc trong dấu nháy —
 * cắt thẳng theo "\n" là một ô tiêu đề hai dòng xé bảng ra làm đôi.
 */
export function tachVungDan(text: string): string[][] {
  const rows: string[][] = [[]]
  let i = 0
  while (i <= text.length) {
    let o = ''
    let het = -1
    if (text[i] === '"') {
      let j = i + 1
      let s = ''
      while (j < text.length) {
        if (text[j] !== '"') s += text[j++]
        else if (text[j + 1] === '"') {
          s += '"'
          j += 2
        } else break
      }
      if (j < text.length && /^(\t|\r?\n|$)/.test(text.slice(j + 1, j + 3))) {
        o = s
        het = j + 1
      }
    }
    if (het < 0) {
      het = i
      while (het < text.length && text[het] !== '\t' && text[het] !== '\n') het++
      o = text.slice(i, het)
    }
    rows[rows.length - 1].push(o.replace(/\s+/g, ' ').trim())
    if (text[het] === '\r') het++
    if (het >= text.length) break
    if (text[het] === '\n') rows.push([])
    i = het + 1
  }
  return rows.filter((r) => r.some((c) => c !== ''))
}

const RONG: PoPasteResult = { lines: [], skipped: 0, headerDetected: false, cols: [], total: null, priceCurrency: null, giaKhacTien: false } // prettier-ignore

export function parsePoPaste(
  text: string,
  maxLines = 100,
  o: PoPasteOptions = {},
): PoPasteResult {
  const rows = tachVungDan(text)
  if (rows.length === 0) return RONG

  // Tờ hay dán kèm tên công ty / số đơn phía trên bảng → tìm tiêu đề trong 25 hàng đầu.
  let bang: Bang | null = null
  let dau = 0
  for (let i = 0; i < Math.min(rows.length, 25) && !bang; i++) {
    bang = nhanTieuDe(rows[i], o)
    if (bang) dau = i + 1
  }
  const headerDetected = bang != null
  const dataRows = rows.slice(dau)
  if (!bang) {
    const vai = guessColumns(dataRows)
    if (!vai) return { ...RONG, skipped: rows.length }
    bang = { cols: vai.map((role) => ({ header: '', role, mau: [] })), priceCur: null, pricePer: null } // prettier-ignore
  }
  const rong = Math.max(bang.cols.length, ...dataRows.map((r) => r.length))
  const cols: PasteCol[] = Array.from({ length: rong }, (_, i) => {
    const mau = dataRows.slice(0, 3).map((r) => r[i] ?? '')
    const c = {
      ...(bang.cols[i] ?? { header: '', role: null }),
      mau: mau.some(Boolean) || dataRows.some((r) => r[i]) ? mau : [],
    }
    return o.roles && i in o.roles ? { ...c, role: o.roles[i] } : c
  })
  const cot = (r: PasteRole) => cols.findIndex((c) => c.role === r)
  const at = {
    name: cot('name'),
    code: cot('code'),
    product: cot('product'),
    forProduct: cot('forProduct'),
    spec: cot('spec'),
    grade: cot('grade'),
    unit: cot('unit'),
    qty: cot('qty'),
    price: cot('price'),
    amount: cot('amount'),
    m3: cot('m3'),
    kgm: cot('kgm'),
  }
  const giaTay = o.roles && at.price in o.roles
  const giaNhan = at.price >= 0 ? docTieuDe(cols[at.price].header) : null
  const priceCurrency = giaNhan?.cur ?? null
  // Chỉ có cột giá của tiền KHÁC: thà để trống còn hơn ghi 3,1 đồng cho giá 3,1 USD.
  const giaKhacTien =
    !giaTay && !!o.currency && !!priceCurrency && priceCurrency !== o.currency
  const pricePer = giaNhan?.per ?? null

  const lines: PastedPoLine[] = []
  let skipped = 0
  let total: number | null = null
  let quaTong = false
  const notes = cols.flatMap((c, i) => (c.role === 'note' ? [i] : []))
  for (const r of dataRows) {
    const cell = (i: number) => (i < 0 ? '' : (r[i] ?? '').trim())
    const name = cell(at.name)
    const nhan = nod(name || r.find((c) => c && parsePasteNumber(c) == null) || '')
    if (TOTAL_ROW.test(nhan)) {
      quaTong = true
      // Tổng ĐẦU TIÊN là tiền hàng; các dòng sau là VAT, tổng thanh toán.
      if (total == null && at.amount >= 0) total = parsePasteNumber(cell(at.amount))
      skipped++
      continue
    }
    const qty = at.qty >= 0 ? parsePasteNumber(cell(at.qty)) : null
    // Bỏ dòng trống tên, hàng đánh số cột (1 2 3…), chữ ký / điều khoản dưới dòng tổng —
    // đếm vào skipped để UI nói ra.
    if (
      !name ||
      // Dòng ví dụ của file mẫu (`lib/mau-dan-excel`).
      nod(name).startsWith('vi du:') ||
      parsePasteNumber(name) != null ||
      (quaTong && qty == null) ||
      lines.length >= maxLines
    ) {
      skipped++
      continue
    }
    const amount = at.amount >= 0 ? parsePasteNumber(cell(at.amount)) : null
    const oGia = cell(at.price)
    // Excel định dạng kế toán vẽ số 0 thành "-".
    const price = /^-+$/.test(oGia) ? (/^-*$/.test(cell(at.amount)) || amount === 0 ? 0 : null) : parsePasteNumber(oGia) // prettier-ignore
    const note = notes
      .map((i) => {
        const v = cell(i)
        const h = cols[i].header
        // Cột ghép thêm (vd "Số PO") giữ tên cột để số trần không thành vô nghĩa.
        return v && notes.length > 1 && h && !/^(ghi chu|note)/.test(nod(h)) && parsePasteNumber(v) != null ? `${h} ${v}` : v // prettier-ignore
      })
      .filter(Boolean)
      .join(' · ')
    lines.push({
      name,
      code: cell(at.code) || null,
      qty,
      price: giaKhacTien ? null : price,
      note: note || null,
      ...(at.unit >= 0 ? { unit: cell(at.unit) || null } : {}),
      ...(at.product >= 0 ? { product: cell(at.product) || null } : {}),
      ...(at.forProduct >= 0 ? { forProduct: cell(at.forProduct) || null } : {}),
      ...(at.spec >= 0 ? { spec: cell(at.spec) || null } : {}),
      ...(at.grade >= 0 ? { grade: cell(at.grade) || null } : {}),
      ...(at.amount >= 0 ? { amount: giaKhacTien ? null : amount } : {}),
      ...(at.m3 >= 0 ? { m3: parseSoDo(cell(at.m3)) } : {}),
      ...(at.kgm >= 0 ? { kgm: parseSoDo(cell(at.kgm)) } : {}),
      ...(pricePer ? { pricePer } : {}),
    })
  }
  return { lines, skipped, headerDetected, cols, total: giaKhacTien ? null : total, priceCurrency, giaKhacTien } // prettier-ignore
}

/** Gom cách viết ĐVT về một dạng: bỏ dấu, hạ thường, gom từ đồng nghĩa. */
function unitKey(u: string): string {
  // "m³" giữ nguyên số mũ khi bỏ dấu (NFD không tách) — đổi tay về m3.
  const k = nod(u).replace(/³/g, '3').replace(/²/g, '2').replace(/[.\s]/g, '')
  if (['cai', 'con', 'chiec', 'pcs', 'pc'].includes(k)) return 'cai'
  if (['kg', 'ki', 'kilogram', 'kgs'].includes(k)) return 'kg'
  if (['m', 'met'].includes(k)) return 'm'
  if (['m2', 'met2', 'metvuong'].includes(k)) return 'm2'
  if (['m3', 'met3', 'khoi', 'metkhoi'].includes(k)) return 'm3'
  return k
}

/**
 * Hai ĐVT có cùng nghĩa không ("Con" ≡ "cái", "Kg" ≡ "kí"). Dùng để chặn dán
 * "420 kg" vào mã tính theo Cây — số đúng nhưng đơn vị sai thì mua lệch cả chục lần.
 */
export function sameUnit(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  if (!a?.trim() || !b?.trim()) return true
  return unitKey(a) === unitKey(b)
}
