import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { buildGiaCongThangExcel } from './gia-cong-excel'
import type { BaoCaoThang, DongBaoCao } from './gia-cong-thang.service'

const dong = (p: Partial<DongBaoCao>): DongBaoCao => ({
  plan_id: 'x',
  con_dau: 0,
  giao_ngay: {},
  giao: 0,
  dat_ngay: {},
  dat: 0,
  loi_ve: 0,
  tra_nguyen: 0,
  chuyen_di: 0,
  con_cuoi: 0,
  ghi_chu: [],
  diem_id: 'd1',
  diem: 'HT TECH',
  lsx_code: '02/26-27 - ROSCO',
  product_code: '2722875',
  product_name: 'GHẾ XOAY IBIZA',
  cluster_name: 'CỤM MÊ NGỒI',
  don_vi: 'cụm',
  khoang: 'Hàn',
  kg: 3.84,
  ...p,
})

const p: BaoCaoThang = {
  thang: '2026-11',
  chu_thang: '11/2026',
  today: '2026-12-01',
  thang_co_phieu: '2026-11',
  rows: [
    dong({
      con_dau: 1053,
      dat_ngay: { '2026-11-01': 351, '2026-11-05': 410 },
      dat: 761,
      con_cuoi: 292,
    }),
    dong({
      plan_id: 'y',
      cluster_name: 'KHUNG ĐAN DÂY',
      kg: null,
      con_dau: 596,
      giao_ngay: { '2026-11-16': 100 },
      giao: 100,
      dat_ngay: { '2026-11-05': 143 },
      dat: 143,
      tra_nguyen: 3,
      con_cuoi: 550,
      ghi_chu: ['10/11 trả nguyên 3 — Phôi lỗi xưởng (PGC-0002)'],
    }),
    dong({
      plan_id: 'z',
      diem_id: 'd2',
      diem: 'Trang Phúc',
      cluster_name: null,
      don_vi: 'bộ',
      kg: 10,
      giao: 5,
      giao_ngay: { '2026-11-02': 5 },
      con_cuoi: 5,
    }),
  ],
}

async function doc() {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(
    (await buildGiaCongThangExcel(p, {
      name: 'Công ty TNHH SX-TM Hoàng Gia',
      address: 'Gia Lai',
    })) as unknown as ArrayBuffer,
  )
  return wb
}
const giaTri = (ws: ExcelJS.Worksheet) => {
  const out: unknown[][] = []
  ws.eachRow((r) => out.push((r.values as unknown[]).slice(1)))
  return out
}

describe('buildGiaCongThangExcel (B4)', () => {
  it('Tổng hợp + một sheet mỗi điểm', async () => {
    const wb = await doc()
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'Tổng hợp',
      'HT TECH',
      'Trang Phúc',
    ])
  })
  it('Tổng hợp: mỗi điểm một dòng, kg không gồm khoản thiếu định mức', async () => {
    const rows = giaTri((await doc()).getWorksheet('Tổng hợp')!)
    const ht = rows.find((r) => r[1] === 'HT TECH')!
    // STT, Điểm, Khoản, đầu, giao, đạt, lỗi, trả, chuyển, cuối, kg đạt, kg lỗi, thiếu
    expect(ht).toEqual([1, 'HT TECH', 2, 1649, 100, 904, 0, 3, 0, 842, 2922.2, 0, 1])
  })
  it('sheet điểm: cột ngày như giấy, tổng giao gồm còn tháng trước, "?" khi thiếu kg', async () => {
    const ws = (await doc()).getWorksheet('HT TECH')!
    const rows = giaTri(ws)
    const tieuDe = rows.find((r) => r.includes('Còn T10'))!
    expect(tieuDe).toContain('Ngày giao')
    const ngay = rows[rows.indexOf(tieuDe) + 1]
    expect(ngay.filter((x) => typeof x === 'string' && /^\d+\/\d+$/.test(x))).toEqual([
      '16/11',
      '1/11',
      '5/11',
    ])
    const khung = rows.find((r) => r[1] === 'KHUNG ĐAN DÂY')!
    expect(khung[5]).toBe('?')
    expect(khung).toContain(696) // tổng giao = 596 + 100
    expect(String(khung.at(-1))).toContain('Phôi lỗi xưởng')
  })
  it('chân: cùng đơn vị thì cộng số cái', async () => {
    const rows = giaTri((await doc()).getWorksheet('HT TECH')!)
    const chan = rows.find((r) => String(r[0]).startsWith('Cộng'))!
    expect(chan[0]).toBe('Cộng (cụm)')
    expect(chan).toContain(1649)
  })
})
