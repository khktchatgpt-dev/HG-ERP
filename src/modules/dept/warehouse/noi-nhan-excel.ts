import ExcelJS from 'exceljs'
import {
  MONEY_FMT,
  NUM_FMT_LE,
  applyWidths,
  finishTable,
  headerRow,
  noteRow,
  stampWorkbook,
  titleRow,
  totalRow,
} from '@/modules/dept/supply/excel-kit'
import { gomTheoVatTu, thanhTien, tongSoXuat, type DongSoXuat } from '@/lib/kho-noi-nhan'

/**
 * EXCEL "SỔ XUẤT THEO NƠI NHẬN" (0311) — cùng cột với các sheet tổ Kho đang giữ
 * (Ngày · Tên vật tư · ĐVT · SL · Đơn giá · Thành tiền · Ghi chú, thêm cột Phiếu).
 * Hai tờ: "Theo phiếu" (từng dòng, phiếu đã đảo bỏ) và "Theo vật tư" (cộng net).
 * Đơn giá là bình quân HIỆN TẠI — nói rõ ở ghi chú đầu tờ.
 */
const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`

export function noiNhanFilename(ten: string, tu: string, den: string): string {
  const sach = ten
    .replace(/[\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return `Xuat kho ${sach} ${dmy(tu).replace(/\//g, '-')} den ${dmy(den).replace(/\//g, '-')}.xlsx`
}

export async function buildNoiNhanExcel(
  rows: readonly DongSoXuat[],
  o: { ten: string; tu: string; den: string },
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  stampWorkbook(wb, `Sổ xuất · ${o.ten}`)
  const song = rows.filter((r) => !r.da_dao)
  const tong = tongSoXuat(rows)
  const ghi = `Đơn giá = bình quân hiện tại của mã (xuất kho không ghi giá). Hoàn kho là số âm. Phiếu đã đảo không có trong sổ.${tong.thieu_gia > 0 ? ` ${tong.thieu_gia} dòng chưa có giá — để trống, không tính vào tổng.` : ''}` // prettier-ignore

  const ws = wb.addWorksheet('Theo phiếu')
  titleRow(ws, `XUẤT KHO CHO ${o.ten.toUpperCase()} · ${dmy(o.tu)} – ${dmy(o.den)}`)
  noteRow(ws, ghi)
  ws.addRow([])
  const head = headerRow(ws, ['Ngày', 'Phiếu', 'Tên vật tư', 'ĐVT', 'SL', 'Đơn giá', 'Thành tiền', 'Ghi chú']) // prettier-ignore
  for (const r of [...song].sort(
    (a, b) =>
      a.doc_date.localeCompare(b.doc_date) || a.doc_code.localeCompare(b.doc_code),
  )) {
    // prettier-ignore
    const row = ws.addRow([dmy(r.doc_date), r.doc_code, r.name, r.unit, r.qty, r.don_gia, thanhTien(r), r.note ?? '']) // prettier-ignore
    row.getCell(5).numFmt = NUM_FMT_LE
    row.getCell(6).numFmt = MONEY_FMT
    row.getCell(7).numFmt = MONEY_FMT
  }
  totalRow(ws, `TỔNG ${tong.so_dong} dòng · ${tong.so_vat_tu} mã (SL không cộng — khác ĐVT)`, { 7: tong.tien }).getCell(7).numFmt = MONEY_FMT // prettier-ignore
  applyWidths(ws, [11, 17, 46, 8, 12, 13, 15, 32])
  finishTable(ws, { head, autoFilter: false, freezeCols: 3 })

  const wv = wb.addWorksheet('Theo vật tư')
  titleRow(wv, `XUẤT KHO CHO ${o.ten.toUpperCase()} · cộng theo vật tư`)
  noteRow(wv, ghi)
  wv.addRow([])
  const hv = headerRow(wv, ['Mã', 'Tên vật tư', 'ĐVT', 'SL (xuất − hoàn)', 'Số lần', 'Thành tiền', 'Lần cuối']) // prettier-ignore
  for (const v of gomTheoVatTu(rows)) {
    const row = wv.addRow([
      v.code,
      v.name,
      v.unit,
      v.qty,
      v.so_lan,
      v.tien,
      dmy(v.lan_cuoi),
    ])
    row.getCell(4).numFmt = NUM_FMT_LE
    row.getCell(6).numFmt = MONEY_FMT
  }
  totalRow(wv, 'TỔNG', { 6: tong.tien }).getCell(6).numFmt = MONEY_FMT
  applyWidths(wv, [14, 46, 8, 16, 9, 15, 12])
  finishTable(wv, { head: hv, autoFilter: false, freezeCols: 2 })

  return Buffer.from(await wb.xlsx.writeBuffer())
}
