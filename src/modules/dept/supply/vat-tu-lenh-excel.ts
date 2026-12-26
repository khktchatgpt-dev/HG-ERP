import ExcelJS from 'exceljs'
import type { HangVeXuat, HangXuat, NgoaiXuat, ToVeXuat, ToXuat } from '@/lib/vat-tu-xuat'
import {
  applyWidths,
  finishTable,
  groupRow,
  headerRow,
  noteRow,
  numberCells,
  numberCols,
  stampWorkbook,
  titleRow,
} from './excel-kit'
import { tenSheet } from './lsx-dinh-muc-excel'

/**
 * VẬT TƯ THEO LỆNH — file Excel theo mẫu file theo dõi của phòng (bản vẽ 7, tính năng 13):
 * sheet "Cả lệnh" rồi MỖI SẢN PHẨM MỘT SHEET, cuối là các mã có đơn mà bảng kê không có.
 *
 * Thuần: nhận các tờ đã dựng bằng `toXuatVtl` — cùng hàm với lưới màn Vật tư và trang in,
 * nên số trong file là số trên màn. Không chạm DB; test dựng file không cần Supabase.
 *
 * Xuất THEO CHẾ ĐỘ XEM (bản rà 8 bước 8, 26/12/2026): địa chỉ mang bộ lọc của màn Vật tư thì
 * file chỉ có ĐÚNG tờ đang xem với đúng những hàng đang bày (`loc` ghi lên đầu sheet); chế
 * độ Hàng về ra sheet "Hàng về" — mỗi vật tư trên mỗi đơn một dòng, gom theo nhà cung cấp.
 *
 * Bảng có dòng nhóm vật tư nên KHÔNG bật lọc tự động (lọc sẽ giấu dòng nhóm) — tờ để đọc,
 * in và gửi; cần lọc thì lọc trên màn. Không có dòng tổng: mỗi vật tư một đơn vị.
 */
export type VatTuLenhExcel = {
  lenh: { code: string; khach: string | null }
  /** "25/12/2026 11:34" — số đặt, số về, tồn kho tính tới lúc này. */
  capNhat: string
  to: ToXuat[]
  ngoai: NgoaiXuat[]
  /** Tên sheet cuối: "Đơn ngoài bảng kê" hoặc "Đơn ngoài định mức". */
  tenNgoai: string
  /** Sheet của chế độ Hàng về — có thì file là danh sách đơn đang chờ hàng. */
  ve?: ToVeXuat | null
  /** Câu mô tả bộ lọc đang áp (xuất theo chế độ xem); trống = bản đủ của cả lệnh. */
  loc?: string
}

const RED = 'FFB42318'
const AMBER = 'FFB45309'
const MUTED = 'FF6B7280'

type Cot = {
  ten: string
  rong: number
  /** Cột số: căn phải, số 0 để trống. */
  so?: boolean
  /** Số chữ số lẻ bày ra. Mặc định 2 như lưới trên màn; định mức 4. */
  le?: number
  /** Cột chữ dài: cho xuống dòng trong ô. */
  dai?: boolean
  giua?: boolean
  o: (h: HangXuat, stt: number) => ExcelJS.CellValue
}

const COT_SP: Cot[] = [
  { ten: 'STT', rong: 5, giua: true, o: (_, i) => i },
  // Vật tư gắn hai, ba mã ("XM-0106 + XM-0107 + XM-0110") xuống dòng trong ô.
  { ten: 'Mã kho', rong: 15, dai: true, o: (h) => h.ma },
  { ten: 'Vật tư', rong: 38, dai: true, o: (h) => h.ten },
  { ten: 'Quy cách', rong: 18, dai: true, o: (h) => h.quyCach },
  { ten: 'ĐVT', rong: 7, giua: true, o: (h) => h.dvt },
  { ten: 'ĐM / sản phẩm', rong: 9, so: true, le: 4, o: (h) => h.dm },
  { ten: 'Cần (sản phẩm này)', rong: 11, so: true, o: (h) => h.canSp },
  { ten: 'Đơn vị đặt', rong: 7, giua: true, o: (h) => h.dvtDat },
  { ten: 'Cần cả lệnh', rong: 11, so: true, o: (h) => h.can },
  { ten: 'Đã đặt', rong: 11, so: true, o: (h) => h.dat },
  { ten: 'Chưa đặt', rong: 11, so: true, o: (h) => h.chuaDat },
  { ten: 'Đã về', rong: 11, so: true, o: (h) => h.ve },
  { ten: 'Chưa về', rong: 11, so: true, o: (h) => h.chuaVe },
  { ten: 'Hẹn về', rong: 17, o: (h) => h.hen },
  { ten: 'Tồn kho', rong: 10, so: true, o: (h) => h.ton },
  { ten: 'Tình trạng', rong: 12, o: (h) => h.ttChu },
  { ten: 'Nhà cung cấp gần nhất', rong: 20, dai: true, o: (h) => h.ncc },
  { ten: 'Người mua', rong: 16, o: (h) => h.nguoiMua },
  { ten: 'Đơn mua', rong: 26, dai: true, o: (h) => h.don },
  { ten: 'Ghi chú', rong: 40, dai: true, o: (h) => h.ghiChu },
]

