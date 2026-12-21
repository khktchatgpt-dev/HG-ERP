import ExcelJS from 'exceljs'
import { chenLogoExcel } from '@/server/excel-logo'
import { ngayCo } from '@/lib/gia-cong-thang'
import { sheetName } from './cut-plan-excel'
import type { BaoCaoThang, DongBaoCao } from './gia-cong-thang.service'

/**
 * Excel báo cáo gia công tháng cho Kế toán (B4, bản vẽ FwvnF3ERcwu8R19AUf71qZ).
 * Sheet "Tổng hợp" (mỗi điểm một dòng) + một sheet mỗi điểm CHÉP khuôn giấy chị Loan:
 * còn tháng trước · giao theo ngày · tổng giao (gồm còn tháng trước) · đạt về theo ngày ·
 * tổng đạt · lỗi/trả/chuyển · còn lại · kg. Không tính lại — đổ từ `BaoCaoThang`.
 */

export type CongTy = { name: string; address: string }

const VIEN: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFC8CFDA' } },
  left: { style: 'thin', color: { argb: 'FFC8CFDA' } },
  bottom: { style: 'thin', color: { argb: 'FFC8CFDA' } },
  right: { style: 'thin', color: { argb: 'FFC8CFDA' } },
}
const NEN_DAU: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFD9E1F2' },
}
const NEN_CHAN: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF2F2F2' },
}
const NEN_VANG: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFBF0DC' },
}
const SO = '#,##0;-#,##0;""'
const KG = '#,##0.0;-#,##0.0;""'

