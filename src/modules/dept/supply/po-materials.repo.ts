import { db } from '@/server/db'
import { chuanCo, normalizeSearch, searchTokens } from '@/lib/search-text'
import { deCu, maDungCo, mauTimCo, traiCo } from '@/lib/khop-co'
import { sameUnit } from '@/lib/po-paste'
import { matchScore, rankMaterials } from '@/lib/material-search-rank'
import { namesAlike, sureKey, MIN_KEY_LEN } from '@/lib/material-key'
import { gopDongCu, type DongCu } from '@/lib/nho-dong-cu'
import type { PoLastLine, PoMaterial } from '@/lib/po-material.types'

/**
 * Vật tư như FORM SOẠN ĐƠN cần — TÌM Ở SERVER, không nạp sẵn cả kho.
 *
 * Trang tạo đơn cũ nạp 1.000 vật tư + toàn bộ tồn + 500 PO ngay ở server render,
 * chỉ để phục vụ một ô lọc. Ở đây trả tối đa `limit` dòng theo từ khoá, kèm đúng
 * những trường quyết định cách dòng được nhập:
 *   · kg_per_m + default_bar_length_m → tự tính tổng kg cho mẫu nhôm
 *   · spec, vat_rate, last_purchase_price → tự điền lên dòng
 *
 * Kiểu `PoMaterial`/`PoLastLine` khai MỘT nơi ở `@/lib/po-material.types` (đợt 1
 * cải thiện vật tư 13/08/2026) — client MaterialPicker đọc cùng định nghĩa,
 * hết bẫy "thêm trường phải sửa hai chỗ". Re-export để chỗ gọi cũ không đổi.
 */
export type { PoLastLine, PoMaterial } from '@/lib/po-material.types'

const COLS =
  'id, code, name, unit, group_name, sub_group, spec, kg_per_m, kg_per_unit, default_bar_length_m, price_unit, unit2_factor, vat_rate, default_supplier_id, last_purchase_price, pack_size, pack_unit, material_grade, open_style, pcs_per_ctn, finish'

function toMaterial(
  r: Record<string, unknown>,
  ton: Ton | null,
  lastLine: PoLastLine | null,
): PoMaterial {
  return {
    id: r.id as string,
    code: r.code as string,
    name: r.name as string,
    unit: (r.unit as string) ?? '',
    group_name: (r.group_name as string | null) ?? null,
    sub_group: (r.sub_group as string | null) ?? null,
    spec: (r.spec as string | null) ?? null,
    // numeric của PostgREST về dạng chuỗi → ép về number.
    kg_per_m: r.kg_per_m == null ? null : Number(r.kg_per_m),
    kg_per_unit: r.kg_per_unit == null ? null : Number(r.kg_per_unit),
    default_bar_length_m:
      r.default_bar_length_m == null ? null : Number(r.default_bar_length_m),
    price_unit: (r.price_unit as string | null) ?? null,
    unit2_factor: r.unit2_factor == null ? null : Number(r.unit2_factor),
    vat_rate: r.vat_rate == null ? null : Number(r.vat_rate),
    default_supplier_id: (r.default_supplier_id as string | null) ?? null,
    last_purchase_price:
      r.last_purchase_price == null ? null : Number(r.last_purchase_price),
    pack_size: r.pack_size == null ? null : Number(r.pack_size),
    pack_unit: (r.pack_unit as string | null) ?? null,
    material_grade: (r.material_grade as string | null) ?? null,
    // Thông số theo nhóm (0137) — chọn vật tư là dòng đơn đủ cách mở/pcs/bề mặt.
    open_style: (r.open_style as string | null) ?? null,
    pcs_per_ctn: r.pcs_per_ctn == null ? null : Number(r.pcs_per_ctn),
    finish: (r.finish as string | null) ?? null,
    on_hand: ton?.on_hand ?? null,
    qty_ok: ton?.qty_ok ?? null,
    last_line: lastLine,
  }
}

type Ton = { on_hand: number; qty_ok: number }

