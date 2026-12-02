import ExcelJS from 'exceljs'
import {
  MONEY_FMT,
  NUM_FMT,
  NUM_FMT_LE,
  applyWidths,
  dateCell,
  finishTable,
  headerRow,
  noteRow,
  stampWorkbook,
  titleRow,
} from './excel-kit'

/**
 * SỔ LỆNH CUNG ỨNG — file Excel cho người quản lý bên Cung ứng (03/12/2026): mỗi
 * lệnh MỘT dòng để lọc / sắp xếp, kèm hai sheet đi sâu (đơn mua theo lệnh, sản
 * phẩm + thông số theo lệnh). Đi cùng nút "Xuất Sổ lệnh" của danh sách lệnh nên
 * xuất ĐÚNG các lệnh đang hiện trên màn.
 *
 * Thuần: nhận dữ liệu đã tính (số "sẽ trễ", việc cần làm… do service dựng bằng
 * đúng hàm của màn), không chạm DB — test dựng file không cần Supabase.
 *
 * TRÌNH BÀY (dựng lại 03/12/2026 sau khi bản đầu bị chê "cẩu thả"): mọi ô căn
 * giữa theo chiều dọc và dùng CHUNG một kiểu (trước đó cột xuống dòng thì căn
 * trên, cột khác căn dưới → hàng lệch nhau); số 0 hiện trống; dải nhóm cột phía
 * trên tiêu đề; mức rủi ro / quá hẹn / sẽ trễ có màu; sheet đơn mua + sản phẩm
 * tô nền xen kẽ THEO LỆNH để mắt thấy ranh giới; chiều cao hàng tính theo độ dài
 * chữ; có dòng tổng ở sheet Lệnh.
 */
export type SoLenhLenh = {
  code: string
  customer_name: string
  order_codes: string[]
  ship_date: string | null
  materials_due_at: string | null
  /** Số ngày tới mốc vật tư (âm = quá). null = chưa có mốc. */
  con_ngay: number | null
  container: string | null
  /** Khoá mức rủi ro của bảng họp: stop · warn · watch · inflight · ready. */
  muc_level?: string
  muc: string
  vuong_gi: string
  cam_bong: string
  so_sp: number
  tong_sp: string
  so_don: number
  chua_gui: number
  dang_mo: number
  qua_hen: number
  se_tre: number
  dong_xong: number
  dong_tong: number
  phu_trach: string[]
  tien_vnd: number
  tien_khac: string
}

export type SoLenhDon = {
  lsx: string
  code: string
  supplier: string
  doc_no: string
  status: string
  ordered_at: string | null
  expected_at: string | null
  hen: string
  dong_xong: number
  dong_tong: number
  assignee: string
  amount: number
  currency: string
  viec: string
  mua_chung: boolean
}

/** Một dòng vật tư của một đơn mua (đúng thứ tự trên đơn). */
export type SoLenhDong = {
  lsx: string
  po: string
  supplier: string
  stt: number
  ma_vt: string
  ten: string
  quy_cach: string
  dvt: string
  sl_dat: number
  sl_ve: number
  con_thieu: number
  don_gia: number
  thanh_tien: number
  currency: string
  tinh_trang: string
  ghi_chu: string
}

export type SoLenhSp = {
  lsx: string
  code: string
  name: string
  qty: number
  unit: string
  son: string
  go: string
  kinh: string
  nem: string
  may: string
}

export type SoLenhData = {
  today: string
  nguoiLap: string
  /** Mô tả bộ lọc đã dùng — ghi lên đầu file để người đọc biết nó là "cắt" nào. */
  boLoc: string
  lenh: SoLenhLenh[]
  don: SoLenhDon[]
  sp: SoLenhSp[]
  /** Từng dòng vật tư của từng đơn — sheet "Chi tiết đơn mua". */
  dong?: SoLenhDong[]
}

const fmtD = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

const LINE = 'FFD9DEEA'
const BAND_A = 'FFDDE3F5'
const BAND_B = 'FFC9D3EE'
const ZEBRA = 'FFF6F8FD'
const TOTAL = 'FFE8ECF8'

const TONE: Record<string, { fill: string; font: string }> = {
  stop: { fill: 'FFFDE2E2', font: 'FFB91C1C' },
  warn: { fill: 'FFFEF3C7', font: 'FF92400E' },
  watch: { fill: 'FFFEFCE8', font: 'FF854D0E' },
  inflight: { fill: 'FFE0EAFF', font: 'FF1D4ED8' },
  ready: { fill: 'FFDCFCE7', font: 'FF166534' },
}
const RED = 'FFB91C1C'
const AMBER = 'FF92400E'
const GREEN = 'FF166534'

