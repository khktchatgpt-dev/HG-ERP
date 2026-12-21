import { assertAction } from '@/modules/core/rbac/rbac.service'
import type { User } from '@/modules/core/users/users.repo'
import { filesService } from '@/modules/core/files/files.service'
import {
  productsRepo,
  type ProductPickRow,
} from '@/modules/dept/technical/technical.repo'
import { productionRepo } from '@/modules/dept/production/production.repo'
import { lsxService } from '@/modules/dept/production/lsx.service'
import { lsxLinesRepo } from '@/modules/dept/production/lsx-lines.repo'
import { lsxLinesService } from '@/modules/dept/production/lsx-lines.service'
import { fileImageSrc } from '@/server/file-image'
import { BadRequest, Conflict, NotFound } from '@/server/http'
import { todayVn } from '@/lib/date-vn'
import {
  fixShipYear,
  fold,
  isBlocking,
  lineNote,
  lsxCodeFrom,
  matchLines,
  mode,
  orderCodeOf,
  parentCodes,
  parseSheet,
  type CustomerLite,
  type ParsedSheet,
  type PreviewProduct,
  type SheetLine,
  type TuFileCreated,
  type TuFilePreview,
} from '@/lib/lsx-tu-file'
import { customersRepo } from './sales.repo'
import { ordersRepo } from './orders.repo'
import { ordersService } from './orders.service'
import { readLsxWorkbook, type LsxWorkbook } from './lsx-tu-file.workbook'
import { noiCum } from '@/modules/dept/technical/cum-noi'
import { db } from '@/server/db'
import type { TuFileCreateInput } from './lsx-tu-file.schema'

/**
 * TẠO LỆNH TỪ FILE EXCEL (B1, 15/12/2026 — bản vẽ JB3XxQpmdvofkGMSoeGMmq).
 *
 * Hai nhịp, cùng một hàm đọc (`parseSheet`) và cùng một hàm khớp (`matchLines`):
 *  1. `preview` — đọc file, nhận khách, khớp hồ sơ. KHÔNG ghi gì.
 *  2. `create` — client gửi LẠI file + quyết định của Sale (khách, số lệnh, hồ sơ chọn
 *     tay). Máy chủ đọc lại, khớp lại, rồi đi ĐÚNG đường Sale bấm tay hôm nay: tạo
 *     đơn bán (mỗi PO một đơn, Q3) → phát lệnh nháp → lưu dòng lệnh theo tờ. Không
 *     tự gửi duyệt (Q6). Giá 0, Sale điền ở màn Điền giá (Q5).
 *
 * B3 (16/12/2026) — tờ hàng bù / chi tiết của bộ (`1705778.P1`, `.FIX`): dòng gắn SP
 * GỐC; đơn bán một dòng mỗi chi tiết gắn SP gốc, dòng lệnh KHÔNG mang product_id (giữ
 * mã HG + ảnh gốc) — y như lệnh 03/26-27 LAURA nạp tay 15/12: định mức cả chiếc không
 * được nhân lên chi tiết.
 */

async function assertCan(user: User) {
  await assertAction(user, 'production.lsx.issue')
  await assertAction(user, 'sales.order.manage')
}

async function activeCustomers(): Promise<CustomerLite[]> {
  const { rows } = await customersRepo.list({
    status: 'active',
    sort: 'name',
    page: 1,
    page_size: 1000,
  })
  return rows.map((c) => ({ id: c.id, code: c.code ?? '', name: c.name }))
}

/** Khách theo chữ trên tờ: trùng mã, trùng tên, rồi tên/mã nằm trong chữ đó. */
function guessCustomer(text: string, list: CustomerLite[]): CustomerLite | null {
  const t = fold(text)
  if (!t) return null
  const exact = list.filter((c) => fold(c.code) === t || fold(c.name) === t)
  if (exact.length === 1) return exact[0]
  const inside = list.filter(
    (c) => (c.code && t.includes(fold(c.code))) || t.includes(fold(c.name)),
  )
  return inside.length === 1 ? inside[0] : null
}

