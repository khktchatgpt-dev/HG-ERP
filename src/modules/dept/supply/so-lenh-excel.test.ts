import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { buildSoLenhExcel, type SoLenhData } from './so-lenh-excel'

const data: SoLenhData = {
  today: '2026-12-02',
  nguoiLap: 'Admin',
  boLoc: 'Cả phòng · tất cả',
  lenh: [
    {
      code: '06/26-27 - MX',
      customer_name: 'MERXX',
      order_codes: ['18023 HG-MX'],
      ship_date: '2026-11-29',
      materials_due_at: '2026-10-30',
      con_ngay: -33,
      container: null,
      muc: 'Nguy cơ dừng SX',
      vuong_gi: '8 đơn quá hẹn',
      cam_bong: 'Cung ứng',
      so_sp: 22,
      tong_sp: '4.470 cái · 300 bộ',
      so_don: 36,
      chua_gui: 5,
      dang_mo: 2,
      qua_hen: 8,
      se_tre: 1,
      dong_xong: 40,
      dong_tong: 90,
      phu_trach: ['Nga'],
      tien_vnd: 1_117_977_534,
      tien_khac: '',
    },
  ],
  don: [
    {
      lsx: '06/26-27 - MX',
      code: 'PO-2026-0312',
      supplier: 'Kim Tuấn',
      doc_no: '',
      status: 'Nháp',
      ordered_at: null,
      expected_at: '2026-12-03',
      hen: '',
      dong_xong: 0,
      dong_tong: 2,
      assignee: 'Truyền',
      amount: 13_992_000,
      currency: 'VND',
      viec: 'đơn chưa gửi NCC',
      mua_chung: false,
    },
  ],
  dong: [
    {
      lsx: '06/26-27 - MX',
      po: 'PO-2026-0312',
      supplier: 'Kim Tuấn',
      stt: 1,
      ma_vt: 'NK001',
      ten: 'Ốc vít M6',
      quy_cach: 'inox',
      dvt: 'Cái',
      sl_dat: 500,
      sl_ve: 200,
      con_thieu: 300,
      don_gia: 1200,
      thanh_tien: 600000,
      currency: 'VND',
      tinh_trang: 'Về một phần',
      ghi_chu: '',
    },
  ],
  sp: [
    {
      lsx: '06/26-27 - MX',
      code: 'CH0242HG-IR',
      name: 'Ghế',
      qty: 100,
      unit: 'Cái',
      son: 'Đen nhám',
      go: '',
      kinh: '',
      nem: '',
      may: '',
    },
  ],
}

describe('buildSoLenhExcel', () => {
  it('dựng ba sheet, mỗi lệnh một dòng', async () => {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await buildSoLenhExcel(data)) as never)
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'Lệnh',
      'Đơn mua theo lệnh',
      'Chi tiết đơn mua',
      'Sản phẩm theo lệnh',
    ])
    const sd = wb.getWorksheet('Chi tiết đơn mua')!
    expect(sd.getRows(1, sd.rowCount)!.some((r) => r.getCell(5).value === 'NK001')).toBe(
      true,
    )
    const s1 = wb.getWorksheet('Lệnh')!
    const found = s1
      .getRows(1, s1.rowCount)!
      .some((r) => r.getCell(2).value === '06/26-27 - MX')
    expect(found).toBe(true)
  })
  it('bộ lọc rỗng vẫn dựng được và nói là không có lệnh', async () => {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(
      (await buildSoLenhExcel({ ...data, lenh: [], don: [], sp: [] })) as never,
    )
    const s1 = wb.getWorksheet('Lệnh')!
    const text = s1
      .getRows(1, s1.rowCount)!
      .map((r) => String(r.getCell(1).value ?? ''))
      .join(' | ')
    expect(text).toContain('Không có lệnh nào')
  })
})
