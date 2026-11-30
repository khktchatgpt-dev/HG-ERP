/**
 * NẠP TỒN MỐC 30/11/2026 TỪ SỔ EXCEL CỦA KHO (29/11/2026, chủ dự án chốt mốc).
 *
 * Kho ghi nhập / xuất trên hai file Excel ("VT thường dùng 2026", "VT đơn hàng
 * 2026", mỗi tháng một sheet) — ERP không có phiếu xuất nào từ 03/10. Không dựng
 * lại phiếu theo ngày; chốt tồn MỘT mốc bằng một đợt kiểm kê:
 *
 *   · sổ đóng băng tại 30/11/2026 23:59:59 (giờ VN) — `bookQtyAt`, cùng RPC đợt
 *     kiểm kê thường dùng;
 *   · số đếm = "Tồn cuối kỳ" của sheet `11.26`, đọc LẠI từ file Kho mỗi lần chạy
 *     (chạy với bản đã chốt cuối ngày 30/11, không phải bản đang có lúc soát);
 *   · chênh ghi N4 / X5 như `apDung` của `stocktakes.service`, phiếu KK có ngày
 *     chứng từ 30/11 nên Nhập–xuất–tồn T11 ra đúng tồn cuối của Excel. Phiếu ghi
 *     SAU mốc (tháng 12) giữ nguyên vì chênh là DELTA so với sổ đóng băng.
 *
 * Mã ERP của từng dòng Excel lấy từ bảng soát `tmp-xem/khop-ten-ton-kho-1129.xlsx`
 * (cột "MÃ CHỐT" Kho điền; sheet 2 "HT có tồn, file không có" cột "Số thực tế").
 * Dòng không có mã chốt bị BỎ QUA và liệt kê — cấp mã mới rồi chạy đợt sau.
 *
 * Mặc định CHẠY THỬ (không ghi). Ghi thật:
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/kho-nap-ton-3011.ts \
 *     --map tmp-xem/khop-ten-ton-kho-1129.xlsx \
 *     --excel "<…>/VT thường dùng 2026.xlsx" --excel "<…>/VT đơn hàng 2026.xlsx" \
 *     [--them tmp-xem/tao-ma-moi-134-ket-qua.xlsx --them tmp-xem/tao-ma-moi-163-ket-qua.xlsx \
 *      --them tmp-xem/ma-dung-co-san-1130.xlsx] \
 *     --actor <email trưởng kho> [--ghi]
 *
 * SAU KHI GHI: đừng ghi lùi phiếu nhập/xuất có ngày ≤ 30/11 cho các mã đã nạp
 * (sẽ cộng trùng) — chốt kỳ T11 ở Kho để máy chặn ghi lùi.
 */
import ExcelJS from 'exceljs'
import { mkdirSync } from 'node:fs'
import { basename } from 'node:path'
import { db } from '@/server/db'
import { usersRepo } from '@/modules/core/users/users.repo'
import { bookQtyAt, stocktakesRepo } from '@/modules/dept/warehouse/stocktakes.repo'
import {
  docsRepo,
  insertMovements,
  warehousesRepo,
} from '@/modules/dept/warehouse/stock.repo'

const SHEET = '11.26'
/**
 * Mốc = ngày của sổ Excel đem nạp (mặc định 30/11). `--moc 2026-11-29` khi nạp bản
 * Kho lưu tối 29/11: sổ ERP đóng băng 29/11 23:59:59 +07, phiếu ngày 29/11 — phiếu ERP
 * ghi từ 30/11 nằm SAU mốc nên giữ nguyên, không bị số Excel ghi đè.
 */
const MOC = (process.argv.includes('--moc') ? process.argv[process.argv.indexOf('--moc') + 1] : '') || '2026-11-30'
if (!/^2026-11-(29|30)$/.test(MOC)) throw new Error(`--moc chỉ nhận 2026-11-29 hoặc 2026-11-30, nhận "${MOC}"`)
const FREEZE_AT = `${MOC}T16:59:59.000Z` // 23:59:59 +07 của ngày mốc
const DOC_DATE = MOC
const EPS = 1e-9
const OUT = 'tmp-xem/kho-nap-ton-3011-chay-thu.xlsx'