/** Hồ sơ của khách (theo id/nhãn) + hồ sơ khớp mã trên tờ ở khách khác. */
async function productsFor(
  customer: CustomerLite | null,
  sheet: ParsedSheet,
): Promise<ProductPickRow[]> {
  const codes = [
    ...new Set([
      ...sheet.lines.map((l) => l.code).filter(Boolean),
      ...parentCodes(sheet.lines).flatMap((p) => [p, `${p}.11`]),
    ]),
  ]
  const [own, byCode] = await Promise.all([
    customer
      ? productsRepo.listPickByCustomer(customer.id, [customer.code, customer.name])
      : Promise.resolve([]),
    productsRepo.listPickByCodes(codes),
  ])
  const seen = new Set(own.map((p) => p.id))
  return [...own, ...byCode.filter((p) => !seen.has(p.id))]
}

function toLite(rows: ProductPickRow[], customer: CustomerLite | null): PreviewProduct[] {
  const labels = customer ? [fold(customer.code), fold(customer.name)] : []
  return rows.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    customer_item_code: p.customer_item_code,
    description_en: p.description_en,
    own:
      !!customer &&
      (p.customer_id === customer.id || labels.includes(fold(p.customer_name ?? ''))),
    image_src: p.image_file_id ? fileImageSrc(p.image_file_id) : null,
    has_image: !!p.image_file_id,
  }))
}

/**
 * B3 Q2 bước 3: mã gốc không ra hồ sơ theo mã khách → mã HG mà lệnh trước đã gắn cho
 * dòng "gốc.xxx". Chỉ nhận khi ra ĐÚNG một hồ sơ của chính khách này. Trả kèm hồ sơ
 * tìm thêm được để danh sách hồ sơ có chúng.
 */
async function learnedFor(
  sheet: ParsedSheet,
  rows: ProductPickRow[],
  customer: CustomerLite | null,
): Promise<{ learned: Record<string, string>; extra: ProductPickRow[] }> {
  const known = new Set(rows.map((p) => fold(p.customer_item_code ?? '')))
  const todo = parentCodes(sheet.lines).filter(
    (p) => !known.has(fold(p)) && !known.has(fold(`${p}.11`)),
  )
  if (!customer || !todo.length) return { learned: {}, extra: [] }
  const codesOf = await Promise.all(todo.map((p) => lsxLinesRepo.productCodesByPartPrefix(p)))
  const byCode = new Map(rows.map((p) => [fold(p.code), p]))
  const missing = [...new Set(codesOf.flat())].filter((c) => !byCode.has(fold(c)))
  const extra = missing.length ? await productsRepo.listPickByCodes(missing) : []
  for (const p of extra) byCode.set(fold(p.code), p)
  const lite = new Map(toLite([...byCode.values()], customer).map((p) => [p.id, p]))
  const learned: Record<string, string> = {}
  todo.forEach((p, i) => {
    const hits = codesOf[i].map((c) => byCode.get(fold(c))).filter((x) => !!x && lite.get(x.id)?.own) // prettier-ignore
    if (hits.length === 1) learned[p] = hits[0]!.id
  })
  return { learned, extra }
}

/** C2: cụm mang mã phần của các hồ sơ đang bày (một lượt đọc). */
async function cumPhanOf(productIds: string[]): Promise<Record<string, Record<string, string>>> {
  if (!productIds.length) return {}
  const { data, error } = await db()
    .from('technical_product_clusters')
    .select('product_id, name, customer_part_code')
    .in('product_id', productIds)
    .not('customer_part_code', 'is', null)
  if (error) throw new Error(error.message)
  const out: Record<string, Record<string, string>> = {}
  for (const c of data ?? []) {
    const m = (out[c.product_id] ??= {})
    m[String(c.customer_part_code).toUpperCase()] = c.name
  }
  return out
}

