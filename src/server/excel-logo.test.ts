import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { chenLogoExcel, doLogo, PX_MOI_BAC_THUT, uocRongChu } from './excel-logo'
import { LOGO_PNG_H, LOGO_PNG_W } from './brand-logo.data'

function toMau(diaChi: string, rongCot = 12) {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('t')
  for (let c = 1; c <= 8; c++) ws.getColumn(c).width = rongCot
  ws.mergeCells(1, 1, 1, 5)
  ws.getCell(1, 1).value = 'CÔNG TY TNHH SX-TM HOÀNG GIA'
  ws.mergeCells(2, 1, 2, 5)
  ws.getCell(2, 1).value = diaChi
  ws.getCell(2, 1).font = { size: 10 }
  ws.mergeCells(3, 1, 3, 5)
  ws.getCell(3, 1).value = 'MST: 5900000000'
  return { wb, ws }
}

describe('doLogo', () => {
  it('giữ tỉ lệ ảnh và không vượt trần 44px', () => {
    const d = doLogo(80)
    expect(d.cao).toBe(44)
    expect(d.rong).toBe(Math.round((44 * LOGO_PNG_W) / LOGO_PNG_H))
  })
  it('khung thấp thì logo co theo, chừa 3px trên dưới', () => {
    expect(doLogo(40).cao).toBe(34)
  })
  it('chữ thụt qua hết logo + khe', () => {
    const d = doLogo(80)
    expect(d.bac * PX_MOI_BAC_THUT).toBeGreaterThanOrEqual(d.rong + 12)
  })
})

describe('uocRongChu', () => {
  it('chữ HOA rộng hơn chữ thường', () => {
    expect(uocRongChu('HOANG GIA')).toBeGreaterThan(uocRongChu('hoang gia'))
  })
  it('cỡ chữ lớn thì rộng hơn', () => {
    expect(uocRongChu('abc', 12)).toBeGreaterThan(uocRongChu('abc', 10))
  })
})

describe('chenLogoExcel', () => {
  it('nhúng MỘT ảnh và thụt chữ ba dòng đầu thư', () => {
    const { wb, ws } = toMau('Địa chỉ: ngắn')
    chenLogoExcel(wb, ws, {
      dong: 1,
      soDong: 3,
      oThut: [ws.getCell(1, 1), ws.getCell(2, 1), ws.getCell(3, 1)],
      denCot: 5,
    })
    expect(ws.getImages()).toHaveLength(1)
    for (const r of [1, 2, 3]) {
      expect(ws.getCell(r, 1).alignment.indent).toBe(doLogo(60).bac)
      expect(ws.getCell(r, 1).alignment.horizontal).toBe('left')
    }
  })

  it('dòng ngắn giữ một dòng, dòng dài trong ô gộp thì xuống dòng và cao thêm', () => {
    const { wb, ws } = toMau(
      'Địa chỉ: Lô C3 - Cụm công nghiệp Cát Nhơn - Xã Xuân An - Gia Lai - Việt Nam',
    )
    chenLogoExcel(wb, ws, {
      dong: 1,
      soDong: 3,
      oThut: [ws.getCell(1, 1), ws.getCell(2, 1), ws.getCell(3, 1)],
      denCot: 5,
    })
    expect(ws.getCell(1, 1).alignment.wrapText).toBeUndefined()
    expect(ws.getCell(2, 1).alignment.wrapText).toBe(true)
    expect(ws.getRow(2).height).toBeGreaterThan(15)
    expect(ws.getRow(3).height).toBeUndefined()
  })

  it('ô KHÔNG gộp thì không bật xuống dòng — chữ vẫn tràn sang ô bên', () => {
    const wb = new ExcelJS.Workbook()
    const ws = wb.addWorksheet('t')
    ws.getColumn(1).width = 5
    ws.addRow(['CÔNG TY TNHH SẢN XUẤT THƯƠNG MẠI HOÀNG GIA RẤT DÀI RẤT DÀI'])
    ws.addRow(['Đ/C: Lô C3 - Cụm công nghiệp Cát Nhơn - Xã Xuân An - Gia Lai'])
    chenLogoExcel(wb, ws, {
      dong: 1,
      soDong: 2,
      oThut: [ws.getCell(1, 1), ws.getCell(2, 1)],
      denCot: 3,
    })
    expect(ws.getCell(1, 1).alignment.wrapText).toBeUndefined()
    expect(ws.getCell(2, 1).alignment.wrapText).toBeUndefined()
    expect(ws.getCell(1, 1).alignment.indent).toBeGreaterThan(0)
  })

  it('ghi toạ độ EMU thẳng: lề trái thật sự ~4px, không bị exceljs đổi còn 0,5px', async () => {
    const { wb, ws } = toMau('ngắn')
    chenLogoExcel(wb, ws, {
      dong: 1,
      soDong: 3,
      oThut: [ws.getCell(1, 1)],
      denCot: 5,
    })
    const buf = await wb.xlsx.writeBuffer()
    const wb2 = new ExcelJS.Workbook()
    await wb2.xlsx.load(buf as ArrayBuffer)
    const img = wb2.worksheets[0].getImages()[0]
    expect(img.range.tl.nativeCol).toBe(0)
    expect(img.range.tl.nativeColOff).toBe(4 * 9525)
  })
})
