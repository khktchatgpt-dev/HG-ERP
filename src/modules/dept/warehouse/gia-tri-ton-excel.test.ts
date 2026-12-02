import { describe, expect, it } from 'vitest'
import ExcelJS from 'exceljs'
import { buildGiaTriTonExcel } from './gia-tri-ton-excel'
import { gan, locRo, type DongGia } from './gia-tri-ton.service'
import type { StockRow } from './stock.repo'

const sr = (p: Partial<StockRow> & Pick<StockRow, 'material_id' | 'code'>): StockRow => ({
  name: 'tên ' + p.code,
  unit: 'Cái',
  group_name: 'Phụ kiện nội thất',
  min_stock: 0,
  shelf_location: null,
  is_active: true,
  on_hand: p.qty_ok ?? 10,
  is_low: false,
  qty_ok: 10,
  qty_qc: 0,
  qty_blocked: 0,
  ...p,
})

const ROWS: DongGia[] = [
  gan(sr({ material_id: 'a', code: 'PKN0405', qty_ok: 5628 }), {
    don_gia: 159000,
    nguon: { loai: 'don', doc_id: 'd', doc_code: 'PNK-2026-0173', ngay: '2026-11-03', gia: 159000, po_code: 'PO-2026-0054' }, // prettier-ignore
  }),
  gan(sr({ material_id: 'b', code: 'GOT0021', qty_ok: 1180 }), {
    don_gia: null,
    nguon: null,
  }),
  gan(sr({ material_id: 'c', code: 'BB-0123', qty_ok: 6, group_name: 'Bao bì', is_low: true }), { don_gia: 85000, nguon: null }), // prettier-ignore
]

describe('locRo', () => {
  it('rổ chưa giá / dưới mức / hết dùng được / theo id', () => {
    expect(locRo(ROWS, 'chua_gia').map((r) => r.code)).toEqual(['GOT0021'])
    expect(locRo(ROWS, 'low').map((r) => r.code)).toEqual(['BB-0123'])
    expect(locRo(ROWS, 'out')).toEqual([])
    expect(locRo(ROWS, 'chung', ['c']).map((r) => r.code)).toEqual(['BB-0123'])
    expect(locRo(ROWS, 'has')).toHaveLength(3)
  })
})

describe('buildGiaTriTonExcel', () => {
  it('hai tờ; tổng chỉ cộng mã có giá; mã chưa giá ghi rõ', async () => {
    const buf = await buildGiaTriTonExcel(ROWS, {
      homNay: '2026-12-02',
      boLoc: 'Đang có tồn',
    })
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(buf as unknown as ArrayBuffer)
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'Chi tiết theo mã',
      'Tổng theo nhóm',
    ])
    const vals: unknown[][] = []
    wb.getWorksheet('Chi tiết theo mã')!.eachRow((r) => vals.push(r.values as unknown[]))
    const tong = vals.find((v) => String(v[2] ?? '').startsWith('TỔNG CỘNG'))!
    expect(tong[2]).toBe('TỔNG CỘNG 3 mã (1 mã chưa giá)')
    expect(tong[7]).toBe(894852000 + 510000)
    const got = vals.find((v) => v[1] === 'GOT0021')!
    expect(got[7]).toBeUndefined()
    expect(got[8]).toBe('CHƯA CÓ GIÁ')
  })
})