async function load(buffer: Buffer) {
  let wb: LsxWorkbook
  try {
    wb = await readLsxWorkbook(buffer)
  } catch {
    throw BadRequest('Không đọc được file — file hỏng hoặc không phải .xlsx')
  }
  return { wb, sheet: parseSheet(wb.grid) }
}

export const lsxTuFileService = {
  async preview(
    user: User,
    buffer: Buffer,
    fileName: string,
    customerId?: string | null,
  ): Promise<TuFilePreview> {
    await assertCan(user)
    const [{ wb, sheet }, customers] = await Promise.all([
      load(buffer),
      activeCustomers(),
    ])
    const customer = customerId
      ? (customers.find((c) => c.id === customerId) ?? null)
      : guessCustomer(sheet.head.customer_text, customers)
    const lsxCode = lsxCodeFrom(sheet.head.lsx_text)
    const orderCodes = sheet.groups.map((g, i) =>
      orderCodeOf(g, i, sheet.groups.length, lsxCode),
    )
    const [rows, lsxId, taken] = await Promise.all([
      sheet.fatal ? Promise.resolve([]) : productsFor(customer, sheet),
      lsxCode ? productionRepo.idByCode(lsxCode) : Promise.resolve(null),
      Promise.all(
        orderCodes.map(async (c) => ((await ordersRepo.existsByCode(c)) ? c : '')),
      ),
    ])
    const { learned, extra } = sheet.fatal
      ? { learned: {}, extra: [] }
      : await learnedFor(sheet, rows, customer)
    const all = [...rows, ...extra]
    const cumPhan = parentCodes(sheet.lines).length
      ? await cumPhanOf(all.map((p) => p.id))
      : {}
    return {
      file_name: fileName,
      sheet_name: wb.sheet_name,
      sheet,
      image_rows: [...wb.images.keys()].filter((r) =>
        sheet.lines.some((l) => l.row === r),
      ),
      customer,
      customers,
      lsx_code: lsxCode,
      lsx_taken: lsxId ? { id: lsxId, code: lsxCode } : null,
      orders_taken: taken.filter(Boolean),
      received_date: sheet.head.received_date,
      products: toLite(all, customer),
      learned,
      cum_phan: cumPhan,
    }
  },

  async create(
    user: User,
    buffer: Buffer,
    fileName: string,
    input: TuFileCreateInput,
  ): Promise<TuFileCreated> {
    await assertCan(user)
    const [{ wb, sheet: read }, customers] = await Promise.all([
      load(buffer),
      activeCustomers(),
    ])
    if (read.fatal) throw BadRequest(read.fatal)
    // Q5: "Đổi sang năm sau" chỉ khi Sale bấm — tính lại trên máy chủ từ cùng hàm.
    const received = input.received_date ?? read.head.received_date
    const sheet = input.ship_year_fix
      ? { ...read, lines: fixShipYear(read.lines, received) }
      : read
    const customer = customers.find((c) => c.id === input.customer_id)
    if (!customer) throw NotFound('Khách hàng không tồn tại hoặc đã ngừng giao dịch')
    const full = await customersRepo.findById(customer.id)

    // Khớp LẠI trên máy chủ — client chỉ gửi lựa chọn tay, không gửi kết quả khớp.
    const base = await productsFor(customer, sheet)
    const { learned, extra } = await learnedFor(sheet, base, customer)
    const rows = [...base, ...extra]
    const products = toLite(rows, customer)
    const chosen = Object.fromEntries(
      Object.entries(input.chosen).map(([r, id]) => [Number(r), id]),
    )
    const matches = matchLines(sheet.lines, products, chosen, {
      learned,
      chosenParent: input.chosen_parent,
    })
    const bad = matches.filter(isBlocking)
    if (bad.length)
      throw BadRequest(
        `Còn ${bad.length} dòng chưa khớp hồ sơ SP (hàng ${bad
          .slice(0, 5)
          .map((m) => m.row)
          .join(', ')}${bad.length > 5 ? '…' : ''}) — chọn hồ sơ rồi tạo lại`,
      )
    const productOf = new Map(matches.map((m) => [m.row, m.product_id!]))
    const partRows = new Set(matches.filter((m) => m.parent).map((m) => m.row))
    const pickById = new Map(rows.map((p) => [p.id, p]))

    // Kiểm hết số trước khi ghi cái gì: tạo dở một nửa là đơn mồ côi.
    const lsxCode = input.lsx_code.trim()
    if (await productionRepo.idByCode(lsxCode))
      throw Conflict(`Số lệnh "${lsxCode}" đã có — sửa ô Số lệnh`, 'CODE_TAKEN')
    const orderCodes = sheet.groups.map((g, i) =>
      orderCodeOf(g, i, sheet.groups.length, lsxCode),
    )
    if (new Set(orderCodes).size !== orderCodes.length)
      throw BadRequest(`Tờ có hai nhóm cùng PO (${orderCodes.join(', ')}) — gộp lại trong file`) // prettier-ignore
    const taken = (
      await Promise.all(
        orderCodes.map(async (c) => ((await ordersRepo.existsByCode(c)) ? c : '')),
      )
    ).filter(Boolean)
    if (taken.length)
      throw Conflict(`Đơn bán ${taken.join(', ')} đã có — lệnh này đã được tạo từ file trước đó?`, 'CODE_TAKEN') // prettier-ignore

    // Q4: hồ sơ CHƯA có ảnh nhận ảnh nhúng trong tờ (không đè ảnh đã có). Nuốt lỗi:
    // hỏng khâu ảnh mà ném ra thì Sale tưởng chưa tạo được và bấm lại → lệnh trùng.
    const newImage = new Map<string, string>()
    let imagesFailed = 0
    for (const l of sheet.lines) {
      const pid = productOf.get(l.row)!
      const img = wb.images.get(l.row)
      // Ảnh trên dòng chi tiết là ảnh CHI TIẾT — không gắn làm ảnh hồ sơ SP gốc.
      if (partRows.has(l.row)) continue
      if (!img || newImage.has(pid) || pickById.get(pid)?.image_file_id) continue
      try {
        const fileId = await filesService.uploadFromServer(user, {
          buffer: img.buffer,
          filename: `${pickById.get(pid)?.code ?? 'SP'} (tờ LSX ${lsxCode}).${img.extension}`,
          mime_type: img.mime as Parameters<typeof filesService.uploadFromServer>[1]['mime_type'], // prettier-ignore
          bucket: 'attachments',
          parent: { kind: 'product', id: pid },
          doc_type: 'image',
        })
        await productsRepo.patch(pid, { image_file_id: fileId })
        newImage.set(pid, fileId)
      } catch (e) {
        imagesFailed += 1
        console.error('[lsx-tu-file] gắn ảnh hồ sơ lỗi', pid, e)
      }
    }

    // Mỗi PO một đơn bán (giá 0).
    const src = `Tạo từ file ${fileName} (${todayVn()})`
    const shipOf = (ls: SheetLine[]) =>
      mode(ls.map((l) => l.ship_date).filter((d): d is string => !!d))
    const orderIds: string[] = []
    for (const [gi, g] of sheet.groups.entries()) {
      const ls = sheet.lines.filter((l) => l.group === gi)
      const order = await ordersService.create(user, {
        code: orderCodes[gi],
        customer_id: customer.id,
        currency: full?.default_currency ?? 'USD',
        customer_po_no: g.po || null,
        no_customer_po: !g.po,
        due_date: shipOf(ls),
        note: [g.title, g.buyer && `Khách mua: ${g.buyer}`, `${src}. Đơn giá 0 — điền giá ở màn Điền giá.`] // prettier-ignore
          .filter(Boolean)
          .join(' — '),
        lines: ls.map((l) => ({
          product_id: productOf.get(l.row)!,
          qty: l.qty,
          unit_price: 0,
          ship_date: l.ship_date,
        })),
      })
      orderIds.push(order.id)
    }

    const lsx = await lsxService.issue(user, {
      code: lsxCode,
      order_ids: orderIds,
      ship_date: shipOf(sheet.lines),
      received_date: input.received_date ?? sheet.head.received_date ?? todayVn(),
      note: `${src}.`,
    })

    // Dòng lệnh: nạp từ đơn (seed) rồi ghi đè bằng chữ TRÊN TỜ (Q3) — tên, quy cách,
    // đóng gói, ngày, note. Ghép dòng lệnh ↔ dòng tờ qua dòng đơn bán.
    const [groups, lines, orderLines] = await Promise.all([
      lsxLinesRepo.listGroups(lsx.id),
      lsxLinesRepo.listLines(lsx.id),
      ordersRepo.listLinesByOrders(orderIds),
    ])
    const sheetBySol = new Map<string, SheetLine>()
    for (const [gi, oid] of orderIds.entries()) {
      const ol = orderLines.filter((x) => x.order_id === oid)
      const ls = sheet.lines.filter((l) => l.group === gi)
      ol.forEach((x, i) => ls[i] && sheetBySol.set(x.id, ls[i]))
    }
    const payload = groups.map((grp) => {
      const gi = orderIds.indexOf(grp.sales_order_id ?? '')
      const g = sheet.groups[gi]
      return {
        ...grp,
        title: g?.title || grp.title,
        buyer_name: g?.buyer || grp.buyer_name,
        po_no: g?.po || grp.po_no,
        lines: lines
          .filter((x) => x.group_id === grp.id)
          .map((x) => {
            const s = x.sales_order_line_id ? sheetBySol.get(x.sales_order_line_id) : null
            if (!s) return x
            const p = pickById.get(productOf.get(s.row)!)
            const ownCode = !!s.code && fold(s.code) !== fold(p?.code ?? '')
            const part = partRows.has(s.row)
            return {
              ...x,
              // Chi tiết của bộ: bỏ product_id để không kéo định mức cả chiếc của SP gốc.
              product_id: part ? null : x.product_id,
              product_code: p?.code ?? x.product_code,
              customer_item_code: ownCode ? s.code : x.customer_item_code,
              name_vi: s.name_vi || x.name_vi,
              name_foreign: s.name_foreign || x.name_foreign,
              name_customs: s.name_customs || x.name_customs,
              unit: s.unit || x.unit,
              specs: { ...x.specs, ...s.specs },
              packing: s.packing || x.packing,
              cbm: s.cbm ?? x.cbm,
              ship_date: s.ship_date ?? x.ship_date,
              note: lineNote(s) || x.note,
              image_file_id:
                x.image_file_id ?? newImage.get(p?.id ?? '') ?? p?.image_file_id ?? null,
            }
          }),
      }
    })
    await lsxLinesService.save(user, lsx.id, { groups: payload })

    // C2: chi tiết `gốc.P1` → cụm mang mã phần P1. Nuốt lỗi: lệnh đã tạo xong, dòng
    // chưa nối chỉ là "chờ chia cụm" — lần Kỹ thuật sửa cụm sẽ nối lại.
    let cum: TuFileCreated['cum'] = null
    if (partRows.size)
      try {
        const r = await noiCum({ lsxId: lsx.id })
        cum = { co_cum: r.co_cum, cho: r.cho }
      } catch (e) {
        console.error('[lsx-tu-file] nối cụm lỗi', lsx.id, e)
      }

    return {
      lsx_id: lsx.id,
      lsx_code: lsx.code,
      order_codes: orderCodes,
      lines: sheet.lines.length,
      images_attached: newImage.size,
      images_failed: imagesFailed,
      cum,
    }
  },
}
