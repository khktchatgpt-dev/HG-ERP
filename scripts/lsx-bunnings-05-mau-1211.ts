/**
 * NẠP LSX MẪU 05/26-27 - BUNNINGS (11/12/2026).
 *
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/lsx-bunnings-05-mau-1211.ts           # dò khô
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/lsx-bunnings-05-mau-1211.ts --apply   # ghi
 *
 * Nguồn: `LSX MẪU-BUNNINGS-SỐ 05-NGÀY 05-12-26 - Điều chỉnh số lượng.xlsx` (9 dòng, 30 sp, giao
 * 05/01/2027, phát hành 05/12/2026, GĐ ký 10/12/2026). Chủ dự án chốt: người lập Nguyễn Võ Nam
 * Việt (người liên hệ trên tờ), số lệnh theo quy ước `05/26-27 - BUNNINGS`, GỬI + DUYỆT luôn.
 *
 * Hồ sơ SP: cả 9 tên trên tờ TRÙNG ĐÚNG 9 hồ sơ đã nạp từ LSX MẪU số 02 (29/08), bị xoá khi rút
 * thư viện 08/10 → KHÔI PHỤC nguyên id + mã từ `backups/products-prune-1008-*.json` (như
 * CH0020HG-AL đợt 15/10), kèm cụm + định mức đang có trong bản sao lưu (chỉ CH0247: 13 cụm, 15
 * dòng). Bù từ tờ: kích thước (tờ ghi D × W × H — đúng quy ước L/D × W × H của công ty), ĐVT,
 * gỗ / sơn / vải → tech_spec, ảnh. Ảnh neo ĐÚNG dòng (lệch 0, đã soi bằng mắt dòng 16 và 19).
 *
 * Luồng app như người bấm: hồ sơ SP + ảnh → `ordersService.create` (Nam Việt) →
 * `lsxService.issue` (nháp, seed dòng từ hồ sơ) → chép thông số / ghi chú của TỜ lên dòng →
 * `submit` (Nam Việt) → `approve` (Giám đốc dien@).
 */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { db } from '@/server/db'
import { usersRepo } from '@/modules/core/users/users.repo'
import { ordersService } from '@/modules/dept/sales/orders.service'
import { lsxService } from '@/modules/dept/production/lsx.service'
import { filesService } from '@/modules/core/files/files.service'

const require = createRequire(import.meta.url)
const ExcelJS = require('exceljs')

const APPLY = process.argv.includes('--apply')
const FILE =
  process.env.LSX_FILE ??
  'C:/Users/HP/Downloads/hà/LSX MẪU-BUNNINGS-SỐ 05-NGÀY 05-12-26 - Điều chỉnh số lượng.xlsx'
const BACKUP = 'backups/products-prune-1008-2026-10-08T01-33-30.json'
const SALE = 'viet@hoanggia.de' // Nguyễn Võ Nam Việt
const GD = 'dien@hoanggia.de'
const LSX_CODE = '05/26-27 - BUNNINGS'
const ORDER_CODE = 'SỐ 05/26 HG-BUN' // cùng khuôn đơn mẫu số 02 ("SỐ 02/26 HG-BUN")
const PO_NO = 'SỐ 05/26 - BUNNINGS'
const SHIP = '2027-01-05'
const RECEIVED = '2026-12-05'
const SRC = 'nạp LSX MẪU Bunnings 05 ngày 11/12/2026'

/** Dòng tờ → mã hồ sơ cũ (khớp tên đúng từng chữ với bản sao lưu). */
const CODE_BY_ROW: Record<number, string> = {
  13: 'CH0247HG-AL', // Ghế Rhone Dining Chair
  14: 'CH0278HG-AL', // Ghế Rhone Timber Chair
  15: 'BN0224HG-AL', // Bank I Rhone
  16: 'BN0225HG-AL', // Bank III Rhone
  17: 'BN0226HG-AL', // Bank II Rhone
  18: 'BN0227HG-AL', // Sofa góc
  19: 'TB0291HG-AL', // Bàn Coffee Rhone Timber
  20: 'TB0292HG-AL', // Bàn Dining Rhone Timber
  21: 'BN0223HG-AL', // Bench Rhone Timber
}

