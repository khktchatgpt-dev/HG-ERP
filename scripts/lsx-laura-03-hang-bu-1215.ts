/**
 * NẠP LSX 03/26-27 - LAURA — HÀNG BÙ (spare parts) + THÙNG CARTON, 5 PO (15/12/2026).
 *
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/lsx-laura-03-hang-bu-1215.ts           # dò khô
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/lsx-laura-03-hang-bu-1215.ts --apply   # ghi
 *
 * Nguồn: `Downloads/LSX 03.26-27HG-LAURA.xlsx` (150 dòng = 148 chi tiết hàng bù 1.441 sp + 2 dòng
 * thùng carton 600 thùng; nhận 15/12/2026). Chủ dự án chốt 15/12:
 *  · Người lập chị Thanh Phương (sales2), GỬI + DUYỆT luôn (dien@).
 *  · Mỗi dòng hàng bù gắn hồ sơ SP GỐC (mã khách gốc = phần trước dấu chấm của mã chi tiết, khớp
 *    qua hồ sơ SP + dòng lệnh LAURA 01/02); mã/tên/SL/ĐVT/thông số theo ĐÚNG chi tiết trên tờ.
 *    Lệnh KHÔNG được kéo định mức cả chiếc (20 khung ngồi ≠ 20 ghế): đơn bán giữ SP gốc, còn
 *    DÒNG LỆNH bỏ `product_id` (giữ mã HG gốc + ảnh) — `v_lsx_material_status` và ảnh chụp định
 *    mức / bảng chi tiết lúc duyệt chỉ đọc dòng có `product_id`.
 *  · 13 dòng tờ ghi xuất 06/01/2026 (đã qua) → ghi 06/01/2027 như mọi dòng khác.
 *  · SP gốc chưa có hồ sơ → mở hồ sơ gốc (4 mã: ghế Hali Black / Natural, đôn Hali Natural / Black).
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { db } from '@/server/db'
import { usersRepo } from '@/modules/core/users/users.repo'
import { ordersService } from '@/modules/dept/sales/orders.service'
import { lsxService } from '@/modules/dept/production/lsx.service'
import { buildProductCode, nextSerial } from '@/lib/product-code'

const require = createRequire(import.meta.url)
const ExcelJS = require('exceljs')

const APPLY = process.argv.includes('--apply')
const FILE = process.env.LSX_FILE ?? 'C:/Users/HP/Downloads/LSX 03.26-27HG-LAURA.xlsx'
const BACKUP = 'backups/products-prune-1008-2026-10-08T01-33-30.json'
const SALE = 'sales2@hoanggia.de'
const GD = 'dien@hoanggia.de'
const LSX_CODE = '03/26-27 - LAURA'
const SHIP = '2027-01-06'
const RECEIVED = '2026-12-15'
const SRC = 'nạp LSX 03.26-27 HG-LAURA ngày 15/12/2026'

/** Mã khách gốc → mã HG đang có (hồ sơ SP + dòng lệnh LAURA 01/02). */
const ROOT: Record<string, string> = {
  '1705777': 'CH0213HG-IR',
  '1705776': 'CH0212HG-IR',
  '1708430': 'TB0211HG-IR',
  '1708431': 'TB0212HG-IR',
  '1708432': 'CH0210HG-IR',
  '1708433': 'CH0211HG-IR',
  '1708674': 'ST0216HG-IR',
  '1708407': 'TB0215HG-RA',
  '1708409': 'BN0208HG-RA',
  '1708411': 'BN0209HG-RA',
  '1708412': 'ST0214HG-RA',
  '1708413': 'TB0216HG-RA',
  '1708414': 'SL0183HG-RA',
  '1708415': 'ST0215HG-RA',
  '1707685': 'TB0214HG-AL',
  '1707686': 'TB0213HG-AL',
  '1705198': 'ST0213HG-AL',
}
/** Mã gốc chưa có hồ sơ → mở mới. */
const NEW: Record<
  string,
  { type: string; mat: string; name: string; foreign: string; unit: string }
