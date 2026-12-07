import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import type { SoPhieuDong, SoPhieuDongVt } from '@/lib/kho-so-phieu'
import { buildSoPhieuExcel } from './so-phieu-excel'
import type { SoPhieuKy } from './so-phieu.service'

const phieu = (p: Partial<SoPhieuDong>): SoPhieuDong =>
  ({
    id: 'p1',
    code: 'PXK-2026-0001',
    kind: 'issue',
    status: 'posted',
    doc_date: '2026-12-04',
    ma: ['X6'],
    lenh: [],
    so_dong: 1,
    dao_cua: null,
    dao_boi: null,
    noi_nhan: 'Tổ Phôi',
    gia_tri: 345,
    thieu_gia: 0,
    created_by_name: 'A',
    ...p,
  }) as SoPhieuDong

const dong = (p: Partial<SoPhieuDongVt>): SoPhieuDongVt => ({
  id: 'd1',
  doc_id: 'p1',
  doc_code: 'PXK-2026-0001',
  doc_date: '2026-12-04',
  dao_cua: false,
  dao_boi: false,
  tu_choi: false,
  ma: 'X6',
  code: 'VT1',
  name: 'Bao tay',
  unit: 'Đôi',
  qty: 3,
  don_gia: 115,
  thanh_tien: 345,
  ben: 'Tổ Phôi',
  lenh: [],
  ...p,
})

const data = (nguonGia: string | null): SoPhieuKy => ({
  rows: [
    phieu({}),
    phieu({ id: 'p2', code: 'PNK-DAO', dao_cua: { id: 'x', code: 'PXK-X' } }),
  ],
  theoThang: {},
  ganNhat: null,
  nguoiKho: [],
  dong: [dong({}), dong({ id: 'd2', doc_id: 'p2', doc_code: 'PNK-DAO', dao_cua: true })],
  nguonGia,
  tamTinh: true,
})

async function doc(buf: Buffer) {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(buf as unknown as ArrayBuffer)
  return wb
}

describe('buildSoPhieuExcel', () => {
  it('có giá: hai tờ, cột giá trị + "Cộng vào tổng" theo luật phiếu đảo', async () => {
    const wb = await doc(
      await buildSoPhieuExcel(data('Bình quân T12/2026 · tạm tính đến 07/12'), {
        loai: 'issue',
        ky: '2026-12',
        today: '2026-12-07',
      }),
    )
    const ws = wb.getWorksheet('Theo phiếu')!
    const head = (ws.getRow(4).values as unknown[]).slice(1)
    expect(head).toContain('Giá trị (đ)')
    expect(ws.getRow(5).getCell(9).value).toBe(345)
    expect(ws.getRow(5).getCell(11).value).toBe('Có')
    expect(ws.getRow(6).getCell(11).value).toBe('Không')
    const wd = wb.getWorksheet('Theo dòng')!
    expect(wd.getRow(5).getCell(7).value).toBe(115)
    expect(wd.getRow(6).getCell(9).value).toBe('Phiếu đảo')
  })

  it('người không thấy giá: không có cột tiền', async () => {
    const wb = await doc(
      await buildSoPhieuExcel(data(null), {
        loai: 'issue',
        ky: '2026-12',
        today: '2026-12-07',
      }),
    )
    const head = (wb.getWorksheet('Theo dòng')!.getRow(4).values as unknown[]).slice(1)
    expect(head).not.toContain('Đơn giá')
    expect(head).not.toContain('Thành tiền')
  })
})
