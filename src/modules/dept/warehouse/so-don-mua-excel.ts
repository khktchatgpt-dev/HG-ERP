import ExcelJS from 'exceljs'
import {
  NUM_FMT_LE,
  applyWidths,
  finishTable,
  headerRow,
  noteRow,
  stampWorkbook,
  titleRow,
} from '@/modules/dept/supply/excel-kit'
import { SDM_RO_NHAN, tinhChu, type SdmDon, type SdmRo } from '@/lib/kho-so-don-mua'

/**
 * EXCEL "SỔ ĐƠN MUA" của Kho (B1, 07/12/2026) — đúng các đơn màn đang bày (route
 * lọc lại bằng `dsTrongRo`, cùng tham số với màn). Hai tờ: "Đơn" (một đơn một
 * dòng, như lưới) và "Dòng hàng" (mỗi dòng đơn: đặt · đã về · khu chờ · còn chờ).
 */
const dmy = (iso: string | null) =>
  iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : ''

export function soDonMuaFilename(today: string): string {
  return `So don mua Kho ${dmy(today).replace(/\//g, '-')}.xlsx`
}

export async function buildSoDonMuaExcel(
  ds: readonly SdmDon[],
  o: { ro: SdmRo; moTaLoc: string; today: string },
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  stampWorkbook(wb, 'Sổ đơn mua · Kho')
  const ghi = `Tab: ${SDM_RO_NHAN[o.ro]}${o.moTaLoc ? ` · lọc: ${o.moTaLoc}` : ''} · tính tới ${dmy(o.today)}. Đơn nháp / chờ duyệt chỉ để xem, chưa nhận hàng được. “Đã về” không tính hàng ở khu chờ.` // prettier-ignore

  const ws = wb.addWorksheet('Đơn')
  titleRow(ws, `SỔ ĐƠN MUA · ${ds.length} đơn`)
  noteRow(ws, ghi)
  ws.addRow([])
  const head = headerRow(ws, ['Đơn', 'Lệnh', 'NCC', 'Hẹn giao', 'Trễ (ngày)', 'Tình trạng', 'Dòng đủ', 'Số dòng', 'Dòng ở khu chờ', 'Sự cố mở', 'Phiếu nhập', 'Nhận cuối', 'Phụ trách', 'SĐT phụ trách', 'Số phiếu NCC']) // prettier-ignore
  for (const d of ds) {
    ws.addRow([
      d.code,
      d.lenh.join(' · ') || 'Ngoài lệnh',
      d.ncc,
      dmy(d.hen),
      d.tre ?? '',
      tinhChu(d),
      d.dong_du,
      d.dong_tong,
      d.dong.filter((x) => x.khu_cho > 0).length || '',
      d.su_co || '',
      d.phieu,
      dmy(d.phieu_cuoi),
      d.nguoi,
      d.nguoi_sdt ?? '',
      d.so_ncc.join(', '),
    ])
  }
  applyWidths(ws, [15, 26, 30, 11, 9, 13, 8, 8, 10, 8, 9, 11, 22, 14, 22])
  finishTable(ws, { head, autoFilter: true, freezeCols: 1 })

  const wd = wb.addWorksheet('Dòng hàng')
  titleRow(wd, 'SỔ ĐƠN MUA · từng dòng hàng')
  noteRow(wd, `${ghi} Số lượng không cộng dọc — mỗi mã một ĐVT.`)
  wd.addRow([])
  const hd = headerRow(wd, ['Đơn', 'NCC', 'Mã VT', 'Tên vật tư', 'ĐVT', 'Đặt', 'Đã về', 'Khu chờ', 'Còn chờ', 'Nhóm']) // prettier-ignore
  for (const d of ds) {
    for (const x of d.dong) {
      const row = wd.addRow([
        d.code,
        d.ncc,
        x.ma,
        x.ten,
        x.dvt,
        x.dat,
        x.ve,
        x.khu_cho || '',
        x.con,
        x.nhom ?? '',
      ])
      for (const c of [6, 7, 8, 9]) row.getCell(c).numFmt = NUM_FMT_LE
    }
  }
  applyWidths(wd, [15, 26, 13, 40, 7, 11, 11, 10, 11, 18])
  finishTable(wd, { head: hd, autoFilter: true, freezeCols: 3 })

  return Buffer.from(await wb.xlsx.writeBuffer())
}
