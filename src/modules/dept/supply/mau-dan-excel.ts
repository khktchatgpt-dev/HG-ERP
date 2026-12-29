import ExcelJS from 'exceljs'
import { cotMauDan, huongDanMau } from '@/lib/mau-dan-excel'
import { PO_TEMPLATE_META, type PoTemplate } from '@/lib/po-template'
import { applyWidths, finishTable, headerRow, noteRow, stampWorkbook, titleRow } from './excel-kit' // prettier-ignore

/** Số dòng trống kẻ sẵn = trần một lượt dán của `parsePoPaste`. */
const DONG_TRONG = 100

/** File Excel mẫu để điền rồi dán vào đơn mua — cột theo mẫu đơn (29/12/2026). */
export async function buildMauDanExcel(t: PoTemplate, currency: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  stampWorkbook(wb, 'Mẫu dán đơn mua')
  const ws = wb.addWorksheet('Đơn mua')
  const cot = cotMauDan(t, currency)

  titleRow(ws, `MẪU ĐIỀN ĐƠN MUA: ${PO_TEMPLATE_META[t].label}`)
  for (const s of huongDanMau(t, currency)) noteRow(ws, s)
  ws.addRow([])
  const head = headerRow(ws, cot.map((c) => c.header)) // prettier-ignore
  const vd = ws.addRow(cot.map((c) => (c.vd === '' ? null : c.vd)))
  vd.font = { italic: true, color: { argb: 'FF6B7280' } }

  const cuoi = vd.number + DONG_TRONG
  for (let r = vd.number; r <= cuoi; r++) {
    cot.forEach((c, i) => {
      const o = ws.getCell(r, i + 1)
      // Số để kiểu General: "#,##0" làm tròn chữ hiện ra, mà chép sang là chép chữ hiện ra.
      if (c.so) o.alignment = { horizontal: 'right' }
      else o.numFmt = '@'
    })
  }
  applyWidths(ws, cot.map((c) => c.rong)) // prettier-ignore
  finishTable(ws, { head, lastRow: cuoi, autoFilter: false })
  return Buffer.from(await wb.xlsx.writeBuffer())
}
