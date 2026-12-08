import ExcelJS from 'exceljs'
import type { PhieuDaGhiPayload } from './phieu-da-ghi.service'
import { tongPhieu, type PdgRow } from '@/lib/phieu-da-ghi'
import { COUNT_LEVEL_LABEL, type CountLevel } from '@/lib/stage-config'

/**
 * EXCEL màn Phiếu đã ghi — một phiếu một hàng, ĐÚNG các hàng màn đang bày: route lọc
 * bằng cùng hàm `locPhieu` + `theoTab` rồi mới gọi vào đây. Khác màn một chỗ: Phế và
 * Sửa lại tách hai cột (màn gộp một cột 38px), thêm cột "Đếm theo" để người đọc file
 * không cộng dọc Đạt khác đơn vị.
 */
const fmtD = (d: string) => d.slice(0, 10).split('-').reverse().join('/')
const NUM_FMT = '#,##0.##'

const gioGo = (ts: string) =>
  new Date(new Date(ts).getTime() + 7 * 3_600_000)
    .toISOString()
    .slice(0, 16)
    .replace('T', ' ')

export async function buildPhieuDaGhiExcel(
  p: PhieuDaGhiPayload,
  rows: PdgRow[],
  /** Mô tả bộ lọc đang áp ("Tổ Phôi · tab Thiếu giờ công"); rỗng = không lọc. */
  moTaLoc: string,
): Promise<Buffer> {
  const label = new Map(p.stages.map((s) => [s.code, s.label]))
  const level = new Map(p.stages.map((s) => [s.code, s.level]))
  const labelOf = (s: string) => label.get(s) ?? s
  const levelOf = (s: string): CountLevel => level.get(s) ?? 'part'

  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Phieu da ghi')
  ;[11, 16, 22, 14, 16, 16, 30, 8, 10, 10, 8, 8, 11, 10, 9, 8, 22, 17].forEach(
    (w, i) => (ws.getColumn(i + 1).width = w),
  )
  const t = ws.addRow([
    `PHIẾU ĐÃ GHI — ${fmtD(p.tu)} → ${fmtD(p.den)} (xuất ${p.cap_nhat})`,
  ])
  t.font = { bold: true, size: 12 }
  const s = ws.addRow([
    `${moTaLoc ? `lọc: ${moTaLoc} · ` : ''}một phiếu một hàng · "Mã hàng", "Chi tiết" là DÒNG ĐẦU của phiếu · Đạt mang đơn vị của công đoạn (cột Đếm theo)`,
  ])
  s.font = { italic: true, color: { argb: 'FF666666' } }
  const h = ws.addRow([
    'Ngày sổ',
    'Số phiếu',
    'Lệnh',
    'Công đoạn',
    'Tổ',
    'Mã hàng',
    'Chi tiết',
    'Số dòng',
    'Đạt',
    'Đếm theo',
    'Phế',
    'Sửa lại',
    'Kg',
    'Giờ công',
    'Nhập bù',
    'Đã sửa',
    'Người ghi',
    'Giờ gõ phiếu',
  ])
  h.font = { bold: true }
  h.eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF1FC' } }
    c.border = { bottom: { style: 'thin' } }
  })
  ws.views = [{ state: 'frozen', ySplit: 3 }]

  const so = (row: ExcelJS.Row, cols: number[]) => {
    for (const c of cols) {
      const cell = row.getCell(c)
      cell.numFmt = NUM_FMT
      cell.alignment = { horizontal: 'right' }
    }
  }
  for (const r of rows) {
    const row = ws.addRow([
      fmtD(r.date),
      r.doc_no,
      r.lsx_code,
      labelOf(r.stage),
      r.team_name ?? '',
      r.first_code ?? '',
      r.first_name ?? '',
      r.n_lines,
      r.qty,
      COUNT_LEVEL_LABEL[levelOf(r.stage)],
      r.defect || null,
      r.rework || null,
      r.kg,
      r.labor_hours,
      r.nhap_bu ? 'x' : '',
      r.edited ? 'x' : '',
      r.actor_name ?? '',
      gioGo(r.created_at),
    ])
    so(row, [8, 9, 11, 12, 13, 14])
  }

  const tg = tongPhieu(rows, levelOf, labelOf)
  const f = ws.addRow([
    `${tg.n} phiếu · ${tg.lines} dòng${tg.qty_note ? ` · ${tg.qty_note}` : ''}`,
    '',
    '',
    '',
    '',
    '',
    '',
    tg.lines,
    tg.qty,
    '',
    rows.reduce((a, r) => a + r.defect, 0) || null,
    rows.reduce((a, r) => a + r.rework, 0) || null,
    tg.kg,
    tg.gio || null,
    '',
    '',
    tg.thieu_gio ? `${tg.thieu_gio} phiếu thiếu giờ công` : '',
  ])
  f.font = { bold: true }
  so(f, [8, 9, 11, 12, 13, 14])

  const out = await wb.xlsx.writeBuffer()
  return Buffer.from(out as ArrayBuffer)
}