type Kind = 'text' | 'wrap' | 'center' | 'num' | 'money' | 'qty' | 'date'

/**
 * Định dạng MỘT lần cho cả vùng dữ liệu, theo từng cột. Làm theo từng ô (không đặt
 * theo cột) để không đè lên ô tiêu đề / dòng tổng — xem bẫy ở excel-kit.
 */
function styleBody(
  ws: ExcelJS.Worksheet,
  from: number,
  to: number,
  kinds: Kind[],
  widths: number[],
  zebra: (r: number) => boolean,
): void {
  for (let r = from; r <= to; r++) {
    const row = ws.getRow(r)
    let lines = 1
    kinds.forEach((k, i) => {
      const c = row.getCell(i + 1)
      const v = c.value
      const horizontal =
        k === 'num' || k === 'money' || k === 'qty'
          ? 'right'
          : k === 'center' || k === 'date'
            ? 'center'
            : 'left'
      c.alignment = { vertical: 'middle', horizontal, wrapText: k === 'wrap' }
      c.font = { size: 10, ...(c.font ?? {}) }
      if (k === 'date') c.numFmt = 'dd/mm/yyyy'
      else if (k === 'num') c.numFmt = NUM_FMT
      else if (k === 'money') c.numFmt = MONEY_FMT
      else if (k === 'qty' && typeof v === 'number')
        c.numFmt = Number.isInteger(v) ? NUM_FMT : NUM_FMT_LE
      if (k === 'wrap' && typeof v === 'string' && v) {
        const w = Math.max(6, (widths[i] ?? 14) - 1)
        lines = Math.max(
          lines,
          v.split('\n').reduce((s, p) => s + Math.max(1, Math.ceil(p.length / w)), 0),
        )
      }
      if (zebra(r))
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ZEBRA } }
      c.border = {
        top: { style: 'hair', color: { argb: LINE } },
        left: { style: 'hair', color: { argb: LINE } },
        right: { style: 'hair', color: { argb: LINE } },
        bottom: { style: 'thin', color: { argb: LINE } },
      }
    })
    row.height = Math.max(20, Math.min(15 * lines + 5, 120))
  }
}

function color(c: ExcelJS.Cell, argb: string, bold = true) {
  c.font = { size: 10, bold, color: { argb } }
}

