import ExcelJS from 'exceljs'
import {
  MONEY_FMT,
  NUM_FMT_LE,
  applyWidths,
  finishTable,
  groupRow,
  headerRow,
  noteRow,
  stampWorkbook,
  titleRow,
  totalRow,
} from '@/modules/dept/supply/excel-kit'
import { nhanNguon, tongGiaTri } from '@/lib/kho-gia-tri-ton'
import type { DongGia } from './gia-tri-ton.service'

/**
 * EXCEL "GIÁ TRỊ TỒN KHO" cho kế toán (B1, Q5 duyệt 02/12/2026) — hai tờ:
 *
 *   Chi tiết theo mã — mỗi mã có tồn một hàng, theo nhóm, cộng tiền từng nhóm;
 *                      cột "Nguồn giá" để kế toán soát với MISA.
 *   Tổng theo nhóm   — số mã, giá trị, số mã chưa giá.
 *
 * Số dòng = ĐÚNG bộ lọc màn Tồn kho đang xem (cả rổ, không phân trang). Số lượng
 * không cộng dọc (mỗi mã một ĐVT); chỉ cộng tiền. Mã chưa giá để trống, không 0.
 */

const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`

export function giaTriTonFilename(homNay: string): string {
  return `Gia tri ton kho ${homNay.slice(8, 10)}-${homNay.slice(5, 7)}-${homNay.slice(0, 4)}.xlsx`
}

const COT = [
  'Mã',
  'Tên vật tư',
  'ĐVT',
  'Kệ',
  'SL dùng được',
  'Đơn giá BQ',
  'Giá trị',
  'Nguồn giá (lần nhập có giá gần nhất)',
  'Ngày',
]

const nhomCua = (r: DongGia) => r.group_name ?? '(chưa phân nhóm)'

export async function buildGiaTriTonExcel(
  rows: readonly DongGia[],
  o: { homNay: string; boLoc: string },
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  stampWorkbook(wb, 'Giá trị tồn kho')
  const ds = rows
    .filter((r) => r.qty_ok > 0)
    .sort(
      (a, b) =>
        nhomCua(a).localeCompare(nhomCua(b), 'vi') || a.code.localeCompare(b.code, 'vi'),
    )
  const tong = tongGiaTri(ds)

  /* ── 1. Chi tiết theo mã ─────────────────────────────────────────────── */
  const ws = wb.addWorksheet('Chi tiết theo mã')
  titleRow(ws, `GIÁ TRỊ TỒN KHO · tính tới ${dmy(o.homNay)}`)
  noteRow(ws, `Bộ lọc: ${o.boLoc}. Đơn giá = bình quân gia quyền như Báo cáo tháng (tháng ${o.homNay.slice(5, 7)}/${o.homNay.slice(0, 4)} tính tới ${dmy(o.homNay)}), chưa VAT.`) // prettier-ignore
  noteRow(ws, 'Giá trị = SL dùng được × Đơn giá — không gồm hàng chờ kiểm / khoá. Số lượng không cộng dọc (mỗi mã một ĐVT).') // prettier-ignore
  if (tong.chua_gia > 0) noteRow(ws, `${tong.chua_gia} mã có tồn mà CHƯA CÓ GIÁ — để trống, không tính vào tổng.`, 'warn') // prettier-ignore
  ws.addRow([])
  const head = headerRow(ws, COT)
  const n = COT.length
  const theoNhom = new Map<string, DongGia[]>()
  for (const r of ds) {
    const k = nhomCua(r)
    const x = theoNhom.get(k)
    if (x) x.push(r)
    else theoNhom.set(k, [r])
  }
  for (const [ten, nhom] of theoNhom) {
    groupRow(ws, `${ten} · ${nhom.length} mã`, n)
    for (const r of nhom) {
      const row = ws.addRow([
        r.code,
        r.name,
        r.unit,
        r.shelf_location ?? '',
        r.qty_ok,
        r.don_gia,
        r.gia_tri,
        r.don_gia == null ? 'CHƯA CÓ GIÁ' : nhanNguon(r.nguon),
        r.nguon ? dmy(r.nguon.ngay) : '',
      ])
      row.getCell(5).numFmt = NUM_FMT_LE
      row.getCell(6).numFmt = MONEY_FMT
      row.getCell(7).numFmt = MONEY_FMT
    }
    const t = totalRow(ws, `Cộng ${ten}`, { 7: tongGiaTri(nhom).gia_tri })
    t.getCell(7).numFmt = MONEY_FMT
  }
  const t = totalRow(ws, `TỔNG CỘNG ${ds.length} mã (${tong.chua_gia} mã chưa giá)`, { 7: tong.gia_tri }) // prettier-ignore
  t.getCell(7).numFmt = MONEY_FMT
  applyWidths(ws, [12, 44, 8, 8, 14, 14, 17, 40, 11])
  finishTable(ws, { head, autoFilter: false, freezeCols: 2 })

  /* ── 2. Tổng theo nhóm ───────────────────────────────────────────────── */
  const wn = wb.addWorksheet('Tổng theo nhóm')
  titleRow(wn, `GIÁ TRỊ TỒN THEO NHÓM VẬT TƯ · tính tới ${dmy(o.homNay)}`)
  noteRow(wn, `Bộ lọc: ${o.boLoc}. Chưa VAT.`)
  wn.addRow([])
  const hn = headerRow(wn, ['Nhóm vật tư', 'Số mã có tồn', 'Giá trị', 'Mã chưa giá'])
  for (const [ten, nhom] of theoNhom) {
    const g = tongGiaTri(nhom)
    const r = wn.addRow([ten, nhom.length, g.gia_tri, g.chua_gia || null])
    r.getCell(3).numFmt = MONEY_FMT
  }
  const tn = totalRow(
    wn,
    'Cộng',
    { 2: ds.length, 3: tong.gia_tri, 4: tong.chua_gia || null },
    1,
  )
  tn.getCell(3).numFmt = MONEY_FMT
  applyWidths(wn, [40, 14, 18, 14])
  finishTable(wn, { head: hn, autoFilter: false })

  return Buffer.from(await wb.xlsx.writeBuffer())
}