// ---------- tham số ----------
const argv = process.argv.slice(2)
const lay = (k: string) =>
  argv.flatMap((a, i) => (a === k && argv[i + 1] ? [argv[i + 1]] : []))
const mapFile = lay('--map')[0] ?? 'tmp-xem/khop-ten-ton-kho-1129.xlsx'
/**
 * Bảng mã BỔ SUNG (30/11, lượt 2): sheet "Mã mới" cột File · Tên trong Excel Kho
 * · MÃ — kết quả tạo mã (`kho-tao-ma-moi-*.ts`) và mã có sẵn chọn cho dòng "chưa
 * có mã" của bảng soát. Dòng có ở đây thì lấy mã này thay cho ô MÃ CHỐT trống.
 */
const themFiles = lay('--them')
/**
 * Bảng mã ĐỔI (30/11): cùng khuôn "Mã mới", nhưng THẮNG cả MÃ CHỐT lẫn --them. Dùng
 * khi dòng Excel là cùng hàng với một mã ĐƠN MUA đang có tồn ERP (hàng nhập qua phiếu
 * nhập, chưa xuất): nạp số Excel vào chính mã đó, không thì tồn bị đếm hai lần.
 */
const doiFiles = lay('--doi')
/**
 * Số ĐẾM cho mã đơn mua mà sổ Excel không theo dõi (30/11): sheet "Không có trong
 * Excel" của `tmp-xem/doi-chieu-ton-don-mua-1130.xlsx` — cột 3 Mã, cột 12 SỐ THỰC TẾ.
 * Ô trống = không đưa mã đó vào đợt (giữ tồn ERP).
 */
const demFiles = lay('--dem')
const excels = lay('--excel')
const actorEmail = lay('--actor')[0]
const GHI = argv.includes('--ghi')
if (excels.length === 0) throw new Error('Thiếu --excel <file sổ Kho> (một hoặc hai lần)')
if (GHI && !actorEmail)
  throw new Error('Ghi thật cần --actor <email> (người đứng tên đợt)')

// ---------- tiện ích ----------
const val = (c: ExcelJS.Cell): unknown => {
  const x = c.value as unknown
  if (x && typeof x === 'object') {
    const o = x as { result?: unknown; richText?: { text: string }[]; text?: string }
    return o.result ?? o.richText?.map((t) => t.text).join('') ?? o.text ?? null
  }
  return x
}
const txt = (c: ExcelJS.Cell) => String(val(c) ?? '').trim()
/**
 * Ô trống / công thức chưa có kết quả lưu sẵn → NaN (thành vướng), KHÔNG phải 0:
 * file lưu bằng công cụ không tính công thức thì exceljs đọc ra `result` rỗng, và
 * coi đó là 0 là xoá tồn của mã im lặng. Làm tròn 4 lẻ: Excel lưu 74.1 thành
 * 74.10000000000001.
 */
const num = (c: ExcelJS.Cell) => {
  const v = val(c)
  if (v == null || v === '') return NaN
  const n = Number(v)
  return Number.isFinite(n) ? Math.round(n * 10_000) / 10_000 : NaN
}
const khoaTen = (s: string) =>
  s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim()
const fold = (s: string | null | undefined) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .trim()
/** ĐVT để so: cái / con / chiếc / viên / mũi / sợi / dây / cây / pcs cùng là đếm TỪNG CHIẾC (sổ Kho ghi "con", "dây" curoa, "mũi" khoan; mã ghi "Cái", "Sợi"). Kg, bộ, đôi, mét… thì phải quy đổi. */
const donViDem = (s: string | null | undefined) => {
  const f = fold(s)
  return ['cai', 'con', 'chiec', 'vien', 'mui', 'soi', 'day', 'cay', 'pcs'].includes(f) ? 'cai' : f
}
/** "VT thường dùng 2026.xlsx" → "Thường dùng" (cùng nhãn cột File của bảng soát). */
const nhanFile = (p: string) =>
  fold(basename(p)).includes('thuong dung') ? 'Thường dùng' : 'Đơn hàng'