const COT_LENH: Cot[] = [
  ...COT_SP.slice(0, 4),
  { ten: 'Số SP dùng', rong: 7, so: true, o: (h) => h.soSp },
  { ten: 'ĐVT', rong: 7, giua: true, o: (h) => h.dvtDat },
  { ten: 'Cần', rong: 11, so: true, o: (h) => h.can },
  ...COT_SP.slice(9),
]

/**
 * `numberCells` đặt lại căn lề của ô số (chỉ còn căn phải) — hàng có ô chữ xuống dòng thì
 * số rơi xuống đáy ô. Trả căn giữa theo chiều dọc cho các ô số.
 */
function canGiuaDoc(ws: ExcelJS.Worksheet, cols: number[], from: number, to: number) {
  for (let r = from; r <= to; r++) {
    const row = ws.getRow(r)
    for (const c of cols) {
      const o = row.getCell(c)
      if (typeof o.value === 'number')
        o.alignment = { horizontal: 'right', vertical: 'middle' }
    }
  }
}

function sheetTo(wb: ExcelJS.Workbook, x: VatTuLenhExcel, t: ToXuat, used: Set<string>) {
  const cot = t.laSp ? COT_SP : COT_LENH
  const ws = wb.addWorksheet(tenSheet(t.ten, used))
  applyWidths(
    ws,
    cot.map((c) => c.rong),
  )
  titleRow(
    ws,
    `VẬT TƯ LỆNH ${x.lenh.code}${x.lenh.khach ? ` (${x.lenh.khach})` : ''} — ${t.tenDay.toUpperCase()}`,
  )
  noteRow(
    ws,
    [
      t.phu,
      `${t.n} vật tư`,
      `${t.phaiDat} còn phải đặt`,
      t.chuaMa > 0 ? `${t.chuaMa} chưa gắn mã` : '',
      t.choVe > 0 ? `${t.choVe} chờ hàng về` : '',
      x.loc ? `đang lọc: ${x.loc} (${t.n} / ${t.tong} vật tư)` : '',
    ]
      .filter(Boolean)
      .join(' · '),
  )
  noteRow(
    ws,
    `Số đặt, số về, tồn kho tới ${x.capNhat}. Chưa đặt = Cần − Đã đặt · Chưa về = Đã đặt − Đã về · đơn nháp không tính vào Đã đặt · không cộng dọc vì mỗi vật tư một đơn vị.`,
  )
  const head = headerRow(
    ws,
    cot.map((c) => c.ten),
  )
  const soCot = cot.flatMap((c, i) => (c.so ? [i + 1] : []))
  numberCols(ws, soCot)
  const iChuaDat = cot.findIndex((c) => c.ten === 'Chưa đặt') + 1
  const iHen = cot.findIndex((c) => c.ten === 'Hẹn về') + 1
  const iTt = cot.findIndex((c) => c.ten === 'Tình trạng') + 1
  let stt = 0
  for (const g of t.nhom) {
    groupRow(ws, `${g.ten} — ${g.hang.length} vật tư`, cot.length)
    for (const h of g.hang) {
      stt += 1
      const r = ws.addRow(cot.map((c) => c.o(h, stt)))
      cot.forEach((c, i) => {
        const o = r.getCell(i + 1)
        o.alignment = {
          vertical: 'middle',
          horizontal: c.so ? 'right' : c.giua ? 'center' : 'left',
          wrapText: !!c.dai,
          // Ô chữ ngắn đứng ngay sau cột số (Hẹn về, Tình trạng): thụt một nấc cho khỏi dính số.
          indent: !c.so && !c.giua && !c.dai ? 1 : 0,
        }
      })
      if (!h.ma) r.getCell(2).value = 'chưa gắn'
      if (!h.ma || h.ma.startsWith('≈'))
        r.getCell(2).font = { italic: true, color: { argb: AMBER } }
      if (h.phaiDat) r.getCell(iChuaDat).font = { bold: true, color: { argb: RED } }
      if (h.henTre) r.getCell(iHen).font = { color: { argb: RED } }
      if (h.tt === 'khong_so' || h.tt === 'khong_dat' || h.tt === 'chua_ma')
        r.getCell(iTt).font = { color: { argb: MUTED } }
    }
  }
  if (stt === 0) noteRow(ws, 'Không có vật tư nào.')
  const cuoi = ws.rowCount
  // Số lẻ bày như lưới trên màn: số lượng 2 chữ số, định mức 4 — ô vẫn giữ số gốc.
  for (const le of [2, 4]) {
    const ds = cot.flatMap((c, i) => (c.so && (c.le ?? 2) === le ? [i + 1] : []))
    if (ds.length > 0)
      numberCells(ws, ds, { from: head.number + 1, to: cuoi, digits: le })
  }
  canGiuaDoc(ws, soCot, head.number + 1, cuoi)
  finishTable(ws, { head, lastRow: cuoi, freezeCols: 3, autoFilter: false })
}