const r1 = (v: number) => Math.round(v * 10) / 10
const ngayNgan = (d: string) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`
/** "Còn T10" như giấy — tháng liền trước. */
const conThangTruoc = (thang: string) => {
  const m = Number(thang.slice(5, 7))
  return `Còn T${m === 1 ? 12 : m - 1}`
}

function dauTo(
  wb: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  ct: CongTy,
  tieuDe: string,
  phu: string,
  nCot: number,
): number {
  const den = Math.max(4, Math.min(nCot, 8))
  ws.mergeCells(1, 1, 1, den)
  ws.getCell(1, 1).value = ct.name.toUpperCase()
  ws.getCell(1, 1).font = { bold: true, size: 11 }
  ws.mergeCells(2, 1, 2, den)
  ws.getCell(2, 1).value = ct.address ? `Đ/C: ${ct.address}` : ''
  ws.getCell(2, 1).font = { size: 10 }
  ws.getRow(1).height = 18
  ws.getRow(2).height = 18
  chenLogoExcel(wb, ws, {
    dong: 1,
    soDong: 2,
    oThut: [ws.getCell(1, 1), ws.getCell(2, 1)],
    denCot: den,
    caoToiDa: 40,
  })
  ws.mergeCells(4, 1, 4, nCot)
  const t = ws.getCell(4, 1)
  t.value = tieuDe
  t.font = { bold: true, size: 14 }
  t.alignment = { horizontal: 'center' }
  ws.mergeCells(5, 1, 5, nCot)
  const p = ws.getCell(5, 1)
  p.value = phu
  p.font = { italic: true, size: 10, color: { argb: 'FF5D6675' } }
  p.alignment = { horizontal: 'center' }
  return 7
}

function oDau(c: ExcelJS.Cell, v: string) {
  c.value = v
  c.font = { bold: true }
  c.fill = NEN_DAU
  c.border = VIEN
  c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
}

function oSo(c: ExcelJS.Cell, v: number | string | null, fmt = SO) {
  c.value = v
  c.border = VIEN
  if (typeof v === 'number') c.numFmt = fmt
  else if (v === '?') c.alignment = { horizontal: 'right' }
}

/** Gom theo điểm, giữ thứ tự payload (đã sắp theo tên điểm). */
function theoDiem(rows: DongBaoCao[]): { ten: string; rows: DongBaoCao[] }[] {
  const m = new Map<string, { ten: string; rows: DongBaoCao[] }>()
  for (const r of rows) {
    const g = m.get(r.diem_id) ?? { ten: r.diem, rows: [] }
    g.rows.push(r)
    m.set(r.diem_id, g)
  }
  return [...m.values()]
}

const kgDat = (r: DongBaoCao) => (r.kg == null ? 0 : r1(r.dat * r.kg))
const kgLoi = (r: DongBaoCao) => (r.kg == null ? 0 : r1(r.loi_ve * r.kg))

function sheetTongHop(
  wb: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  p: BaoCaoThang,
  ct: CongTy,
) {
  const cot = [
    ['STT', 5],
    ['Điểm gia công', 26],
    ['Khoản', 7],
    ['Còn đầu tháng', 11],
    ['Giao trong tháng', 11],
    ['Đạt về', 10],
    ['Lỗi về', 9],
    ['Trả nguyên', 10],
    ['Chuyển đi', 10],
    ['Còn cuối tháng', 11],
    ['Kg đạt', 12],
    ['Kg lỗi', 10],
    ['Khoản thiếu kg', 10],
  ] as const
  cot.forEach(([, w], i) => (ws.getColumn(i + 1).width = w))
  let r = dauTo(
    wb,
    ws,
    ct,
    `BÁO CÁO GIA CÔNG NGOÀI — THÁNG ${p.chu_thang}`,
    `Xuất ngày ${p.today.split('-').reverse().join('/')} · số lượng theo phiếu gia công trên ERP; tiền công Kế toán tính theo đơn gia công`,
    cot.length,
  )
  cot.forEach(([t], i) => oDau(ws.getCell(r, i + 1), t))
  ws.getRow(r).height = 30
  const dau = r
  let tKgDat = 0
  let tKgLoi = 0
  let tThieu = 0
  theoDiem(p.rows).forEach((g, i) => {
    r++
    const s = (f: (x: DongBaoCao) => number) => g.rows.reduce((a, x) => a + f(x), 0)
    const thieu = g.rows.filter((x) => x.kg == null).length
    const kd = r1(s(kgDat))
    const kl = r1(s(kgLoi))
    tKgDat += kd
    tKgLoi += kl
    tThieu += thieu
    const v: (number | string)[] = [
      i + 1,
      g.ten,
      g.rows.length,
      s((x) => x.con_dau),
      s((x) => x.giao),
      s((x) => x.dat),
      s((x) => x.loi_ve),
      s((x) => x.tra_nguyen),
      s((x) => x.chuyen_di),
      s((x) => x.con_cuoi),
      kd,
      kl,
      thieu,
    ]
    v.forEach((x, j) => {
      const c = ws.getCell(r, j + 1)
      if (j === 1) {
        c.value = x
        c.border = VIEN
      } else oSo(c, x, j === 10 || j === 11 ? KG : SO)
    })
    ws.getCell(r, 10).font = { bold: true }
    if (thieu) ws.getCell(r, 13).fill = NEN_VANG
  })
  r++
  ws.mergeCells(r, 1, r, 10)
  const ch = ws.getCell(r, 1)
  ch.value = `Cộng ${theoDiem(p.rows).length} điểm · kg cộng được; số cái KHÔNG cộng dọc (chi tiết / cụm / bộ khác đơn vị)`
  for (let j = 1; j <= cot.length; j++) {
    const c = ws.getCell(r, j)
    c.fill = NEN_CHAN
    c.border = VIEN
    c.font = { bold: true }
  }
  oSo(ws.getCell(r, 11), r1(tKgDat), KG)
  oSo(ws.getCell(r, 12), r1(tKgLoi), KG)
  oSo(ws.getCell(r, 13), tThieu)
  for (const j of [11, 12, 13]) {
    ws.getCell(r, j).fill = NEN_CHAN
    ws.getCell(r, j).font = { bold: true }
  }
  r += 2
  ws.getCell(r, 1).value =
    'Còn cuối = Còn đầu + Giao − Đạt về − Lỗi về − Trả nguyên − Chuyển đi. Kg = số × định mức kg của chi tiết / cụm / SP (thiếu định mức thì không tính, đếm ở cột cuối).'
  ws.getCell(r, 1).font = { italic: true, size: 10, color: { argb: 'FF5D6675' } }
  ws.views = [{ state: 'frozen', ySplit: dau }]
}

function sheetDiem(
  wb: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  p: BaoCaoThang,
  ct: CongTy,
  ten: string,
  rows: DongBaoCao[],
) {
  const ngGiao = ngayCo(rows, 'giao_ngay')
  const ngDat = ngayCo(rows, 'dat_ngay')
  const truoc = [
    'STT',
    'Chi tiết / cụm',
    'Tên SP',
    'LSX / Mã SP',
    'Khoảng',
    'ĐM kg',
    conThangTruoc(p.thang),
  ]
  const w0 = [5, 24, 26, 22, 14, 8, 9]
  const cGiao = truoc.length + 1
  const cTongGiao = cGiao + ngGiao.length
  const cDat = cTongGiao + 1
  const cTongDat = cDat + ngDat.length
  const cLtc = cTongDat + 1
  const cCon = cLtc + 1
  const cKg = cCon + 1
  const cGhi = cKg + 1
  w0.forEach((w, i) => (ws.getColumn(i + 1).width = w))
  for (let c = cGiao; c < cGhi; c++) ws.getColumn(c).width = 9
  ws.getColumn(cTongGiao).width = 11
  ws.getColumn(cTongDat).width = 10
  ws.getColumn(cLtc).width = 12
  ws.getColumn(cKg).width = 11
  ws.getColumn(cGhi).width = 48

  let r = dauTo(
    wb,
    ws,
    ct,
    `BÁO CÁO GIA CÔNG ${ten.toUpperCase()} — THÁNG ${p.chu_thang}`,
    `Xuất ngày ${p.today.split('-').reverse().join('/')} · mỗi ngày có phiếu một cột`,
    cGhi,
  )
  const r0 = r
  const r1d = r + 1
  const gop = (c: number, t: string) => {
    ws.mergeCells(r0, c, r1d, c)
    oDau(ws.getCell(r0, c), t)
  }
  truoc.forEach((t, i) => gop(i + 1, t))
  const nhom = (tu: number, ngs: string[], t: string) => {
    if (!ngs.length) return
    if (ngs.length > 1) ws.mergeCells(r0, tu, r0, tu + ngs.length - 1)
    oDau(ws.getCell(r0, tu), t)
    ngs.forEach((d, i) => {
      oDau(ws.getCell(r1d, tu + i), ngayNgan(d))
      ws.getCell(r1d, tu + i).font = { bold: false }
    })
  }
  nhom(cGiao, ngGiao, 'Ngày giao')
  gop(cTongGiao, `Tổng giao (gồm ${conThangTruoc(p.thang)})`)
  nhom(cDat, ngDat, 'Ngày đạt về')
  gop(cTongDat, 'Tổng đạt')
  gop(cLtc, 'Lỗi · trả · chuyển')
  gop(cCon, 'Còn lại')
  gop(cKg, 'Kg đạt')
  gop(cGhi, 'Ghi chú')
  ws.getRow(r0).height = 22
  ws.getRow(r1d).height = 30
  r = r1d

  rows.forEach((x, i) => {
    r++
    const ten = x.cluster_name ?? 'Cả SP'
    const vals: [number, unknown][] = [
      [1, i + 1],
      [2, ten],
      [3, x.product_name],
      [4, `${x.lsx_code} / ${x.product_code}`],
      [5, x.khoang],
      [6, x.kg ?? '?'],
      [7, x.con_dau],
    ]
    for (const [c, v] of vals) {
      const o = ws.getCell(r, c)
      if (c === 6) oSo(o, v as number | string, '0.00#')
      else if (c === 1 || c === 7) oSo(o, v as number)
      else {
        o.value = v as string
        o.border = VIEN
      }
    }
    ngGiao.forEach((d, j) => oSo(ws.getCell(r, cGiao + j), x.giao_ngay[d] ?? null))
    oSo(ws.getCell(r, cTongGiao), x.con_dau + x.giao)
    ngDat.forEach((d, j) => oSo(ws.getCell(r, cDat + j), x.dat_ngay[d] ?? null))
    oSo(ws.getCell(r, cTongDat), x.dat)
    oSo(ws.getCell(r, cLtc), x.loi_ve + x.tra_nguyen + x.chuyen_di)
    oSo(ws.getCell(r, cCon), x.con_cuoi)
    ws.getCell(r, cCon).font = { bold: true }
    oSo(ws.getCell(r, cKg), x.kg == null ? '?' : kgDat(x), KG)
    const g = ws.getCell(r, cGhi)
    g.value = [...x.ghi_chu, ...(x.kg == null ? ['thiếu kg định mức'] : [])].join(' · ')
    g.border = VIEN
    g.alignment = { wrapText: true, vertical: 'top' }
    if (x.kg == null) for (let c = 1; c <= cGhi; c++) ws.getCell(r, c).fill = NEN_VANG
  })

  // Chân: B4-4 — số cái chỉ cộng khi mọi dòng cùng đơn vị; kg luôn cộng.
  r++
  const cungDv = new Set(rows.map((x) => x.don_vi)).size === 1
  ws.mergeCells(r, 1, r, 6)
  ws.getCell(r, 1).value = cungDv
    ? `Cộng (${rows[0]?.don_vi ?? ''})`
    : 'Cộng — khác đơn vị (cụm / bộ…) nên KHÔNG cộng số cái, chỉ cộng kg'
  const cong = (c: number, f: (x: DongBaoCao) => number) =>
    oSo(ws.getCell(r, c), cungDv ? rows.reduce((a, x) => a + f(x), 0) : null)
  cong(7, (x) => x.con_dau)
  ngGiao.forEach((d, j) => cong(cGiao + j, (x) => x.giao_ngay[d] ?? 0))
  cong(cTongGiao, (x) => x.con_dau + x.giao)
  ngDat.forEach((d, j) => cong(cDat + j, (x) => x.dat_ngay[d] ?? 0))
  cong(cTongDat, (x) => x.dat)
  cong(cLtc, (x) => x.loi_ve + x.tra_nguyen + x.chuyen_di)
  cong(cCon, (x) => x.con_cuoi)
  oSo(ws.getCell(r, cKg), r1(rows.reduce((a, x) => a + kgDat(x), 0)), KG)
  const thieu = rows.filter((x) => x.kg == null).length
  ws.getCell(r, cGhi).value = thieu ? `Kg không gồm ${thieu} khoản thiếu định mức` : ''
  for (let c = 1; c <= cGhi; c++) {
    const o = ws.getCell(r, c)
    o.fill = NEN_CHAN
    o.border = VIEN
    o.font = { bold: true }
  }
  ws.views = [{ state: 'frozen', ySplit: r1d, xSplit: 2 }]
}

export async function buildGiaCongThangExcel(
  p: BaoCaoThang,
  ct: CongTy,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'HG-ERP'
  const used = new Set<string>()
  sheetTongHop(wb, wb.addWorksheet(sheetName('Tổng hợp', used)), p, ct)
  for (const g of theoDiem(p.rows))
    sheetDiem(wb, wb.addWorksheet(sheetName(g.ten, used)), p, ct, g.ten, g.rows)
  return Buffer.from(await wb.xlsx.writeBuffer())
}
