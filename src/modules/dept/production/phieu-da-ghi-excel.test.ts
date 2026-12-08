import { describe, expect, it } from 'vitest'
import ExcelJS from 'exceljs'
import { buildPhieuDaGhiExcel } from './phieu-da-ghi-excel'
import type { PhieuDaGhiPayload } from './phieu-da-ghi.service'
import { gomPhieu, locPhieu, LOC_RONG, theoTab } from '@/lib/phieu-da-ghi'

const rows = gomPhieu(
  [
    {
      id: 'd1',
      doc_no: 'PBS-2026-1127',
      entry_date: '2026-12-05',
      created_at: '2026-12-07T09:40:00Z',
      production_order_id: 'L1',
      lsx_code: '02/26-27 - ROSCO',
      stage: 'phoi',
      team_department_id: 'T1',
      team_name: 'Tổ Phôi',
      created_by: 'U1',
      created_by_name: 'Nguyễn Thị Kim Loan',
      labor_hours: 2,
      nhap_bu: false,
    },
    {
      id: 'd2',
      doc_no: 'PBS-2026-1126',
      entry_date: '2026-12-05',
      created_at: '2026-12-05T03:00:00Z',
      production_order_id: 'L1',
      lsx_code: '02/26-27 - ROSCO',
      stage: 'han',
      team_department_id: 'T2',
      team_name: 'Tổ Hàn',
      created_by: 'U1',
      created_by_name: 'Nguyễn Thị Kim Loan',
      labor_hours: null,
      nhap_bu: false,
    },
  ],
  [
    {
      id: 'e1',
      doc_id: 'd1',
      qty: 431,
      kg: 385.8,
      defect_qty: 3,
      rework_qty: 2,
      created_at: '2026-12-07T09:40:00Z',
      component_name: 'Cụm chân giữa/ ống chân',
      component_cluster: null,
      component_sort: 1,
      product_code: '2723876-A',
    },
    {
      id: 'e2',
      doc_id: 'd2',
      qty: 431,
      kg: null,
      defect_qty: 0,
      rework_qty: 0,
      created_at: '2026-12-05T03:00:00Z',
      component_name: 'Chân giữa',
      component_cluster: 'Cụm chân giữa',
      component_sort: 1,
      product_code: '2723876-A',
    },
  ],
  new Set(),
)

const P: PhieuDaGhiPayload = {
  today: '2026-12-08',
  tu: '2026-12-01',
  den: '2026-12-08',
  cat: false,
  rows,
  stages: [
    { code: 'phoi', label: 'Phôi', level: 'part' },
    { code: 'han', label: 'Hàn', level: 'cluster' },
  ],
  cap_nhat: '16:40 · 08/12/2026',
}

async function doc(buf: Buffer) {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(buf as unknown as ArrayBuffer)
  const ws = wb.worksheets[0]
  const out: unknown[][] = []
  ws.eachRow((r) => out.push((r.values as unknown[]).slice(1)))
  return out
}

describe('Excel Phiếu đã ghi', () => {
  it('một phiếu một hàng; Phế và Sửa lại tách cột; chân nói vì sao Đạt không cộng', async () => {
    const x = await doc(await buildPhieuDaGhiExcel(P, rows, ''))
    expect(String(x[0][0])).toContain('PHIẾU ĐÃ GHI — 01/12/2026 → 08/12/2026')
    const dau = x[2]
    expect(dau.slice(0, 4)).toEqual(['Ngày sổ', 'Số phiếu', 'Lệnh', 'Công đoạn'])
    const h1 = x[3]
    expect(h1[1]).toBe('PBS-2026-1127')
    expect(h1[dau.indexOf('Đạt')]).toBe(431)
    expect(h1[dau.indexOf('Đếm theo')]).toBe('chi tiết')
    expect(h1[dau.indexOf('Phế')]).toBe(3)
    expect(h1[dau.indexOf('Sửa lại')]).toBe(2)
    expect(h1[dau.indexOf('Kg')]).toBe(385.8)
    // Giờ gõ phiếu theo giờ VN: 09:40Z → 16:40.
    expect(h1[dau.indexOf('Giờ gõ phiếu')]).toBe('2026-12-07 16:40')
    expect(x).toHaveLength(3 + 2 + 1)
    const chan = x.at(-1)!
    expect(String(chan[0])).toBe(
      '2 phiếu · 2 dòng · Phôi đếm chi tiết, Hàn đếm cụm nên Đạt không cộng',
    )
    // Đạt khác đơn vị: ô tổng để trống, không phải 862.
    expect(chan[dau.indexOf('Đạt')] ?? null).toBeNull()
    expect(String(chan.at(-1))).toBe('1 phiếu thiếu giờ công')
  })

  it('nhận ĐÚNG các hàng màn đang bày (cùng hàm lọc) và ghi bộ lọc lên dòng phụ', async () => {
    const bay = theoTab(locPhieu(rows, { ...LOC_RONG, stage: 'han' }), 'thieu_gio')
    const x = await doc(await buildPhieuDaGhiExcel(P, bay, 'Hàn · tab Thiếu giờ công'))
    expect(String(x[1][0])).toContain('lọc: Hàn · tab Thiếu giờ công')
    expect(x).toHaveLength(3 + 1 + 1)
    expect(x[3][1]).toBe('PBS-2026-1126')
    // Một công đoạn → Đạt cộng được.
    expect(x.at(-1)![x[2].indexOf('Đạt')]).toBe(431)
  })
})
