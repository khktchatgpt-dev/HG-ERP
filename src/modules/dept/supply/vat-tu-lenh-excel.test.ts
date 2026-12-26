import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import type { HangXuat, ToVeXuat, ToXuat } from '@/lib/vat-tu-xuat'
import { buildVatTuLenhExcel, type VatTuLenhExcel } from './vat-tu-lenh-excel'

const hang = (o: Partial<HangXuat> = {}): HangXuat => ({
  ma: 'VAI0262',
  ten: 'Vải Textilene 2x1',
  quyCach: 'khổ 1,6 m',
  dvt: 'm',
  dm: 4.2,
  canSp: 10752,
  soSp: 3,
  dvtDat: 'm',
  can: 29690.7,
  dat: 28841.4,
  chuaDat: 849.3,
  ve: 22164,
  chuaVe: 6677.4,
  hen: 'chưa hẹn',
  henTre: false,
  ton: 0,
  tt: 'dat_thieu',
  ttChu: 'Đặt thiếu',
  phaiDat: true,
  don: 'PO-2026-0048, PO-2026-0049',
  ghiChu: '',
  ghiMoi: '',
  ncc: 'Dệt Phương Nam',
  nguoiMua: 'Lan',
  ...o,
})

const to = (o: Partial<ToXuat> = {}): ToXuat => ({
  khoa: 'lenh',
  laSp: false,
  ten: 'Cả lệnh',
  tenDay: 'Cả lệnh',
  phu: '2 sản phẩm, cộng mọi sản phẩm',
  nhom: [{ ten: 'Vải', hang: [hang()] }],
  n: 1,
  tong: 1,
  phaiDat: 1,
  chuaMa: 0,
  choVe: 0,
  ...o,
})

const data = (o: Partial<VatTuLenhExcel> = {}): VatTuLenhExcel => ({
  lenh: { code: '02/26-27 - ROSCO', khach: null },
  capNhat: '25/12/2026 11:34',
  to: [
    to(),
    to({
      khoa: 'a',
      laSp: true,
      ten: 'Ghế xoay',
      tenDay: 'IBIZA Ghế xoay',
      phu: 'HG-1 · phải làm 2.560 cái',
    }),
    // Hai sản phẩm trùng tên gọn + tên có ký tự Excel cấm.
    to({ khoa: 'b', laSp: true, ten: 'Ghế xoay', tenDay: 'IBIZA Ghế xoay (B)' }),
    to({ khoa: 'c', laSp: true, ten: 'Bàn 90/120: tròn?', tenDay: 'IBIZA Bàn 90/120' }),
  ],
  ngoai: [
    { ma: 'THE0001', ten: 'Thép hộp 20x20', dvt: 'kg', nhom: 'Sắt thép', dat: 500, nhap: 0, ve: 200, ton: null, don: 'PO-2026-0100' }, // prettier-ignore
  ],
  tenNgoai: 'Đơn ngoài bảng kê',
  ...o,
})

async function doc(x: VatTuLenhExcel) {
  const wb = new ExcelJS.Workbook()
  // exceljs khai kiểu Buffer đời cũ; Buffer của Node mới là Buffer<ArrayBufferLike>.
  await wb.xlsx.load((await buildVatTuLenhExcel(x)) as unknown as ArrayBuffer)
  return wb
}

const oCo = (ws: ExcelJS.Worksheet, chu: string) => {
  let thay: ExcelJS.Cell | null = null
  ws.eachRow((r) => r.eachCell((c) => void (c.value === chu && !thay && (thay = c))))
  return thay as ExcelJS.Cell | null
}