export async function buildSoLenhExcel(data: SoLenhData): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  stampWorkbook(wb, 'Sổ lệnh Cung ứng')

  // ── Sheet 1: LỆNH (mỗi lệnh một dòng) ─────────────────────────────────
  const s1 = wb.addWorksheet('Lệnh', { properties: { tabColor: { argb: 'FF2743C4' } } })
  const W1 = [
    5, 16, 24, 18, 12, 12, 9, 20, 40, 14, 7, 18, 16, 9, 9, 9, 9, 9, 9, 9, 26, 16, 18,
  ]
  const K1: Kind[] = [
    'center',
    'text',
    'wrap',
    'wrap',
    'date',
    'date',
    'num',
    'center',
    'wrap',
    'text',
    'num',
    'wrap',
    'wrap',
    'num',
    'num',
    'num',
    'num',
    'num',
    'num',
    'num',
    'wrap',
    'money',
    'wrap',
  ]
  const t1 = titleRow(s1, 'SỔ LỆNH SẢN XUẤT — CUNG ỨNG', 16)
  t1.height = 28
  t1.getCell(1).alignment = { vertical: 'middle' }
  const n1 = noteRow(
    s1,
    `Ngày lập ${fmtD(data.today)} · ${data.nguoiLap} · ${data.lenh.length} lệnh · Bộ lọc: ${data.boLoc}`,
  )
  n1.height = 18
  s1.addRow([])

  // Dải nhóm cột phía trên tiêu đề.
  const bands: [number, number, string][] = [
    [1, 4, 'LỆNH & KHÁCH'],
    [5, 7, 'THỜI HẠN'],
    [8, 10, 'RỦI RO'],
    [11, 13, 'SẢN PHẨM'],
    [14, 20, 'ĐƠN MUA'],
    [21, 23, 'PHỤ TRÁCH & TIỀN'],
  ]
  const band = s1.addRow([])
  band.height = 20
  bands.forEach(([a, b, t], i) => {
    s1.mergeCells(band.number, a, band.number, b)
    const c = band.getCell(a)
    c.value = t
    for (let x = a; x <= b; x++) {
      const cx = band.getCell(x)
      cx.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: i % 2 === 0 ? BAND_A : BAND_B },
      }
      cx.border = { left: { style: 'thin', color: { argb: 'FFFFFFFF' } } }
    }
    c.font = { bold: true, size: 9, color: { argb: 'FF3B4A7A' } }
    c.alignment = { vertical: 'middle', horizontal: 'center' }
  })

  const h1 = headerRow(s1, [
    'STT',
    'Lệnh',
    'Khách hàng',
    'Đơn hàng khách',
    'Ngày giao khách',
    'Mốc vật tư',
    'Còn (ngày)',
    'Mức rủi ro',
    'Vướng gì',
    'Bộ phận cầm bóng',
    'Số SP',
    'Tổng SL',
    'Container',
    'Số đơn mua',
    'Chưa gửi NCC',
    'Đang mở',
    'Quá hẹn',
    'Sẽ trễ',
    'Dòng đã về',
    'Dòng tổng',
    'Người phụ trách đơn',
    'Tiền hàng (VND)',
    'Tiền ngoại tệ',
  ])
  const first1 = h1.number + 1
  data.lenh.forEach((l, i) => {
    s1.addRow([
      i + 1,
      l.code,
      l.customer_name,
      l.order_codes.join(', '),
      dateCell(l.ship_date),
      dateCell(l.materials_due_at),
      l.con_ngay,
      l.muc,
      l.vuong_gi,
      l.cam_bong,
      l.so_sp,
      l.tong_sp,
      l.container ?? '',
      l.so_don,
      l.chua_gui,
      l.dang_mo,
      l.qua_hen,
      l.se_tre,
      l.dong_xong,
      l.dong_tong,
      l.phu_trach.join(', '),
      l.tien_vnd,
      l.tien_khac,
    ])
  })
  const last1 = s1.rowCount
  if (data.lenh.length === 0) {
    s1.addRow(['— Không có lệnh nào trong bộ lọc —'])
  } else {
    // Dòng tổng — cộng được: đơn, đơn chưa gửi/mở/quá hẹn/sẽ trễ, dòng, tiền VND.
    const tot = s1.addRow([])
    tot.getCell(2).value = `TỔNG ${data.lenh.length} lệnh`
    const sum = (f: (l: SoLenhLenh) => number) => data.lenh.reduce((s, l) => s + f(l), 0)
    tot.getCell(11).value = sum((l) => l.so_sp)
    tot.getCell(14).value = sum((l) => l.so_don)
    tot.getCell(15).value = sum((l) => l.chua_gui)
    tot.getCell(16).value = sum((l) => l.dang_mo)
    tot.getCell(17).value = sum((l) => l.qua_hen)
    tot.getCell(18).value = sum((l) => l.se_tre)
    tot.getCell(19).value = sum((l) => l.dong_xong)
    tot.getCell(20).value = sum((l) => l.dong_tong)
    tot.getCell(22).value = sum((l) => l.tien_vnd)
    tot.height = 22
    K1.forEach((k, i) => {
      const c = tot.getCell(i + 1)
      c.font = { bold: true, size: 10 }
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TOTAL } }
      c.alignment = {
        vertical: 'middle',
        horizontal: k === 'num' || k === 'money' ? 'right' : 'left',
      }
      c.border = {
        top: { style: 'medium', color: { argb: 'FF9AA6C8' } },
        bottom: { style: 'thin', color: { argb: LINE } },
      }
      if (k === 'num') c.numFmt = NUM_FMT
      if (k === 'money') c.numFmt = MONEY_FMT
    })
    s1.addRow([])
    noteRow(
      s1,
      'Tiền hàng cộng theo giá trị các đơn mua của lệnh (không tính đơn huỷ); đơn mua chung nhiều lệnh được tính nguyên giá trị ở mỗi lệnh. Tổng dòng không cộng ngoại tệ.',
    )
  }
  applyWidths(s1, W1)
  // finishTable đóng dải lọc ở hàng cuối dữ liệu (trước dòng tổng).
  finishTable(s1, { head: h1, lastRow: last1, freezeCols: 2 })
  // finishTable kẻ viền hair đè lên: kẻ lại nét đáy cho đẹp.
  if (data.lenh.length > 0)
    styleBody(s1, first1, last1, K1, W1, (r) => (r - first1) % 2 === 1)
  reapplyLenhColors(s1, data, first1)

  // ── Sheet 2: ĐƠN MUA THEO LỆNH ────────────────────────────────────────
  const s2 = wb.addWorksheet('Đơn mua theo lệnh', {
    properties: { tabColor: { argb: 'FF0E9F6E' } },
  })
  const W2 = [16, 16, 28, 14, 13, 11, 11, 22, 9, 9, 18, 14, 7, 30, 9]
  const K2: Kind[] = [
    'text',
    'text',
    'wrap',
    'text',
    'center',
    'date',
    'date',
    'wrap',
    'num',
    'num',
    'text',
    'money',
    'center',
    'wrap',
    'center',
  ]
  const t2 = titleRow(s2, 'ĐƠN MUA THEO LỆNH', 14)
  t2.height = 24
  noteRow(s2, `Ngày lập ${fmtD(data.today)} · ${data.don.length} đơn · sắp theo lệnh`)
  s2.addRow([])
  const h2 = headerRow(s2, [
    'Lệnh',
    'Đơn mua',
    'Nhà cung cấp',
    'Số ĐH của NCC',
    'Trạng thái',
    'Ngày đặt',
    'Hẹn về',
    'Tình trạng hẹn',
    'Dòng đã về',
    'Dòng tổng',
    'Người theo dõi',
    'Giá trị',
    'Tiền tệ',
    'Cần làm',
    'Mua chung',
  ])
  const first2 = h2.number + 1
  for (const d of data.don) {
    s2.addRow([
      d.lsx,
      d.code,
      d.supplier,
      d.doc_no,
      d.status,
      dateCell(d.ordered_at),
      dateCell(d.expected_at),
      d.hen,
      d.dong_xong,
      d.dong_tong,
      d.assignee,
      d.amount,
      d.currency,
      d.viec,
      d.mua_chung ? 'có' : '',
    ])
  }
  const last2 = s2.rowCount
  if (data.don.length === 0) {
    s2.addRow(['— Không có đơn mua nào —'])
  } else {
  }
  applyWidths(s2, W2)
  finishTable(s2, { head: h2, lastRow: last2, freezeCols: 2 })
  if (data.don.length > 0) {
    const grp = groupParity(data.don.map((d) => d.lsx))
    styleBody(s2, first2, last2, K2, W2, (r) => grp[r - first2])
    data.don.forEach((d, i) => {
      const row = s2.getRow(first2 + i)
      color(row.getCell(2), 'FF1F2A5C')
      if (d.hen.startsWith('Quá hẹn')) color(row.getCell(8), RED)
      else if (d.hen.startsWith('Sẽ trễ')) color(row.getCell(8), AMBER)
      if (d.dong_tong > 0 && d.dong_xong >= d.dong_tong) color(row.getCell(9), GREEN)
    })
  }

  // ── Sheet: CHI TIẾT ĐƠN MUA (từng dòng vật tư của từng đơn) ────────────
  const dong = data.dong ?? []
  const sd = wb.addWorksheet('Chi tiết đơn mua', {
    properties: { tabColor: { argb: 'FF7C3AED' } },
  })
  const WD = [16, 16, 24, 5, 14, 36, 20, 7, 10, 10, 10, 14, 12, 15, 7, 26]
  const KD: Kind[] = [
    'text',
    'text',
    'wrap',
    'center',
    'text',
    'wrap',
    'wrap',
    'center',
    'qty',
    'qty',
    'qty',
    'center',
    'qty',
    'money',
    'center',
    'wrap',
  ]
  const td = titleRow(sd, 'CHI TIẾT ĐƠN MUA — TỪNG DÒNG VẬT TƯ', 14)
  td.height = 24
  noteRow(
    sd,
    'Ngày lập ' +
      fmtD(data.today) +
      ' · ' +
      dong.length +
      ' dòng vật tư · sắp theo lệnh, rồi theo đơn. Thành tiền tính đúng cách tính tổng tiền của đơn.',
  )
  sd.addRow([])
  const hd = headerRow(sd, [
    'Lệnh',
    'Đơn mua',
    'Nhà cung cấp',
    'STT',
    'Mã VT',
    'Tên vật tư',
    'Quy cách',
    'ĐVT',
    'SL đặt',
    'SL đã về',
    'Còn thiếu',
    'Tình trạng',
    'Đơn giá',
    'Thành tiền',
    'Tiền tệ',
    'Ghi chú',
  ])
  const firstD = hd.number + 1
  for (const l of dong) {
    sd.addRow([
      l.lsx,
      l.po,
      l.supplier,
      l.stt,
      l.ma_vt,
      l.ten,
      l.quy_cach,
      l.dvt,
      l.sl_dat,
      l.sl_ve,
      l.con_thieu,
      l.tinh_trang,
      l.don_gia,
      l.thanh_tien,
      l.currency,
      l.ghi_chu,
    ])
  }
  const lastD = sd.rowCount
  if (dong.length === 0) sd.addRow(['— Chưa có dòng vật tư nào —'])
  applyWidths(sd, WD)
  finishTable(sd, { head: hd, lastRow: lastD, freezeCols: 2 })
  if (dong.length > 0) {
    // Xen kẽ THEO ĐƠN (lệnh + đơn) để thấy ranh giới từng đơn.
    const grp = groupParity(dong.map((l) => l.lsx + '|' + l.po))
    styleBody(sd, firstD, lastD, KD, WD, (r) => grp[r - firstD])
    dong.forEach((l, i) => {
      const row = sd.getRow(firstD + i)
      color(row.getCell(2), 'FF1F2A5C')
      if (l.tinh_trang === 'Chưa về') color(row.getCell(12), AMBER)
      else if (l.tinh_trang === 'Đủ') color(row.getCell(12), GREEN)
      else if (l.tinh_trang === 'Về một phần' || l.tinh_trang === 'Chốt thiếu')
        color(row.getCell(12), RED)
      row.getCell(13).numFmt = '#,##0.##'
    })
  }

  // ── Sheet 3: SẢN PHẨM + THÔNG SỐ THEO LỆNH ────────────────────────────
  const s3 = wb.addWorksheet('Sản phẩm theo lệnh', {
    properties: { tabColor: { argb: 'FFD97706' } },
  })
  const W3 = [16, 16, 36, 10, 8, 24, 24, 24, 24, 20]
  const K3: Kind[] = [
    'text',
    'text',
    'wrap',
    'qty',
    'center',
    'wrap',
    'wrap',
    'wrap',
    'wrap',
    'wrap',
  ]
  const t3 = titleRow(s3, 'SẢN PHẨM & THÔNG SỐ THEO LỆNH', 14)
  t3.height = 24
  noteRow(
    s3,
    `Ngày lập ${fmtD(data.today)} · ${data.sp.length} dòng sản phẩm · sắp theo lệnh`,
  )
  s3.addRow([])
  const h3 = headerRow(s3, [
    'Lệnh',
    'Mã SP',
    'Tên sản phẩm',
    'Số lượng',
    'ĐVT',
    'Sơn',
    'Gỗ',
    'Kính',
    'Nệm',
    'Mây / dây',
  ])
  const first3 = h3.number + 1
  for (const p of data.sp) {
    s3.addRow([p.lsx, p.code, p.name, p.qty, p.unit, p.son, p.go, p.kinh, p.nem, p.may])
  }
  const last3 = s3.rowCount
  if (data.sp.length === 0) s3.addRow(['— Không có dòng sản phẩm nào —'])
  applyWidths(s3, W3)
  finishTable(s3, { head: h3, lastRow: last3, freezeCols: 2 })
  if (data.sp.length > 0) {
    const grp = groupParity(data.sp.map((p) => p.lsx))
    styleBody(s3, first3, last3, K3, W3, (r) => grp[r - first3])
    data.sp.forEach((_, i) => color(s3.getRow(first3 + i).getCell(2), 'FF1F2A5C'))
  }

  return Buffer.from(await wb.xlsx.writeBuffer())
}

/** Lệnh thứ lẻ → true: tô nền xen kẽ THEO LỆNH chứ không theo dòng. */
function groupParity(keys: string[]): boolean[] {
  let n = -1
  let prev: string | null = null
  return keys.map((k) => {
    if (k !== prev) {
      n++
      prev = k
    }
    return n % 2 === 1
  })
}

function reapplyLenhColors(ws: ExcelJS.Worksheet, data: SoLenhData, first: number): void {
  data.lenh.forEach((l, i) => {
    const row = ws.getRow(first + i)
    color(row.getCell(2), 'FF1F2A5C')
    const tone = TONE[l.muc_level ?? '']
    if (tone) {
      const c = row.getCell(8)
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: tone.fill } }
      color(c, tone.font)
    }
    if (l.con_ngay != null && l.con_ngay < 0) color(row.getCell(7), RED)
    if (l.qua_hen > 0) color(row.getCell(17), RED)
    if (l.se_tre > 0) color(row.getCell(18), AMBER)
    if (l.chua_gui > 0) color(row.getCell(15), AMBER)
    if (l.dong_tong > 0 && l.dong_xong >= l.dong_tong) color(row.getCell(19), GREEN)
  })
}