type DongExcel = { file: string; ten: string; dvt: string; ton: number; dong: number }

async function docSoKho(path: string): Promise<DongExcel[]> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(path)
  const ws = wb.getWorksheet(SHEET)
  if (!ws) throw new Error(`${basename(path)}: không có sheet "${SHEET}"`)
  let cTon = 0
  ws.getRow(2).eachCell((c, i) => {
    if (txt(c).startsWith('Tồn cuối')) cTon = i
  })
  if (!cTon) throw new Error(`${basename(path)}: không thấy cột "Tồn cuối kỳ" ở hàng 2`)
  const out: DongExcel[] = []
  for (let r = 4; r <= ws.rowCount; r++) {
    const row = ws.getRow(r)
    const ten = txt(row.getCell(2))
    if (!ten) continue
    out.push({
      file: nhanFile(path),
      ten,
      dvt: txt(row.getCell(3)),
      ton: num(row.getCell(cTon)),
      dong: r,
    })
  }
  return out
}

async function main() {
  // ① sổ Kho
  const soKho = (await Promise.all(excels.map(docSoKho))).flat()
  const theoTen = new Map<string, DongExcel[]>()
  for (const d of soKho) {
    const k = `${d.file}|${khoaTen(d.ten)}`
    theoTen.set(k, [...(theoTen.get(k) ?? []), d])
  }

  // ② bảng soát
  const wbMap = new ExcelJS.Workbook()
  await wbMap.xlsx.readFile(mapFile)
  const s1 = wbMap.worksheets.find((w) => w.name.startsWith('Khớp tên'))
  const s2 = wbMap.worksheets.find((w) => w.name.startsWith('HT có tồn'))
  if (!s1 || !s2) throw new Error('Bảng soát thiếu sheet "Khớp tên" / "HT có tồn"')

  const vuong: string[] = []
  /**
   * Tên lặp trong sổ Kho mà chỉ MỘT dòng có số (dòng kia công thức chưa tính, Tồn ĐK 0 —
   * Kho chép dòng thừa): lấy dòng có số, ghi cảnh báo. Hai dòng cùng có số thì vẫn vướng.
   */
  const canhBao: string[] = []
  const tonGop = (dong: DongExcel[], ten: string) => {
    const co = dong.filter((d) => Number.isFinite(d.ton))
    if (dong.length > 1 && co.length === 1) {
      canhBao.push(`${ten}: ${dong.length} dòng trùng tên, chỉ hàng ${co[0].dong} có số → lấy ${co[0].ton}`)
      return co[0].ton
    }
    return dong.reduce((a, d) => a + d.ton, 0)
  }
  const them = new Map<string, string>()
  for (const f of themFiles) {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.readFile(f)
    const ws = wb.getWorksheet('Mã mới')
    if (!ws) throw new Error(`${basename(f)}: không có sheet "Mã mới"`)
    ws.eachRow((row, i) => {
      // Giữ nguyên chữ hoa/thường: danh mục có mã chữ thường ("PU chất cứng").
      const ma = txt(row.getCell(4))
      if (i === 1 || !ma) return
      const k = `${txt(row.getCell(2))}|${khoaTen(txt(row.getCell(3)))}`
      if (them.has(k) && them.get(k) !== ma)
        vuong.push(
          `${basename(f)}: "${txt(row.getCell(3))}" mang hai mã ${them.get(k)} / ${ma}`,
        )
      them.set(k, ma)
    })
  }
  const doi = new Map<string, string>()
  /** Cột 11 "Hệ số quy đổi" của bảng đổi: Excel đếm BỘ, mã tính KG (keo AE3000 1 bộ = 10/20 kg). */
  const heSo = new Map<string, number>()
  for (const f of doiFiles) {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.readFile(f)
    const ws = wb.getWorksheet('Mã mới')
    if (!ws) throw new Error(`${basename(f)}: không có sheet "Mã mới"`)
    ws.eachRow((row, i) => {
      const ma = txt(row.getCell(4))
      if (i === 1 || !ma) return
      const k = `${txt(row.getCell(2))}|${khoaTen(txt(row.getCell(3)))}`
      doi.set(k, ma)
      const he = Number(val(row.getCell(11)))
      if (Number.isFinite(he) && he > 0 && he !== 1) heSo.set(k, he)
    })
  }
  const doiMa: { ten: string; cu: string; moi: string }[] = []
  for (const [k, ma] of doi) {
    const cu = them.get(k)
    if (cu && cu !== ma) doiMa.push({ ten: k, cu, moi: ma })
    them.set(k, ma)
  }
  type Phan = { ma: string; qty: number; nguon: string; dvtExcel: string | null }
  const phan: Phan[] = []
  const boQua: { file: string; ten: string; ton: number }[] = []
  for (let r = 2; r <= s1.rowCount; r++) {
    const row = s1.getRow(r)
    const file = txt(row.getCell(2))
    const ten = txt(row.getCell(3))
    if (!ten) continue
    const maChot = txt(row.getCell(12)).toUpperCase()
    const maThem = them.get(`${file}|${khoaTen(ten)}`)
    const maDoi = doi.get(`${file}|${khoaTen(ten)}`)
    if (maDoi && maChot && maChot.toUpperCase() !== maDoi.toUpperCase())
      doiMa.push({ ten: `${file}|${ten}`, cu: maChot, moi: maDoi })
    if (!maDoi && maChot && maThem && maChot !== maThem)
      vuong.push(`"${ten}" (${file}): MÃ CHỐT ${maChot} khác mã bổ sung ${maThem}`)
    const ma = maDoi || maChot || maThem || ''
    const dong = theoTen.get(`${file}|${khoaTen(ten)}`)
    if (!dong) {
      vuong.push(
        `Bảng soát dòng ${r}: "${ten}" (${file}) không còn trong sổ Kho sheet ${SHEET}`,
      )
      continue
    }
    const ton = tonGop(dong, `${file}: ${ten}`)
    // Dòng chưa có mã chốt không vào lượt này — vướng của nó để lượt sau.
    if (ma && dong.filter((d) => Number.isFinite(d.ton)).length > 1)
      vuong.push(`"${ten}" (${file}) có ${dong.length} dòng trùng tên trong sổ Kho (hàng ${dong.map((d) => d.dong).join(', ')}) — gộp hay tách?`) // prettier-ignore
    if (ma && (!Number.isFinite(ton) || ton < 0))
      vuong.push(`"${ten}" (${file}): tồn cuối không hợp lệ (${ton})`)
    if (!ma) {
      boQua.push({ file, ten, ton })
      continue
    }
    const he = heSo.get(`${file}|${khoaTen(ten)}`)
    phan.push(
      he
        ? { ma, qty: Math.round(ton * he * 10_000) / 10_000, nguon: `${file}: ${ten} (${ton} ${dong[0].dvt} × ${he})`, dvtExcel: null }
        : { ma, qty: ton, nguon: `${file}: ${ten}`, dvtExcel: dong[0].dvt },
    )
  }
  // Dòng sổ Kho có tồn > 0 mà bảng soát chưa có (thêm sau ngày soát) → phải soát lại.
  const daSoat = new Set<string>()
  for (let r = 2; r <= s1.rowCount; r++) {
    const row = s1.getRow(r)
    daSoat.add(`${txt(row.getCell(2))}|${khoaTen(txt(row.getCell(3)))}`)
  }
  // Dòng bảng mã bổ sung mà bảng soát không có (vd "Áo công nhân" lọt bảng soát).
  for (const [k, ma] of them) {
    if (daSoat.has(k)) continue
    daSoat.add(k)
    const dong = theoTen.get(k)
    if (!dong) {
      vuong.push(`Bảng mã bổ sung: "${k}" không còn trong sổ Kho sheet ${SHEET}`)
      continue
    }
    if (dong.filter((d) => Number.isFinite(d.ton)).length > 1)
      vuong.push(`"${k}" có ${dong.length} dòng trùng tên trong sổ Kho`)
    const ton = tonGop(dong, k.replace('|', ': '))
    if (!Number.isFinite(ton) || ton < 0)
      vuong.push(`"${k}": tồn cuối không hợp lệ (${ton})`)
    const he = heSo.get(k)
    phan.push(
      he
        ? { ma, qty: Math.round(ton * he * 10_000) / 10_000, nguon: `${k.replace('|', ': ')} (${ton} ${dong[0].dvt} × ${he})`, dvtExcel: null }
        : { ma, qty: ton, nguon: k.replace('|', ': '), dvtExcel: dong[0].dvt },
    )
  }
  const moi = soKho.filter(
    (d) => d.ton > EPS && !daSoat.has(`${d.file}|${khoaTen(d.ten)}`),
  )

  for (let r = 2; r <= s2.rowCount; r++) {
    const row = s2.getRow(r)
    const ma = txt(row.getCell(1)).toUpperCase()
    const raw = txt(row.getCell(6))
    if (!ma || raw === '') continue
    const qty = Number(raw.replace(',', '.'))
    if (!Number.isFinite(qty) || qty < 0) {
      vuong.push(`Sheet "HT có tồn" ${ma}: số thực tế "${raw}" không hợp lệ`)
      continue
    }
    phan.push({ ma, qty, nguon: 'Kho đếm (không có trong sổ Excel)', dvtExcel: null })
  }

  for (const f of demFiles) {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.readFile(f)
    const ws = wb.getWorksheet('Không có trong Excel')
    if (!ws) throw new Error(`${basename(f)}: không có sheet "Không có trong Excel"`)
    ws.eachRow((row, i) => {
      const ma = txt(row.getCell(3))
      const raw = txt(row.getCell(12))
      if (i === 1 || !ma || raw === '') return
      const qty = Number(raw.replace(',', '.'))
      if (!Number.isFinite(qty) || qty < 0)
        return void vuong.push(`${basename(f)} ${ma}: số thực tế "${raw}" không hợp lệ`)
      phan.push({ ma, qty, nguon: 'Đếm thực tế (mã đơn mua, sổ Excel không có)', dvtExcel: null })
    })
  }

  // ③ mã ERP
  const maCan = [...new Set(phan.map((p) => p.ma))]
  const vt = new Map<string, { id: string; code: string; name: string; unit: string | null; is_active: boolean }>() // prettier-ignore
  for (let i = 0; i < maCan.length; i += 300) {
    const { data, error } = await db()
      .from('warehouse_materials')
      .select('id, code, name, unit, is_active')
      .in('code', maCan.slice(i, i + 300))
    if (error) throw new Error(error.message)
    for (const m of data ?? []) vt.set(m.code.toUpperCase(), m as never)
  }

  type Dong = {
    id: string
    code: string
    name: string
    unit: string | null
    dem: number
    nguon: string[]
  }
  const gop = new Map<string, Dong>()
  for (const p of phan) {
    const m = vt.get(p.ma.toUpperCase())
    if (!m) {
      vuong.push(`Mã chốt ${p.ma} (${p.nguon}) không có trên ERP`)
      continue
    }
    if (!m.is_active) vuong.push(`Mã ${p.ma} đã ngừng dùng (${p.nguon})`)
    // Excel để trống ĐVT: mã mới đã được đặt ĐVT tay lúc tạo (vd "Cái") — không có gì để so.
    if (p.dvtExcel && donViDem(p.dvtExcel) !== donViDem(m.unit))
      vuong.push(`Lệch ĐVT ${p.ma}: Excel "${p.dvtExcel}" ↔ ERP "${m.unit}" (${p.nguon}) — quy đổi trước khi nạp`) // prettier-ignore
    const g = gop.get(m.id) ?? {
      id: m.id,
      code: m.code,
      name: m.name,
      unit: m.unit,
      dem: 0,
      nguon: [],
    }
    g.dem += p.qty
    g.nguon.push(p.nguon)
    gop.set(m.id, g)
  }
  for (const g of gop.values())
    if (g.nguon.length > 1 && g.nguon.some((n) => n.startsWith('Kho đếm') || n.startsWith('Đếm thực tế')))
      vuong.push(
        `Mã ${g.code} vừa có trong sổ Excel vừa ghi ở sheet "HT có tồn" — chọn một`,
      )

  // ④ sổ tại mốc
  const dong = [...gop.values()]
  /*
    Nạp nhiều đợt (mã cấp sau) là bình thường, nhưng một mã nạp HAI lần thì cộng
    trùng: phiếu của đợt trước ghi lúc chạy (sau mốc), nên sổ đóng băng 30/11 không
    thấy nó và chênh lại tính từ đầu.
  */
  const { data: dotTruoc, error: eDot } = await db()
    .from('warehouse_stocktakes')
    .select('id, code')
    .eq('freeze_at', FREEZE_AT)
    .eq('status', 'approved')
  if (eDot) throw new Error(eDot.message)
  if (dotTruoc?.length) {
    const ids = new Set(dong.map((d) => d.id))
    const { data: daNap, error: eNap } = await db()
      .from('warehouse_stocktake_lines')
      .select('material_id')
      .in(
        'stocktake_id',
        dotTruoc.map((d) => d.id),
      )
    if (eNap) throw new Error(eNap.message)
    for (const l of daNap ?? [])
      if (ids.has(l.material_id)) {
        const d = gop.get(l.material_id)!
        vuong.push(`Mã ${d.code} đã nạp ở đợt mốc 30/11 trước (${dotTruoc.map((x) => x.code).join(', ')}) — bỏ khỏi lần này`) // prettier-ignore
      }
  }
  const book = await bookQtyAt(
    FREEZE_AT,
    dong.map((d) => d.id),
  )
  const kq = dong
    .map((d) => {
      const so = book.get(d.id) ?? 0
      return { ...d, so, chenh: d.dem - so }
    })
    .sort((a, b) => Math.abs(b.chenh) - Math.abs(a.chenh))
  const tang = kq.filter((x) => x.chenh > EPS)
  const giam = kq.filter((x) => x.chenh < -EPS)

  // ⑤ báo cáo chạy thử
  mkdirSync('tmp-xem', { recursive: true })
  const out = new ExcelJS.Workbook()
  const a = out.addWorksheet('Sẽ ghi', { views: [{ state: 'frozen', ySplit: 1 }] })
  a.columns = [
    { header: 'Mã', width: 12 },
    { header: 'Tên ERP', width: 44 },
    { header: 'ĐVT', width: 8 },
    { header: 'Sổ ERP 30/11', width: 13 },
    { header: 'Tồn Excel 30/11', width: 14 },
    { header: 'Chênh', width: 11 },
    { header: 'Nguồn', width: 50 },
  ]
  for (const x of kq)
    a.addRow([x.code, x.name, x.unit, x.so, x.dem, x.chenh, x.nguon.join(' + ')])
  a.getRow(1).font = { bold: true }
  const b = out.addWorksheet('Vướng')
  b.addRow(['Việc phải gỡ trước khi ghi thật']).font = { bold: true }
  for (const v of vuong) b.addRow([v])
  b.getColumn(1).width = 120
  const c = out.addWorksheet('Bỏ qua (chưa có mã)')
  c.addRow(['File', 'Tên trong sổ Kho', 'Tồn 30/11']).font = { bold: true }
  for (const x of boQua) c.addRow([x.file, x.ten, x.ton])
  for (const x of moi)
    c.addRow([x.file, `${x.ten}  (MỚI — chưa có trong bảng soát)`, x.ton])
  c.getColumn(2).width = 60
  await out.xlsx.writeFile(OUT)

  console.log(
    `Sổ Kho: ${soKho.length} dòng (${soKho.filter((d) => d.ton > EPS).length} có tồn)`,
  )
  console.log(`Sẽ nạp: ${kq.length} mã · tăng ${tang.length} · giảm ${giam.length} · không đổi ${kq.length - tang.length - giam.length}`) // prettier-ignore
  console.log(`Bỏ qua: ${boQua.length} dòng chưa có mã chốt · ${moi.length} dòng có tồn mới xuất hiện sau ngày soát`) // prettier-ignore
  if (doiMa.length) {
    console.log(`Đổi mã sang mã đơn mua: ${doiMa.length} dòng`)
    for (const d of doiMa) console.log(`  · ${d.ten}: ${d.cu} → ${d.moi} (mã cũ ${d.cu} không còn dòng Excel nào — kiểm tồn ERP của nó)`)
  }
  for (const c of canhBao) console.log(`Cảnh báo: ${c}`)
  console.log(`Vướng: ${vuong.length}`)
  for (const v of vuong.slice(0, 15)) console.log('  · ' + v)
  console.log(`Báo cáo: ${OUT}`)

  if (!GHI) {
    console.log('\nCHẠY THỬ — chưa ghi gì. Thêm --ghi để ghi thật.')
    return
  }
  if (vuong.length > 0) throw new Error(`Còn ${vuong.length} vướng — gỡ hết rồi mới ghi`)
  if (Date.now() <= Date.parse(FREEZE_AT)) throw new Error(`Chưa qua mốc ${MOC} 23:59 — chờ sổ Kho chốt cuối ngày`) // prettier-ignore

  // ⑥ ghi thật — cùng các bước `stocktakesService.capNhatNhanh` + `apDung`, mốc 30/11.
  const actor = await usersRepo.findByEmail(actorEmail!)
  if (!actor) throw new Error(`Không có tài khoản ${actorEmail}`)
  const note = 'Tồn đầu kỳ theo sổ Excel của Kho, mốc 30/11/2026 (nạp bằng script)'
  const code = await docsRepo.nextCode('KK')
  const take = await stocktakesRepo.insert({
    code,
    scope_kind: 'list',
    scope_ref: {
      material_ids: kq.map((x) => x.id),
      nhanh: true,
      ly_do_chung: 'giao_kho',
      xuat_bu: {},
    },
    scope_count: kq.length,
    blind_count: false,
    assigned_to: actor.id,
    note,
    created_by: actor.id,
  })
  await stocktakesRepo.insertLines(
    kq.map((x) => ({
      stocktake_id: take.id,
      material_id: x.id,
      system_qty: x.so,
      book_qty_frozen: x.so,
      counted_qty: x.dem,
      diff: x.chenh,
      counted_by: actor.id,
      counted_at: FREEZE_AT,
      note: x.nguon.join(' + ').slice(0, 300),
    })),
  )
  await stocktakesRepo.patch(take.id, { status: 'review', freeze_at: FREEZE_AT })

  const [docCode, warehouseId] = await Promise.all([
    docsRepo.nextCode('KK'),
    warehousesRepo.mainId(),
  ])
  const doc = await docsRepo.insert({
    code: docCode,
    kind: 'stocktake',
    reason: `Cập nhật số thực tế ${take.code}`,
    note,
    doc_date: DOC_DATE,
    created_by: actor.id,
  })
  const adj = kq.filter((x) => Math.abs(x.chenh) > EPS)
  for (let i = 0; i < adj.length; i += 500) {
    await insertMovements(
      adj.slice(i, i + 500).map((x) => ({
        material_id: x.id,
        direction: x.chenh > 0 ? ('in' as const) : ('out' as const),
        qty: Math.abs(x.chenh),
        ref_type: 'adjust',
        reason_code: x.chenh > 0 ? 'N4' : 'X5',
        note: `Đợt ${take.code}: đếm ${x.dem}, sổ chốt ${x.so}`,
        created_by: actor.id,
        doc_id: doc.id,
        warehouse_id: warehouseId,
      })),
    )
  }
  await stocktakesRepo.attachDoc(take.id, doc.id)
  await stocktakesRepo.patch(take.id, {
    status: 'approved',
    doc_id: doc.id,
    approved_by: actor.id,
    approved_at: new Date().toISOString(),
  })
  console.log(
    `\nĐÃ GHI: đợt ${take.code}, phiếu ${doc.code} (ngày ${DOC_DATE}), ${adj.length} dòng chênh.`,
  )
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