describe('buildVatTuLenhExcel', () => {
  it('tờ Cả lệnh, mỗi sản phẩm một tờ, cuối là đơn ngoài bảng kê', async () => {
    const wb = await doc(data())
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'Cả lệnh',
      'Ghế xoay',
      'Ghế xoay (2)',
      'Bàn 90 120 tròn',
      'Đơn ngoài bảng kê',
    ])
  })

  it('tờ sản phẩm có ĐM/SP và Cần của sản phẩm; số là SỐ, không phải chữ', async () => {
    const ws = (await doc(data())).getWorksheet('Ghế xoay')!
    const ma = oCo(ws, 'VAI0262')!
    const r = ws.getRow(Number(ma.row))
    const dau = ws.getRow(4).values as unknown[]
    const cot = (ten: string) => dau.indexOf(ten)
    expect(r.getCell(cot('ĐM / sản phẩm')).value).toBe(4.2)
    expect(r.getCell(cot('Cần (sản phẩm này)')).value).toBe(10752)
    expect(r.getCell(cot('Cần cả lệnh')).value).toBe(29690.7)
    expect(r.getCell(cot('Đã đặt')).value).toBe(28841.4)
    expect(r.getCell(cot('Chưa đặt')).value).toBe(849.3)
    expect(r.getCell(cot('Đã về')).value).toBe(22164)
    expect(r.getCell(cot('Chưa về')).value).toBe(6677.4)
    // Số lẻ mang mã có phần lẻ, số nguyên không — bẫy "297," của excel-kit.
    expect(r.getCell(cot('Đã về')).numFmt).not.toContain('.')
    expect(r.getCell(cot('Chưa đặt')).numFmt).toContain('.')
  })

  it('tờ Cả lệnh không có cột định mức của sản phẩm, có Số SP dùng', async () => {
    const ws = (await doc(data())).getWorksheet('Cả lệnh')!
    const dau = ws.getRow(4).values as unknown[]
    expect(dau).not.toContain('ĐM / sản phẩm')
    expect(dau).toContain('Số SP dùng')
    expect(dau).toContain('Cần')
  })

  it('dòng nhóm gộp ô, có số vật tư; dòng chưa gắn mã ghi "chưa gắn"', async () => {
    const x = data({
      to: [
        to({
          nhom: [{ ten: 'Ngũ kim', hang: [hang({ ma: '' }), hang({ ma: '≈ NK-0004' })] }],
        }),
      ],
      ngoai: [],
    })
    const wb = await doc(x)
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Cả lệnh'])
    const ws = wb.worksheets[0]
    expect(oCo(ws, 'Ngũ kim — 2 vật tư')).not.toBeNull()
    expect(oCo(ws, 'chưa gắn')).not.toBeNull()
    expect(oCo(ws, '≈ NK-0004')).not.toBeNull()
  })

  it('vật tư không so được: ô Cần và Chưa đặt trống, không phải 0', async () => {
    const x = data({
      to: [to({ nhom: [{ ten: 'Xốp', hang: [hang({ ma: 'XOP1', can: null, chuaDat: null, tt: 'khong_so', ttChu: 'Không so' })] }] })], // prettier-ignore
      ngoai: [],
    })
    const ws = (await doc(x)).worksheets[0]
    const r = ws.getRow(Number(oCo(ws, 'XOP1')!.row))
    const dau = ws.getRow(4).values as unknown[]
    expect(r.getCell(dau.indexOf('Cần')).value).toBeNull()
    expect(r.getCell(dau.indexOf('Chưa đặt')).value).toBeNull()
  })

  it('lệnh chưa có gì vẫn ra file mở được, có câu lý do', async () => {
    const wb = await doc(data({ to: [], ngoai: [] }))
    expect(wb.worksheets).toHaveLength(1)
    expect(String(wb.worksheets[0].getRow(2).getCell(1).value)).toContain(
      'chưa có bảng kê mua',
    )
  })
})