type CotVe = {
  ten: string
  rong: number
  so?: boolean
  dai?: boolean
  giua?: boolean
  o: (h: HangVeXuat, stt: number) => ExcelJS.CellValue
}

const COT_VE: CotVe[] = [
  { ten: 'STT', rong: 5, giua: true, o: (_, i) => i },
  { ten: 'Đơn mua', rong: 15, o: (h) => h.don },
  { ten: 'Mã kho', rong: 15, dai: true, o: (h) => h.ma },
  { ten: 'Vật tư', rong: 38, dai: true, o: (h) => h.ten },
  { ten: 'Quy cách', rong: 18, dai: true, o: (h) => h.quyCach },
  { ten: 'ĐVT', rong: 7, giua: true, o: (h) => h.dvt },
  { ten: 'Chưa về', rong: 11, so: true, o: (h) => h.chuaVe },
  { ten: 'Ngày đặt', rong: 11, giua: true, o: (h) => h.ngayDat },
  { ten: 'Hẹn về', rong: 11, giua: true, o: (h) => h.hen || 'chưa hẹn' },
  { ten: 'Trễ (ngày)', rong: 8, so: true, o: (h) => h.tre },
  { ten: 'Người mua', rong: 16, o: (h) => h.nguoiMua },
  { ten: 'Ghi chú mới nhất', rong: 44, dai: true, o: (h) => h.ghiMoi },
]

/** Sheet "Hàng về": mỗi vật tư trên mỗi đơn đã gửi còn chưa về đủ một dòng, gom theo NCC. */
function sheetVe(
  wb: ExcelJS.Workbook,
  x: VatTuLenhExcel,
  t: ToVeXuat,
  used: Set<string>,
) {
  const ws = wb.addWorksheet(tenSheet('Hàng về', used))
  applyWidths(
    ws,
    COT_VE.map((c) => c.rong),
  )
  titleRow(ws, `ĐƠN ĐANG CHỜ HÀNG VỀ — LỆNH ${x.lenh.code} — ${t.tenDay.toUpperCase()}`)
  noteRow(
    ws,
    [
      `${t.n} dòng`,
      `${t.dem.vatTu} vật tư`,
      `${t.dem.don} đơn`,
      t.dem.donTre > 0 ? `${t.dem.donTre} đơn trễ hẹn` : '',
      t.dem.donChuaHen > 0 ? `${t.dem.donChuaHen} đơn chưa ghi hẹn` : '',
      x.loc ? `đang lọc: ${x.loc} (${t.n} / ${t.tong} dòng)` : '',
    ]
      .filter(Boolean)
      .join(' · '),
  )
  noteRow(
    ws,
    `Số đặt, số về tới ${x.capNhat}. Chỉ đơn đã gửi của vật tư có số cần · Chưa về = số đặt của đơn − số đã về · không cộng dọc vì mỗi vật tư một đơn vị.`,
  )
  const head = headerRow(
    ws,
    COT_VE.map((c) => c.ten),
  )
  const soCot = COT_VE.flatMap((c, i) => (c.so ? [i + 1] : []))
  numberCols(ws, soCot)
  const iHen = COT_VE.findIndex((c) => c.ten === 'Hẹn về') + 1
  const iTre = COT_VE.findIndex((c) => c.ten === 'Trễ (ngày)') + 1
  let stt = 0
  for (const g of t.nhom) {
    groupRow(ws, `${g.ncc} — ${g.soDon} đơn, ${g.hang.length} dòng`, COT_VE.length)
    for (const h of g.hang) {
      stt += 1
      const r = ws.addRow(COT_VE.map((c) => c.o(h, stt)))
      COT_VE.forEach((c, i) => {
        r.getCell(i + 1).alignment = {
          vertical: 'middle',
          horizontal: c.so ? 'right' : c.giua ? 'center' : 'left',
          wrapText: !!c.dai,
          indent: !c.so && !c.giua && !c.dai ? 1 : 0,
        }
      })
      if (h.tre != null) {
        r.getCell(iHen).font = { color: { argb: RED } }
        r.getCell(iTre).font = { bold: true, color: { argb: RED } }
      } else if (!h.hen) r.getCell(iHen).font = { italic: true, color: { argb: AMBER } }
    }
  }
  if (stt === 0) noteRow(ws, 'Không có đơn nào đang chờ hàng về.')
  const cuoi = ws.rowCount
  numberCells(ws, [COT_VE.findIndex((c) => c.ten === 'Chưa về') + 1], {
    from: head.number + 1,
    to: cuoi,
    digits: 2,
  })
  numberCells(ws, [iTre], { from: head.number + 1, to: cuoi, digits: 0 })
  canGiuaDoc(ws, soCot, head.number + 1, cuoi)
  finishTable(ws, { head, lastRow: cuoi, freezeCols: 4, autoFilter: false })
}