> = {
  '1705778': { type: 'CH', mat: 'IR', name: 'Ghế Hali khung sắt, dây dù màu đen', foreign: 'Hali Rope Chair, Black - HG', unit: 'cái' }, // prettier-ignore
  '1705775': { type: 'CH', mat: 'IR', name: 'Ghế Hali khung sắt, dây dù màu tự nhiên', foreign: 'Hali Rope Chair, Natural - HG', unit: 'cái' }, // prettier-ignore
  '1709725': { type: 'CH', mat: 'XX', name: 'Đôn Hali dây dù màu tự nhiên, nệm màu tự nhiên', foreign: 'Hali Rope Stool, Natural with Natural Cushions', unit: 'cái' }, // prettier-ignore
  '1709726': { type: 'CH', mat: 'XX', name: 'Đôn Hali dây dù màu đen, nệm màu đen', foreign: 'Hali Rope Stool, Black with Black Cushions', unit: 'cái' }, // prettier-ignore
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- dữ liệu PostgREST thô của script một lần
type Row = any

/** Giữ xuống dòng trong ô, gọn khoảng trắng từng dòng. */
function ml(v: unknown): string {
  let s: unknown = v
  if (s && typeof s === 'object') {
    const o = s as Record<string, unknown>
    if (Array.isArray(o.richText))
      s = (o.richText as { text: string }[]).map((x) => x.text).join('') // prettier-ignore
    else if ('result' in o) s = o.result
    else if (s instanceof Date) s = s.toISOString().slice(0, 10)
  }
  return String(s ?? '')
    .split(/\r?\n/)
    .map((x) => x.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
}

type Line = {
  row: number
  stt: number
  code: string
  root: string
  name_foreign: string
  name_vi: string
  name_customs: string
  unit: string
  qty: number
  specs: Record<string, string>
  packing: string
  shipSheet: string
  note: string
}
type Group = { header: string; po: string; poNote: string; lines: Line[] }

async function readSheet() {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(FILE)
  const ws = wb.worksheets[0]
  const t = (a: string) => ml(ws.getCell(a).value)
  const H = 'ABCDEFGHIJKLMNOP'.split('').map((c) => t(`${c}10`))
  const want = ['STT', 'Hình ảnh sp', 'Mã SP', 'Tên tiếng anh', 'Tên tiếng việt', 'Tên khai hải quan (kế toán)', 'ĐVT', 'Số lượng', 'Mây', 'Nệm', 'Sơn', 'Kính', 'Gỗ', 'Đóng gói', 'Thời gian xuất', 'Note'] // prettier-ignore
  if (H.join('|') !== want.join('|')) throw new Error(`tiêu đề cột lạ: ${H.join(' | ')}`)
  const groups: Group[] = []
  let total = NaN
  for (let r = 12; r <= ws.rowCount; r++) {
    const a = t(`A${r}`)
    const b = t(`B${r}`)
    if (/^tổng hàng bù/i.test(b)) {
      total = Number(t(`H${r}`))
      break
    }
    if (!a && /^(HÀNG BÙ|THÙNG CARTON)/i.test(b)) {
      groups.push({ header: b, po: '', poNote: '', lines: [] })
      continue
    }
    if (!a && /^PO#/i.test(b)) {
      const m = /^PO#\s*(\d+)\s*(.*)$/.exec(b)
      if (!m) throw new Error(`B${r}: PO lạ "${b}"`)
      groups.at(-1)!.po = m[1]
      groups.at(-1)!.poNote = m[2].replace(/^\(|\)$/g, '').trim()
      continue
    }
    if (!a) continue
    const code = t(`C${r}`)
    const root = code.split('.')[0]
    const qty = Number(t(`H${r}`))
    if (!(qty > 0)) throw new Error(`H${r}: SL "${t(`H${r}`)}"`)
    const specs: Record<string, string> = {}
    for (const [c, k] of [
      ['I', 'may'],
      ['J', 'nem'],
      ['K', 'son'],
      ['L', 'kinh'],
      ['M', 'go'],
    ] as const)
      // prettier-ignore
      if (t(`${c}${r}`)) specs[k] = t(`${c}${r}`)
    groups.at(-1)!.lines.push({
      row: r,
      stt: Number(a),
      code,
      root,
      name_foreign: t(`D${r}`),
      name_vi: t(`E${r}`),
      name_customs: t(`F${r}`),
      unit: t(`G${r}`).toLowerCase(),
      qty,
      specs,
      packing: t(`N${r}`),
      shipSheet: t(`O${r}`),
      note: t(`P${r}`),
    })
  }
  return { groups, total, head: { order: t('K2'), received: t('K3') } }
}

async function main() {
  const { groups, total, head } = await readSheet()
  const all = groups.flatMap((g) => g.lines)
  const spare = all.filter((l) => l.unit !== 'thùng').reduce((s, l) => s + l.qty, 0)
  console.log(`${head.order} · nhận ${head.received} · ${groups.length} PO · ${all.length} dòng · ${all.reduce((s, l) => s + l.qty, 0)} sp (chi tiết ${spare}, tờ ghi tổng chi tiết ${total})`) // prettier-ignore
  if (spare !== total) throw new Error('tổng chi tiết lệch ô "Tổng hàng bù" của tờ')
  for (const g of groups) {
    if (!g.po) throw new Error(`nhóm "${g.header}" thiếu PO`)
    const stt = g.lines.map((l) => l.stt)
    if (stt.some((s, i) => s !== i + 1)) throw new Error(`PO ${g.po}: STT nhảy`)
    console.log(`  PO ${g.po} · ${g.header}${g.poNote ? ` (${g.poNote})` : ''} · ${g.lines.length} dòng · ${g.lines.reduce((s, l) => s + l.qty, 0)} sp`) // prettier-ignore
  }
  const badDate = all.filter((l) => l.shipSheet !== SHIP)
  console.log(`  ngày xuất ≠ ${SHIP} trên tờ: ${badDate.length} dòng (${[...new Set(badDate.map((l) => l.shipSheet))]}) — STT ${badDate.map((l) => l.stt).join(', ')}`) // prettier-ignore
  if (badDate.some((l) => l.shipSheet !== '2026-01-06'))
    throw new Error('ngày xuất lạ ngoài 06/01/2026')

  const users = await usersRepo.list()
  const sale = users.find((u) => u.email === SALE)
  const gd = users.find((u) => u.email === GD)
  if (!sale || !gd) throw new Error('thiếu tài khoản chị Phương hoặc Giám đốc')
  const { data: cus } = await db().from('sales_customers').select('id').eq('code', 'LAURA').single() // prettier-ignore
  const customerId = (cus as Row).id as string
  const { data: hitL } = await db()
    .from('production_orders')
    .select('id')
    .eq('code', LSX_CODE)
  if (hitL?.length) throw new Error(`${LSX_CODE} đã có — dừng`)
  const { data: hitO } = await db().from('sales_orders').select('code').in('code', groups.map((g) => g.po)) // prettier-ignore
  if (hitO?.length) throw new Error(`đơn đã có: ${hitO.map((x: Row) => x.code)} — dừng`)

  // ── Hồ sơ SP gốc ──────────────────────────────────────────────────────────
  const prods: Row[] = []
  for (let f = 0; ; f += 1000) {
    const { data: p } = await db().from('technical_products').select('id, code, image_file_id, unit').range(f, f + 999) // prettier-ignore
    prods.push(...(p ?? []))
    if ((p ?? []).length < 1000) break
  }
  const backup = JSON.parse(readFileSync(BACKUP, 'utf8'))
  const codesForSerial = [...prods, ...backup.technical_products].map((p: Row) => String(p.code)) // prettier-ignore
  const byRoot = new Map<string, Row>()
  console.log('\n── HỒ SƠ SP GỐC ──')
  for (const root of [...new Set(all.map((l) => l.root))]) {
    const n = all.filter((l) => l.root === root)
    if (ROOT[root]) {
      const p = prods.find((x) => x.code === ROOT[root])
      if (!p) throw new Error(`${ROOT[root]} không còn trên DB`)
      byRoot.set(root, p)
      console.log(`  = ${root} → ${p.code} · ${n.length} dòng${p.image_file_id ? '' : ' · hồ sơ CHƯA có ảnh'}`) // prettier-ignore
    } else if (NEW[root]) {
      const s = NEW[root]
      const serial = nextSerial(codesForSerial, s.type)
      const code = buildProductCode(s.type, serial, s.mat)
      codesForSerial.push(code)
      const p: Row = {
        code,
        serial_no: serial,
        name: s.name,
        name_foreign: s.foreign,
        unit: s.unit,
        customer_name: 'LAURA',
        customer_id: customerId,
        customer_item_code: root,
        product_type: s.type,
        frame_material: s.mat,
        packing: {},
        tech_spec: {},
        bom_status: 'none',
        is_active: true,
        notes: `Mở ${SRC} — SP gốc của ${n.length} dòng hàng bù / thùng carton trên tờ (chưa có hồ sơ). File không có ảnh, định mức chưa có.${s.mat === 'XX' ? ' Vật liệu khung CHƯA xác định — cần Kỹ thuật cấp lại mã khi rõ.' : ''}`, // prettier-ignore
      }
      console.log(`  + ${root} → MỞ MỚI ${code} "${s.name}" · ${n.length} dòng`)
      if (APPLY) {
        const { data: ins, error } = await db().from('technical_products').insert(p).select('id, code, image_file_id, unit').single() // prettier-ignore
        if (error) throw new Error(`${code}: ${error.message}`)
        byRoot.set(root, ins)
      } else byRoot.set(root, { ...p, id: `(mới ${code})` })
    } else throw new Error(`mã gốc ${root} chưa khai cách xử lý`)
  }

  console.log(`\n── 5 ĐƠN → ${LSX_CODE} · xuất ${SHIP} ──`)
  if (!APPLY) {
    console.log(
      '\nDò khô — thêm --apply để ghi (mở 4 hồ sơ, 5 đơn, phát lệnh, gửi + duyệt).',
    )
    return
  }
  const orderIds: string[] = []
  const lineBySol = new Map<string, Line>()
  for (const g of groups) {
    const order = await ordersService.create(sale, {
      code: g.po,
      customer_id: customerId,
      currency: 'USD',
      customer_po_no: g.po,
      due_date: SHIP,
      note: `${g.header}${g.poNote ? ` (${g.poNote})` : ''} — ${head.order}. ${SRC}. Hàng bù: mỗi dòng là CHI TIẾT của SP gốc, đơn giá 0.`, // prettier-ignore
      lines: g.lines.map((l) => ({ product_id: byRoot.get(l.root)!.id, qty: l.qty, unit_price: 0, ship_date: SHIP })), // prettier-ignore
    } as Parameters<typeof ordersService.create>[1])
    orderIds.push(order.id)
    const { data: sol } = await db().from('sales_order_lines').select('id, product_id, qty').eq('order_id', order.id).order('sort_order') // prettier-ignore
    if ((sol ?? []).length !== g.lines.length) throw new Error(`đơn ${g.po}: ${sol?.length} dòng ≠ ${g.lines.length}`) // prettier-ignore
    for (const [i, s] of (sol as Row[]).entries()) {
      const l = g.lines[i]
      if (s.product_id !== byRoot.get(l.root)!.id || Number(s.qty) !== l.qty) throw new Error(`đơn ${g.po} dòng ${i + 1} lệch`) // prettier-ignore
      lineBySol.set(s.id, l)
    }
    console.log(`  ✓ đơn ${order.code} · ${g.lines.length} dòng`)
  }
  const fixed = all.filter((l) => l.shipSheet !== SHIP)
  const lsx = await lsxService.issue(sale, {
    code: LSX_CODE,
    order_ids: orderIds,
    ship_date: SHIP,
    note: `${head.order} — nhận ${head.received}. ${SRC}.\nHàng bù: mỗi dòng là CHI TIẾT (mã khách .P / .FIX), gắn mã HG của SP gốc nhưng KHÔNG tính định mức cả chiếc.\n${fixed.length} dòng tờ ghi xuất 06/01/2026 đã ghi 06/01/2027 như các dòng khác.`, // prettier-ignore
  })
  const { error: er } = await db().from('production_orders').update({ received_date: RECEIVED }).eq('id', lsx.id) // prettier-ignore
  if (er) throw new Error(`ngày nhận: ${er.message}`)

  // Nhóm: tiêu đề theo tờ + ghi chú PI.
  const { data: grs } = await db().from('production_order_groups').select('id, sales_order_id').eq('production_order_id', lsx.id) // prettier-ignore
  for (const gr of grs as Row[]) {
    const gi = orderIds.indexOf(gr.sales_order_id)
    const g = groups[gi]
    const { error } = await db().from('production_order_groups').update({ title: `${g.header} — PO#${g.po}`, po_no: g.po, sort_order: gi, note: g.poNote || null, ship_date: SHIP }).eq('id', gr.id) // prettier-ignore
    if (error) throw new Error(`nhóm ${g.po}: ${error.message}`)
  }
  // Dòng: đúng chi tiết trên tờ; bỏ product_id để không kéo định mức SP gốc.
  const { data: pl } = await db().from('production_order_lines').select('id, sales_order_line_id, product_id, image_file_id').eq('production_order_id', lsx.id) // prettier-ignore
  if ((pl ?? []).length !== all.length) throw new Error(`lệnh có ${pl?.length} dòng ≠ tờ ${all.length}`) // prettier-ignore
  for (const row of pl as Row[]) {
    const l = lineBySol.get(row.sales_order_line_id)
    if (!l) throw new Error(`dòng lệnh ${row.id} không khớp dòng đơn`)
    const p = byRoot.get(l.root)!
    const gi = groups.findIndex((g) => g.lines.includes(l))
    const { error } = await db()
      .from('production_order_lines')
      .update({
        product_id: null,
        product_code: p.code,
        customer_item_code: l.code,
        name_foreign: l.name_foreign || null,
        name_vi: l.name_vi,
        name_customs: l.name_customs || null,
        unit: l.unit,
        qty: l.qty,
        specs: l.specs,
        packing: l.packing || null,
        ship_date: SHIP,
        note: l.note || null,
        image_file_id: row.image_file_id ?? p.image_file_id ?? null,
        sort_order: gi * 1000 + l.stt,
      })
      .eq('id', row.id)
    if (error) throw new Error(`dòng ${l.code}: ${error.message}`)
  }
  console.log(`  ✓ ${LSX_CODE} (nháp) · ${all.length} dòng`)
  await lsxService.submit(sale, lsx.id)
  const after = await lsxService.approve(gd, lsx.id)
  const { count: snap } = await db().from('production_order_boms').select('product_id', { count: 'exact', head: true }).eq('production_order_id', lsx.id) // prettier-ignore
  const { count: comp } = await db().from('production_components').select('id', { count: 'exact', head: true }).eq('production_order_id', lsx.id) // prettier-ignore
  console.log(`  ✓ gửi + duyệt → ${after.status} · ảnh chụp định mức ${snap} dòng · bảng chi tiết ${comp} dòng (phải 0)`) // prettier-ignore
  console.log('\n✓ Xong.')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