/** Tồn hiện tại của các vật tư — 1 truy vấn cho cả trang kết quả, không N+1. */
async function onHandMany(ids: string[]): Promise<Map<string, Ton>> {
  if (ids.length === 0) return new Map()
  const { data } = await db()
    .from('warehouse_stock')
    .select('material_id, on_hand, qty_ok')
    .in('material_id', ids)
  const m = new Map<string, Ton>()
  for (const r of (data ?? []) as {
    material_id: string
    on_hand: unknown
    qty_ok: unknown
  }[]) {
    m.set(r.material_id, {
      on_hand: Number(r.on_hand ?? 0),
      qty_ok: Number(r.qty_ok ?? r.on_hand ?? 0),
    })
  }
  return m
}

/**
 * Thông tin đã ghi ở các đơn trước theo từng vật tư — 1 truy vấn cho cả trang, gộp ở
 * `gopDongCu`. Đơn đã huỷ không tính. Xếp mới nhất trước để trần 1.000 dòng chỉ cắt
 * phần cũ. Đọc hỏng thì trả rỗng: dòng mới để trống, không chặn gì.
 */
async function lastLinesMany(
  vatTu: Record<string, unknown>[],
): Promise<Map<string, PoLastLine>> {
  if (vatTu.length === 0) return new Map()
  const { data } = await db()
    .from('supply_purchase_order_lines')
    .select(
      'material_id, line_unit, material_grade, dimension_text, finish, pcs_per_ctn, open_style, dm_per_sp, area_m2, inner_l_mm, inner_w_mm, inner_h_mm, price_per_m2, print_fee, carton_basis, spec, warranty_text, weight_per_m, bar_length_m, weight_per_unit, m3_per_unit, unit2_per_unit, unit2, unit_price, price_basis, pack_size, pack_unit, supply_purchase_orders!inner(created_at, status, template, currency)',
    )
    .in(
      'material_id',
      vatTu.map((r) => r.id as string),
    )
    .neq('supply_purchase_orders.status', 'cancelled')
    .order('supply_purchase_orders(created_at)', { ascending: false })
    .limit(1000)
  type Row = Omit<DongCu, 'created_at' | 'template' | 'currency'> & {
    material_id: string
    supply_purchase_orders: Pick<DongCu, 'created_at' | 'template' | 'currency'>
  }
  const theoMa = new Map<string, DongCu[]>()
  for (const { supply_purchase_orders: po, ...r } of (data ?? []) as unknown as Row[]) {
    const ds = theoMa.get(r.material_id) ?? []
    ds.push({ ...r, created_at: po.created_at, template: po.template, currency: po.currency }) // prettier-ignore
    theoMa.set(r.material_id, ds)
  }
  const m = new Map<string, PoLastLine>()
  for (const v of vatTu) {
    const g = gopDongCu(theoMa.get(v.id as string) ?? [], (v.unit as string) ?? '')
    if (g) m.set(v.id as string, g)
  }
  return m
}

/**
 * Gắn tồn kho + dòng đơn gần nhất cho MỘT TRANG kết quả. Tách riêng vì hai truy
 * vấn này đắt: chỉ chạy sau khi đã xếp hạng và cắt, không chạy trên cả cửa sổ lọc.
 */
async function hydrate(rows: Record<string, unknown>[]): Promise<PoMaterial[]> {
  const ids = rows.map((r) => r.id as string)
  const [onHand, lastLines] = await Promise.all([onHandMany(ids), lastLinesMany(rows)])
  return rows.map((r) =>
    toMaterial(
      r,
      onHand.get(r.id as string) ?? null, // null = chưa có sổ kho (0127)
      lastLines.get(r.id as string) ?? null,
    ),
  )
}

/** Chuỗi trông như MÃ vật tư: không khoảng trắng, chữ-số-gạch, 3–40 ký tự. */
const CODE_TOKEN = /^[A-Za-z0-9][A-Za-z0-9._/-]{2,39}$/

/** Khoá so quy cách: "435 x 420 x 50 mm" và "435x420x50" là một. */
const coQuyCach = (s: string | null | undefined) =>
  sureKey(chuanCo(s ?? '')).replace(/mm$/, '')

