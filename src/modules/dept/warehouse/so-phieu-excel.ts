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
} from '@/modules/dept/supply/excel-kit'
import { nhanLyDo } from '@/lib/kho-ma-ly-do'
import {
  dongTinh,
  lyDoPhieu,
  nhanKy,
  tinhGiaTri,
  type Ky,
  type SoPhieuLoai,
} from '@/lib/kho-so-phieu'
import type { SoPhieuKy } from './so-phieu.service'

/**
 * EXCEL SỔ PHIẾU NHẬP / XUẤT (Kho B3, 07/12/2026 — Q6: bản chung trước, chưa theo
 * mẫu MISA). Hai tờ đổ từ CÙNG `SoPhieuKy` màn đang bày, không tính lại: "Theo
 * phiếu" (một phiếu một dòng + giá trị) và "Theo dòng" (mỗi dòng phiếu + đơn giá,
 * thành tiền). Từ 15/12/2026 nhận `data` ĐÃ LỌC bằng `locSoPhieu` — cùng hàm màn
 * dùng — và ghi "đang lọc gì" (`o.loc`) lên dòng chú thích.
 */
const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`

export function soPhieuFilename(loai: SoPhieuLoai, ky: Ky): string {
  return `So phieu ${loai === 'receipt' ? 'nhap' : 'xuat'} ${ky}.xlsx`
}

export async function buildSoPhieuExcel(
  data: SoPhieuKy,
  o: { loai: SoPhieuLoai; ky: Ky; today: string; loc?: string },
): Promise<Buffer> {
  const nhap = o.loai === 'receipt'
  const coGia = data.nguonGia != null
  const ten = nhap ? 'PHIẾU NHẬP' : 'PHIẾU XUẤT'
  const wb = new ExcelJS.Workbook()
  stampWorkbook(wb, `Sổ ${ten.toLowerCase()} · Kho`)
  const ghi = [
    `${nhanKy(o.ky)} · xuất ngày ${dmy(o.today)}`,
    o.loc ? `ĐANG LỌC ${o.loc}` : 'không lọc',
    coGia && data.nguonGia,
    'Phiếu đảo và phiếu đã bị đảo có trong sổ nhưng KHÔNG cộng vào giá trị',
  ]
    .filter(Boolean)
    .join(' · ')

  // ── Theo phiếu ──
  const ws = wb.addWorksheet('Theo phiếu')
  titleRow(ws, `SỔ ${ten} · ${data.rows.length} phiếu`)
  noteRow(ws, ghi)
  ws.addRow([])
  const cot = [
    'Ngày',
    'Số phiếu',
    'Trạng thái',
    'Lý do',
    nhap ? 'Đơn mua' : 'Lệnh / phiếu gốc',
    'Lệnh',
    nhap ? 'Nhà cung cấp' : 'Nơi nhận',
    'Số dòng',
    ...(coGia ? ['Giá trị (đ)', 'Dòng chưa có giá', 'Cộng vào tổng'] : []),
    ...(nhap ? ['Số phiếu NCC'] : ['Diễn giải']),
    'Người lập',
  ]
  const head = headerRow(ws, cot)
  for (const d of data.rows) {
    const r = ws.addRow([
      dmy(d.doc_date),
      d.code,
      d.status === 'posted'
        ? d.dao_boi
          ? `Đã bị đảo (${d.dao_boi.code})`
          : 'Đã ghi sổ'
        : d.status === 'pending'
          ? 'Chờ duyệt'
          : 'Từ chối',
      lyDoPhieu(d).nhan,
      nhap ? (d.don?.po_code ?? '') : (d.dao_cua?.code ?? ''),
      d.lenh.join(', '),
      nhap ? (d.counterparty ?? '') : (d.noi_nhan ?? ''),
      d.so_dong,
      ...(coGia
        ? [d.gia_tri ?? '', d.thieu_gia || '', tinhGiaTri(d) ? 'Có' : 'Không']
        : []),
      nhap ? (d.supplier_doc_no ?? '') : (d.dien_giai ?? ''),
      d.created_by_name ?? '',
    ])
    if (coGia) r.getCell(9).numFmt = MONEY_FMT
  }
  applyWidths(ws, [11, 15, 16, 22, 16, 18, 28, 8, ...(coGia ? [15, 10, 9] : []), 24, 22])
  finishTable(ws, { head, autoFilter: true, freezeCols: 2 })

  // ── Theo dòng ──
  const wd = wb.addWorksheet('Theo dòng')
  titleRow(wd, `SỔ ${ten} · ${data.dong.length} dòng`)
  noteRow(wd, `${ghi} · Số lượng không cộng dọc — mỗi mã một ĐVT.`)
  wd.addRow([])
  const hd = headerRow(wd, [
    'Ngày',
    'Số phiếu',
    'Mã VT',
    'Tên vật tư',
    'ĐVT',
    'SL',
    ...(coGia ? ['Đơn giá', 'Thành tiền'] : []),
    'Lý do',
    'Lệnh',
    nhap ? 'Nhà cung cấp' : 'Nơi nhận',
    'Cộng vào tổng',
  ])
  for (const d of data.dong) {
    const r = wd.addRow([
      dmy(d.doc_date),
      d.doc_code,
      d.code,
      d.name,
      d.unit,
      d.qty,
      ...(coGia ? [d.don_gia ?? '', d.thanh_tien ?? ''] : []),
      d.dao_cua ? 'Phiếu đảo' : (nhanLyDo(d.ma) ?? ''),
      d.lenh.join(', '),
      d.ben ?? '',
      dongTinh(d) ? 'Có' : 'Không',
    ])
    r.getCell(6).numFmt = NUM_FMT_LE
    if (coGia) {
      r.getCell(7).numFmt = NUM_FMT_LE
      r.getCell(8).numFmt = MONEY_FMT
    }
  }
  applyWidths(wd, [11, 15, 13, 40, 7, 11, ...(coGia ? [13, 15] : []), 22, 18, 28, 9])
  finishTable(wd, { head: hd, autoFilter: true, freezeCols: 3 })

  return Buffer.from(await wb.xlsx.writeBuffer())
}