const n = (s: unknown) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim()
const key = (s: string) =>
  n(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- dữ liệu PostgREST thô của script một lần
type Row = any

type Line = {
  row: number
  code: string
  name: string
  dims: [number, number, number]
  specs: Record<string, string> // khoá dòng lệnh: go / son / nem
  unit: string
  qty: number
  ship: string
  note: string
  img: Buffer | null
}

function cellText(v: unknown): string {
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    if (Array.isArray(o.richText))
      return (o.richText as { text: string }[]).map((x) => x.text).join('')
    if ('result' in o) return String(o.result ?? '')
    if (v instanceof Date) return v.toISOString().slice(0, 10)
  }
  return String(v ?? '')
}

async function readSheet(): Promise<{ lines: Line[]; head: Record<string, string> }> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(FILE)
  const ws = wb.worksheets[0]
  const t = (addr: string) => cellText(ws.getCell(addr).value)
  // Tiêu đề cột phải đúng như lúc soi — lệch là tờ khác khuôn, dừng.
  const H = ['E', 'G', 'H', 'L', 'M', 'P', 'Q', 'R'].map((c) => n(t(`${c}12`)))
  const want = ['Kích thước mm', 'Gỗ', 'Sơn', 'Fabric', 'ĐVT', 'Số lượng', 'Ngày yêu cầu giao hàng', 'Ghi Chú'] // prettier-ignore
  if (H.join('|') !== want.join('|')) throw new Error(`tiêu đề cột lạ: ${H.join(' | ')}`)
  for (const c of ['I', 'J', 'K'])
    for (let r = 13; r <= 21; r++)
      if (n(t(`${c}${r}`))) throw new Error(`ô ${c}${r} có chữ — chưa khai cột này`)

  const imgs = new Map<number, Buffer>()
  for (const im of ws.getImages()) {
    const r = im.range.tl.nativeRow + 1
    const buf = wb.getImage(im.imageId).buffer as Buffer
    if (r >= 13 && r <= 21) {
      if (imgs.has(r)) throw new Error(`dòng ${r} có 2 ảnh`)
      imgs.set(r, buf)
    }
  }
  const lines: Line[] = []
  for (let r = 13; r <= 21; r++) {
    const dims = n(t(`E${r}`))
      .split(/\s*x\s*/i)
      .map(Number) as [number, number, number]
    if (dims.length !== 3 || dims.some((x) => !(x > 0)))
      throw new Error(`E${r}: "${t(`E${r}`)}"`)
    const qty = Number(t(`P${r}`))
    if (!(qty > 0)) throw new Error(`P${r}: SL "${t(`P${r}`)}"`)
    const ship = n(t(`Q${r}`))
    if (ship !== SHIP) throw new Error(`Q${r}: hạn ${ship} ≠ ${SHIP}`)
    const specs: Record<string, string> = {}
    if (n(t(`G${r}`))) specs.go = n(t(`G${r}`))
    if (n(t(`H${r}`))) specs.son = n(t(`H${r}`))
    if (n(t(`L${r}`))) specs.nem = n(t(`L${r}`))
    lines.push({
      row: r,
      code: CODE_BY_ROW[r],
      name: n(t(`D${r}`)),
      dims,
      specs,
      unit: n(t(`M${r}`)).toLowerCase(),
      qty,
      ship,
      note: n(t(`R${r}`)),
      img: imgs.get(r) ?? null,
    })
  }
  const head = {
    customer: n(t('D7')),
    so: n(t('P7')),
    issued: n(t('A8')),
    notes: [25, 26, 27].map((r) => n(t(`C${r}`))).join('\n'),
  }
  return { lines, head }
}

/** Khoá dòng lệnh → khoá tech_spec của hồ sơ. */
const TS_KEY: Record<string, string> = { go: 'wood', son: 'paint', nem: 'cushion' }