describe('xuất theo chế độ xem (bản rà 8 bước 8)', () => {
  const ve = (): ToVeXuat => ({
    khoa: 'lenh',
    ten: 'Cả lệnh',
    tenDay: 'Cả lệnh',
    nhom: [
      {
        ncc: 'CÔNG TY TNHH ỐC VÍT SÀI GÒN',
        soDon: 2,
        hang: [
          { don: 'PO-2026-0100', ma: 'TAN', ten: 'Tán', quyCach: 'M6', dvt: 'cái', chuaVe: 40, ngayDat: '10/11/2026', hen: '03/12/2026', tre: 22, nguoiMua: 'Lan', ghiMoi: 'Gọi 22/12: hẹn giao 28/12' }, // prettier-ignore
          { don: 'PO-2026-0222', ma: 'DAY', ten: 'Dây', quyCach: '', dvt: 'cuộn', chuaVe: 12.5, ngayDat: '25/11/2026', hen: '', tre: null, nguoiMua: '', ghiMoi: '' }, // prettier-ignore
        ],
      },
    ],
    n: 2,
    tong: 4,
    dem: { dong: 2, vatTu: 2, vatTuTre: 1, don: 2, donTre: 1, donChuaHen: 1 },
  })

  it('chế độ Hàng về: một sheet, gom theo nhà cung cấp, số là SỐ', async () => {
    const wb = await doc(
      data({
        to: [],
        ngoai: [],
        tenNgoai: '',
        ve: ve(),
        loc: 'đơn trễ hẹn · người mua: Lan',
      }),
    )
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Hàng về'])
    const ws = wb.worksheets[0]
    expect(oCo(ws, 'CÔNG TY TNHH ỐC VÍT SÀI GÒN — 2 đơn, 2 dòng')).not.toBeNull()
    const dau = ws.getRow(4).values as unknown[]
    const cot = (ten: string) => dau.indexOf(ten)
    const r = ws.getRow(Number(oCo(ws, 'PO-2026-0100')!.row))
    expect(r.getCell(cot('Chưa về')).value).toBe(40)
    expect(r.getCell(cot('Trễ (ngày)')).value).toBe(22)
    expect(r.getCell(cot('Hẹn về')).value).toBe('03/12/2026')
    expect(r.getCell(cot('Người mua')).value).toBe('Lan')
    expect(r.getCell(cot('Ghi chú mới nhất')).value).toBe('Gọi 22/12: hẹn giao 28/12')
    // Đơn chưa ghi hẹn nói thẳng "chưa hẹn", ô trễ trống.
    const r2 = ws.getRow(Number(oCo(ws, 'PO-2026-0222')!.row))
    expect(r2.getCell(cot('Hẹn về')).value).toBe('chưa hẹn')
    expect(r2.getCell(cot('Trễ (ngày)')).value ?? null).toBeNull()
    // Đầu sheet nói bộ lọc đang áp và "n / tổng".
    let coLoc = false
    ws.eachRow((row) =>
      row.eachCell((c) => {
        if (
          String(c.value).includes('đang lọc: đơn trễ hẹn · người mua: Lan (2 / 4 dòng)')
        )
          coLoc = true
      }),
    )
    expect(coLoc).toBe(true)
  })

  it('bảng vật tư đang xem: đầu sheet ghi bộ lọc; có cột Nhà cung cấp, Người mua', async () => {
    const wb = await doc(
      data({
        to: [to({ n: 1, tong: 9 })],
        ngoai: [],
        loc: 'Còn phải đặt · tồn kho đủ bù',
      }),
    )
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Cả lệnh'])
    const ws = wb.worksheets[0]
    const dau = ws.getRow(4).values as unknown[]
    expect(dau).toContain('Nhà cung cấp gần nhất')
    expect(dau).toContain('Người mua')
    const r = ws.getRow(Number(oCo(ws, 'VAI0262')!.row))
    expect(r.getCell(dau.indexOf('Người mua')).value).toBe('Lan')
    let coLoc = false
    ws.eachRow((row) =>
      row.eachCell((c) => {
        if (
          String(c.value).includes(
            'đang lọc: Còn phải đặt · tồn kho đủ bù (1 / 9 vật tư)',
          )
        )
          coLoc = true
      }),
    )
    expect(coLoc).toBe(true)
  })

  it('lọc không khớp hàng nào: file vẫn mở được và nói vì sao trống', async () => {
    const wb = await doc(data({ to: [], ngoai: [], loc: 'tìm “xyz”' }))
    expect(wb.worksheets).toHaveLength(1)
    let thay = false
    wb.worksheets[0].eachRow((row) =>
      row.eachCell((c) => {
        if (String(c.value).includes('Không có hàng nào khớp thứ đang xem')) thay = true
      }),
    )
    expect(thay).toBe(true)
  })
})