/** Các bộ từ còn lại sau khi bỏ một, rồi bỏ hai từ. Luôn giữ ít nhất 2 từ và quá nửa tên. */
export function boBotTu(toks: string[]): string[][][] {
  const n = toks.length
  const bo1 = toks.map((_, i) => toks.filter((_, j) => j !== i))
  const bo2 = toks.flatMap((_, i) =>
    toks.slice(i + 1).map((_, k) => toks.filter((_, j) => j !== i && j !== i + 1 + k)),
  )
  return [...(n >= 3 ? [bo1] : []), ...(n >= 5 ? [bo2] : [])]
}

export const poMaterialsRepo = {
  /**
   * Tìm theo mã / tên / barcode — KHÔNG dính gì tới mẫu đơn.
   *
   * Trước đây lọc theo `po_template` gắn trên vật tư: gỗ mang mẫu "Đơn giản" nên
   * soạn đơn phụ kiện gõ "gỗ" ra trắng tay, người mua tưởng danh mục không có gỗ.
   * Bỏ hẳn (08/08/2026): mẫu đơn là thuộc tính của ĐƠN — chọn ở đầu form, quyết
   * định bộ cột; vật tư nào cũng đặt được ở mẫu nào.
   */
  async search(opts: {
    q?: string
    /** Lọc theo nhóm — danh mục 13k dòng, gõ "hộp" ra hàng trăm kết quả. */
    group?: string
    limit: number
  }): Promise<PoMaterial[]> {
    const base = () => {
      let query = db().from('warehouse_materials').select(COLS).eq('is_active', true)
      if (opts.group) query = query.eq('group_name', opts.group)
      return query
    }

    /*
     * TÌM KHÔNG DẤU (0127): AND từng từ khoá bằng ilike trên cột `search_text`
     * (đã hạ thường + bỏ dấu, gộp mã + tên + barcode + quy cách + nhóm phụ) —
     * "vit 4x15" không dấu, đảo thứ tự từ, đều trúng "Vít 4x15". Trước đây
     * ilike trên cột gốc phân biệt dấu, người gõ vội trắng tay.
     */
    const tokens = searchTokens(opts.q ?? '')
    if (tokens.length === 0) {
      const { data } = await base().order('code', { ascending: true }).limit(opts.limit)
      return hydrate((data as Record<string, unknown>[] | null) ?? [])
    }

    /*
     * BA ĐƯỜNG LỌC SONG SONG rồi gộp — vì một câu `ilike` AND từng từ là KHÔNG
     * ĐỦ (sửa 03/09/2026, người dùng báo: "gõ tên khá sát vẫn không lọc ra,
     * chọn nhóm mới tìm thấy").
     *
     * Gốc lỗi: câu AND đó khớp 471 mã cho "thùng carton", mà cửa sổ lấy về chỉ
     * 50 dòng ĐẦU BẢNG CHỮ CÁI ("BB ..."), nên món người ta vừa gõ gần đúng tên
     * không có mặt để mà xếp hạng. Chọn nhóm làm tập nhỏ lại dưới 50 nên "tự
     * nhiên tìm thấy" — đúng hiện tượng được báo.
     *
     *   1. CẢ CỤM: search_text chứa nguyên chuỗi đã chuẩn hoá — bắt đúng ca gõ
     *      gần hết tên, dù mã đó nằm cuối bảng chữ cái.
     *   2. TỪNG TỪ (AND): đường cũ, cho người gõ thiếu/đảo từ. Cửa sổ rộng hơn.
     *   3. MÃ: gõ mã thì ra ngay, không phải chờ khớp tên.
     *
     * Gộp xong mới xếp hạng (`rankMaterials`) rồi CẮT — và chỉ sau khi cắt mới
     * đi lấy tồn + dòng đơn gần nhất, nên phần đắt tiền vẫn chỉ chạy trên `limit`
     * dòng dù cửa sổ lọc rộng gấp nhiều lần.
     */
    const phrase = normalizeSearch(opts.q ?? '')
      .replace(/[,()*%\\]/g, ' ')
      .trim()
    const WINDOW = Math.max(opts.limit * 8, 200)
    let tokenQuery = base()
    for (const t of tokens) tokenQuery = tokenQuery.ilike('search_text', `%${t}%`)

    const [byPhrase, byTokens, byCode] = await Promise.all([
      phrase.length >= 2
        ? base().ilike('search_text', `%${phrase}%`).order('name').limit(60)
        : null,
      tokenQuery.order('name').limit(WINDOW),
      phrase.includes(' ') ? null : base().ilike('code', `${phrase}%`).limit(10),
    ])

    const seen = new Set<string>()
    const rows: Record<string, unknown>[] = []
    for (const res of [byCode, byPhrase, byTokens]) {
      for (const r of (res?.data as Record<string, unknown>[] | null) ?? []) {
        const id = r.id as string
        if (seen.has(id)) continue
        seen.add(id)
        rows.push(r)
      }
    }

    // Xếp theo ĐỘ KHỚP CHỮ trước (thuần, có test ở material-search-rank.test.ts).
    // Giá mua là tín hiệu "đang dùng" duy nhất có sẵn trong cột — dùng luôn ở
    // bước này; lịch sử lên đơn phải truy vấn nên để bước sau.
    const ranked = rankMaterials(
      opts.q ?? '',
      rows.map((r) => ({ code: r.code as string, name: r.name as string, row: r })),
      (x) => ({ priced: x.row.last_purchase_price != null }),
    ).slice(0, opts.limit)

    const mats = await hydrate(ranked.map((x) => x.row))
    /*
     * Bên trong danh sách đã hợp lệ, nhấc MÃ ĐÃ TỪNG LÊN ĐƠN lên trên (bất cập
     * "rừng mã trùng"): "vít 4x15" ra chục mã na ná, tồn 0 hết, thì tín hiệu tốt
     * nhất là mã người trước đã chọn. Chỉ đảo trong tập đã cắt nên không đẩy
     * được món lạc đề lên đầu.
     */
    const key = (m: PoMaterial) =>
      matchScore(opts.q ?? '', m) * 10 + (m.last_line ? 4 : 0)
    return mats.sort((a, b) => key(b) - key(a))
  },

  /**
   * KHỚP MÃ CHO VÙNG DÁN TỪ EXCEL (0136) — mỗi dòng sổ (tên, mã nếu có) tìm về
   * đúng một vật tư danh mục, hoặc danh sách ứng viên để người soạn chọn.
   *
   * Ba bậc tin cậy, cùng bộ so với dò-trùng khi khai vật tư (material-key):
   *   'code'  — sổ có mã và mã tồn tại: khớp thẳng, khỏi so tên.
   *   'sure'  — sureKey trùng (chỉ lệch dấu câu/khoảng trắng/viết tắt đã bung):
   *             nghĩa không đổi, tự chọn được.
   *   'fuzzy' — ĐỀ CỬ, người soạn phải soát: đúng tên + đúng cỡ mà viết kiểu khác
   *             (`khop-co`), namesAlike (Buri/Bori, đen/đem…), hoặc trùng tên nhưng tờ
   *             có cỡ mà mã không có / khác đơn vị tính.
   * `dungCo` = số mã hợp cả tên lẫn cỡ; từ 2 trở lên thì không tự chọn, chỉ xếp đầu.
   * Không bậc nào trúng → match null + ứng viên top đầu để chọn tay.
   */
  async matchMany(
    items: {
      name: string
      code?: string | null
      spec?: string | null
      unit?: string | null
    }[],
  ): Promise<
    {
      match: PoMaterial | null
      candidates: PoMaterial[]
      confidence: 'code' | 'sure' | 'fuzzy' | null
      dungCo?: number
    }[]
  > {
    // Mã khớp thẳng — một truy vấn cho cả bộ.
    // Sổ dán chỉ có cột "CN1527 | 150000" thì parser xếp mã vào cột TÊN — vẫn
    // phải khớp như mã, không thì dòng đúng mã cũng thành "chưa chắc" bắt chọn tay
    // (rà 05/09/2026). Tra cả bản gõ thường lẫn viết hoa vì `in` phân biệt hoa thường.
    const codeKeyOf = (i: { name: string; code?: string | null }) => {
      const c = i.code?.trim()
      if (c) return c
      const n = i.name.trim()
      return CODE_TOKEN.test(n) ? n : ''
    }
    const codes = [
      ...new Set(
        items.flatMap((i) => {
          const k = codeKeyOf(i)
          return k ? [k, k.toUpperCase()] : []
        }),
      ),
    ]
    const byCode = new Map<string, PoMaterial>()
    if (codes.length > 0) {
      const { data } = await db()
        .from('warehouse_materials')
        .select(COLS)
        .in('code', codes.slice(0, 100))
      const rows = (data as Record<string, unknown>[] | null) ?? []
      const rowIds = rows.map((r) => r.id as string)
      const [onHand, lastLines] = await Promise.all([
        onHandMany(rowIds),
        lastLinesMany(rows),
      ])
      for (const r of rows) {
        const m = toMaterial(
          r,
          onHand.get(r.id as string) ?? null,
          lastLines.get(r.id as string) ?? null,
        )
        byCode.set(m.code, m)
      }
    }

    // Tìm theo tên — đi đúng đường search của ô chọn vật tư (không dấu + xếp
    // hạng mã-đang-dùng). Chạy theo lô 10 để không dội 100 truy vấn cùng lúc.
    const out: {
      match: PoMaterial | null
      candidates: PoMaterial[]
      confidence: 'code' | 'sure' | 'fuzzy' | null
      dungCo?: number
    }[] = new Array(items.length)
    const CHUNK = 10
    for (let start = 0; start < items.length; start += CHUNK) {
      const chunk = items.slice(start, start + CHUNK)
      await Promise.all(
        chunk.map(async (item, j) => {
          const i = start + j
          const ck = codeKeyOf(item)
          const coded = ck ? (byCode.get(ck) ?? byCode.get(ck.toUpperCase())) : undefined
          if (coded) {
            // Đưa chính mã khớp vào candidates: hộp dán vẽ ô chọn từ candidates, rỗng
            // thì ô hiện "bỏ qua" dù dòng đã khớp chắc (rà 05/09/2026).
            out[i] = { match: coded, candidates: [coded], confidence: 'code' }
            return
          }
          const [timTen, dungCo] = await Promise.all([
            this.search({ q: item.name, limit: 6 }),
            this.timTheoCo(item),
          ])
          // Mã đúng cỡ đứng đầu: tìm theo tên không biết cỡ nằm ở cột quy cách.
          const dau = new Set(dungCo.map((c) => c.id))
          const candidates = [...dungCo, ...timTen.filter((c) => !dau.has(c.id))].slice(0, 8) // prettier-ignore
          if (candidates.length === 0) {
            // Tên trên tờ không có nguyên trong danh mục: đưa mã GẦN GIỐNG để người
            // soạn thấy trước khi mở mã mới. Chỉ gợi ý — không tự nhận là khớp.
            const near = await this.gan(item.name)
            const alike = near.find((c) => namesAlike(item.name, c.name))
            out[i] = { match: alike ?? null, candidates: near, confidence: alike ? 'fuzzy' : null } // prettier-ignore
            return
          }
          const key = sureKey(chuanCo(item.name))
          const cungTen =
            key.length >= MIN_KEY_LEN
              ? candidates.filter((c) => sureKey(chuanCo(c.name)) === key)
              : []
          const nhat = deCu(item, dungCo)
          if (cungTen.length > 0) {
            // Cùng tên khác quy cách là hai mặt hàng thật ("Thanh V" 50x50x300 và
            // 50x50x95). Tờ có quy cách thì chọn đúng cỡ; không cỡ nào trùng thì chỉ ĐỀ CỬ.
            const spec = coQuyCach(item.spec)
            const dung = spec
              ? cungTen.find((c) => coQuyCach(c.spec) === spec)
              : cungTen[0]
            const chuaKhai = cungTen.find((c) => !c.spec?.trim())
            // Mã chưa khai cỡ mà tờ có cỡ: chưa chắc là món này, nhường mã đúng cỡ.
            const nhuong = dungCo.length > 0 && !dungCo.some((c) => c.id === chuaKhai?.id)
            const chon = dung ?? (nhuong ? undefined : chuaKhai)
            const chac =
              !!chon && sameUnit(item.unit, chon.unit) && (chon === dung || !traiCo(item.spec, chon)) // prettier-ignore
            const match = chon ?? nhat ?? (dungCo.length ? null : cungTen[0])
            out[i] = { match, candidates, confidence: chac ? 'sure' : match ? 'fuzzy' : null, dungCo: dungCo.length } // prettier-ignore
            return
          }
          const fuzzy =
            nhat ??
            (dungCo.length
              ? null
              : candidates.find(
                  (c) => namesAlike(item.name, c.name) && !traiCo(item.spec, c),
                ))
          out[i] = {
            match: fuzzy ?? null,
            candidates,
            confidence: fuzzy ? 'fuzzy' : null,
            dungCo: dungCo.length,
          }
        }),
      )
    }
    return out
  },

  /** Mã hợp cả tên lẫn cỡ, cỡ ở tên hay ở cột quy cách đều được. Một truy vấn lọc sơ. */
  async timTheoCo(item: {
    name: string
    spec?: string | null
    unit?: string | null
  }): Promise<PoMaterial[]> {
    const mau = mauTimCo(item.name, item.spec)
    if (mau.length === 0) return []
    let q = db().from('warehouse_materials').select(COLS).eq('is_active', true)
    for (const m of mau) q = q.ilike('search_text', m)
    const { data } = await q.order('name').limit(300)
    const rows = (data ?? []) as unknown as {
      name: string
      spec: string | null
      unit: string | null
    }[]
    return hydrate(maDungCo(item, rows).slice(0, 6))
  },

  /**
   * MÃ GẦN GIỐNG khi tìm đủ từ không ra (25/12/2026): bỏ bớt MỘT từ, vẫn trống thì bỏ
   * HAI, mỗi lượt một truy vấn. "Nệm ghế Halli màu tím" → các mã Halli màu khác.
   */
  async gan(name: string, limit = 4): Promise<PoMaterial[]> {
    const toks = searchTokens(name, 7).map((t) => t.replace(/["\\]/g, ''))
    for (const to of boBotTu(toks.filter(Boolean))) {
      const { data } = await db()
        .from('warehouse_materials')
        .select(COLS)
        .eq('is_active', true)
        .or(
          to
            .map((ts) => `and(${ts.map((t) => `search_text.ilike."%${t}%"`).join(',')})`)
            .join(','),
        )
        .limit(60)
      const rows = (data as Record<string, unknown>[] | null) ?? []
      if (rows.length === 0) continue
      const diem = (r: Record<string, unknown>) => {
        const hay = normalizeSearch(`${r.name} ${r.spec ?? ''}`)
        return toks.filter((t) => hay.includes(t)).length
      }
      return hydrate([...rows].sort((a, b) => diem(b) - diem(a)).slice(0, limit))
    }
    return []
  },

  /** Nạp lại đúng các vật tư đang nằm trên dòng (mở form sửa đơn). */
  async byIds(ids: string[]): Promise<PoMaterial[]> {
    if (ids.length === 0) return []
    const { data } = await db()
      .from('warehouse_materials')
      .select(COLS)
      .in('id', ids.slice(0, 200))
    const rows = (data as Record<string, unknown>[] | null) ?? []
    const rowIds = rows.map((r) => r.id as string)
    const [onHand, lastLines] = await Promise.all([
      onHandMany(rowIds),
      lastLinesMany(rows),
    ])
    return rows.map((r) =>
      toMaterial(
        r,
        onHand.get(r.id as string) ?? null, // null = chưa có sổ kho (0127)
        lastLines.get(r.id as string) ?? null,
      ),
    )
  },
}