async function main() {
  const { lines, head } = await readSheet()
  if (head.customer !== 'BUNNINGS') throw new Error(`khách "${head.customer}"`)
  console.log(`${head.so} · ${head.issued} · ${lines.length} dòng · ${lines.reduce((s, l) => s + l.qty, 0)} sp · ảnh ${lines.filter((l) => l.img).length}/${lines.length}`) // prettier-ignore

  const users = await usersRepo.list()
  const sale = users.find((u) => u.email === SALE)
  const gd = users.find((u) => u.email === GD)
  if (!sale || !gd) throw new Error('thiếu tài khoản Nam Việt hoặc Giám đốc')
  console.log(`người lập: ${sale.name} · người duyệt: ${gd.name}`)

  const { data: cus } = await db().from('sales_customers').select('id').eq('code', 'BUNNINGS').single() // prettier-ignore
  const customerId = (cus as Row).id as string
  const { data: hitL } = await db()
    .from('production_orders')
    .select('id')
    .eq('code', LSX_CODE)
  if (hitL?.length) throw new Error(`${LSX_CODE} đã có — dừng`)
  const { data: hitO } = await db()
    .from('sales_orders')
    .select('id')
    .eq('code', ORDER_CODE)
  if (hitO?.length) throw new Error(`đơn ${ORDER_CODE} đã có — dừng`)

  // ── Hồ sơ SP ──────────────────────────────────────────────────────────────
  const backup = JSON.parse(readFileSync(BACKUP, 'utf8'))
  const prods: Row[] = []
  console.log('\n── HỒ SƠ SP (khôi phục) ──')
  for (const l of lines) {
    const bk = backup.technical_products.find((x: Row) => x.code === l.code)
    if (!bk) throw new Error(`backup thiếu ${l.code}`)
    // Tờ 05 sửa chữ so với tờ 02 đúng một chỗ (TB0292: "mê ngồi" → "mặt bàn") — nhận tên của
    // TỜ, miễn bốn chữ đầu (tên hàng) vẫn khớp.
    const head4 = (s: string) => key(n(s).split(' ').slice(0, 4).join(' '))
    if (head4(bk.name) !== head4(l.name))
      throw new Error(`${l.code}: tên "${bk.name}" ≠ tờ "${l.name}"`)
    if (key(bk.name) !== key(l.name))
      console.log(`    · ${l.code} đổi tên theo tờ: "${bk.name}" → "${l.name}"`)
    const { data: now } = await db().from('technical_products').select('id, code').or(`id.eq.${bk.id},code.eq.${bk.code}`) // prettier-ignore
    if (now?.length)
      throw new Error(`${l.code} đang có trên DB (${now.map((x: Row) => x.code)}) — dừng`)
    const clusters = backup.technical_product_clusters.filter(
      (x: Row) => x.product_id === bk.id,
    )
    const parts = backup.technical_product_parts.filter(
      (x: Row) => x.product_id === bk.id,
    )
    const ts = { ...(bk.tech_spec ?? {}) }
    for (const [k, v] of Object.entries(l.specs)) ts[TS_KEY[k]] = v
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- cột sinh tự động + ảnh đã mất theo Storage
    const { search_text, image_file_id, ...rest } = bk
    const p = {
      ...rest,
      name: l.name,
      customer_id: customerId,
      customer_name: 'BUNNINGS',
      length_mm: l.dims[0],
      width_mm: l.dims[1],
      height_mm: l.dims[2],
      unit: l.unit || bk.unit,
      tech_spec: ts,
      is_active: true,
      image_file_id: null,
      notes: `${bk.notes ?? ''}\nKhôi phục ${SRC} từ bản sao lưu rút thư viện 08/10 (dòng ${l.row - 12} của tờ số 05).`.trim(), // prettier-ignore
    }
    console.log(`  ↺ ${l.code} "${bk.name.slice(0, 50)}" · ${l.dims.join('×')} mm · ${p.unit} · ${clusters.length} cụm · ${parts.length} dòng ĐM · ${Object.entries(ts).map(([k, v]) => `${k}=${String(v).slice(0, 25)}`).join('; ')} · ảnh ${l.img ? (l.img.length / 1024).toFixed(0) + ' KB' : 'KHÔNG'}`) // prettier-ignore
    if (APPLY) {
      const { error } = await db().from('technical_products').insert(p)
      if (error) throw new Error(`khôi phục ${l.code}: ${error.message}`)
      if (clusters.length) {
        const { error: e1 } = await db()
          .from('technical_product_clusters')
          .insert(clusters)
        if (e1) throw new Error(`cụm ${l.code}: ${e1.message}`)
      }
      if (parts.length) {
        const { error: e2 } = await db().from('technical_product_parts').insert(parts)
        if (e2) throw new Error(`định mức ${l.code}: ${e2.message}`)
      }
      if (l.img) {
        const fileId = await filesService.uploadFromServer(sale, {
          buffer: l.img,
          filename: `${l.code} Rhone.png`,
          mime_type: 'image/png',
          bucket: 'attachments',
          parent: { kind: 'product', id: bk.id },
          doc_type: 'image',
        })
        const { error: e3 } = await db().from('technical_products').update({ image_file_id: fileId }).eq('id', bk.id) // prettier-ignore
        if (e3) throw new Error(`ảnh ${l.code}: ${e3.message}`)
      }
    }
    prods.push({ ...p, id: bk.id })
  }

  // ── Đơn mẫu + lệnh ────────────────────────────────────────────────────────
  console.log(`\n── ĐƠN ${ORDER_CODE} → ${LSX_CODE} · giao ${SHIP} ──`)
  if (!APPLY) {
    console.log(
      '\nDò khô — thêm --apply để ghi (khôi phục SP, tạo đơn, phát lệnh, gửi + duyệt).',
    )
    return
  }
  const order = await ordersService.create(sale, {
    code: ORDER_CODE,
    customer_id: customerId,
    currency: 'USD',
    customer_po_no: PO_NO,
    due_date: SHIP,
    note: `Đơn hàng MẪU — ${SRC} từ file LSX MẪU-BUNNINGS SỐ 05 (phát hành 05/12/2026, điều chỉnh số lượng). Đơn giá 0.`,
    lines: lines.map((l, i) => ({ product_id: prods[i].id, qty: l.qty, unit_price: 0, ship_date: SHIP })), // prettier-ignore
  } as Parameters<typeof ordersService.create>[1])
  const lsx = await lsxService.issue(sale, {
    code: LSX_CODE,
    order_ids: [order.id],
    ship_date: SHIP,
    note: `LSX MẪU — Bunnings, ${head.so}, phát hành 05/12/2026 (điều chỉnh số lượng). Mẫu để khách ký duyệt đại trà.\n${head.notes}`, // prettier-ignore
  })
  const { error: er } = await db().from('production_orders').update({ received_date: RECEIVED }).eq('id', lsx.id) // prettier-ignore
  if (er) throw new Error(`ngày nhận: ${er.message}`)
  const { data: pl } = await db().from('production_order_lines').select('id, product_id, qty, specs, note').eq('production_order_id', lsx.id).order('sort_order') // prettier-ignore
  if ((pl ?? []).length !== lines.length) throw new Error(`lệnh có ${pl?.length} dòng ≠ tờ ${lines.length}`) // prettier-ignore
  for (const [i, row] of (pl as Row[]).entries()) {
    const l = lines[i]
    if (row.product_id !== prods[i].id || Number(row.qty) !== l.qty) throw new Error(`dòng ${i + 1} lệch tờ`) // prettier-ignore
    const { error } = await db()
      .from('production_order_lines')
      .update({ specs: { ...(row.specs ?? {}), ...l.specs }, note: l.note || row.note })
      .eq('id', row.id)
    if (error) throw new Error(`dòng ${i + 1}: ${error.message}`)
  }
  console.log(`  ✓ ${order.code} + ${lsx.code} (nháp)`)
  await lsxService.submit(sale, lsx.id)
  const after = await lsxService.approve(gd, lsx.id)
  console.log(`  ✓ gửi + duyệt → ${after.status}`)
  console.log('\n✓ Xong.')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