function sheetNgoai(wb: ExcelJS.Workbook, x: VatTuLenhExcel, used: Set<string>) {
  const ws = wb.addWorksheet(tenSheet(x.tenNgoai, used))
  applyWidths(ws, [13, 42, 7, 11, 11, 11, 10, 30, 30])
  titleRow(ws, `${x.tenNgoai.toUpperCase()} — LỆNH ${x.lenh.code}`)
  noteRow(
    ws,
    `${x.ngoai.length} mã có đơn mua của lệnh mà không dòng nào của các sheet trước chọn. Chỉ để nhìn: sắt thép, sơn, keo đặt theo lệnh chứ không theo từng sản phẩm.`,
  )
  const head = headerRow(ws, [
    'Mã kho',
    'Vật tư',
    'ĐVT',
    'Đã đặt',
    'Đơn nháp',
    'Đã về',
    'Tồn kho',
    'Nhóm',
    'Đơn mua',
  ])
  numberCols(ws, [4, 5, 6, 7])
  for (const n of x.ngoai) {
    const r = ws.addRow([
      n.ma ?? '',
      n.ten,
      n.dvt,
      n.dat,
      n.nhap,
      n.ve,
      n.ton,
      n.nhom,
      n.don,
    ])
    r.eachCell((o, i) => {
      o.alignment = {
        vertical: 'middle',
        horizontal: i >= 4 && i <= 7 ? 'right' : i === 3 ? 'center' : 'left',
        wrapText: i === 2 || i === 9,
      }
    })
  }
  const cuoi = ws.rowCount
  numberCells(ws, [4, 5, 6, 7], { from: head.number + 1, to: cuoi, digits: 2 })
  canGiuaDoc(ws, [4, 5, 6, 7], head.number + 1, cuoi)
  finishTable(ws, { head, lastRow: cuoi, freezeCols: 2 })
}

export async function buildVatTuLenhExcel(x: VatTuLenhExcel): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  stampWorkbook(wb, `Vật tư theo lệnh ${x.lenh.code}`)
  const used = new Set<string>()
  if (x.ve) sheetVe(wb, x, x.ve, used)
  for (const t of x.to) sheetTo(wb, x, t, used)
  if (x.ngoai.length > 0) sheetNgoai(wb, x, used)
  if (wb.worksheets.length === 0) {
    const ws = wb.addWorksheet('Vật tư')
    titleRow(ws, `VẬT TƯ LỆNH ${x.lenh.code}`)
    noteRow(
      ws,
      x.loc != null
        ? `Không có hàng nào khớp thứ đang xem${x.loc ? ` (${x.loc})` : ''}. Bỏ lọc trên màn Vật tư rồi tải lại.`
        : 'Lệnh chưa có bảng kê mua, hồ sơ sản phẩm chưa có định mức vật tư mua, và chưa có đơn mua nào.',
    )
  }
  return Buffer.from(await wb.xlsx.writeBuffer())
}
