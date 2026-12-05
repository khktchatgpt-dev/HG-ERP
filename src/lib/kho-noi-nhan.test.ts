import { describe, expect, it } from 'vitest'
import {
  doanNhom,
  gomTheoThang,
  gomTheoVatTu,
  khoangSo,
  locNoiNhan,
  tongSoXuat,
  type DongSoXuat,
  type NoiNhan,
} from './kho-noi-nhan'

const dong = (p: Partial<DongSoXuat>): DongSoXuat => ({
  doc_id: 'd1',
  doc_code: 'PXK-1',
  doc_date: '2026-11-03',
  kind: 'issue',
  material_id: 'm1',
  code: 'VT1',
  name: 'Sơn',
  unit: 'kg',
  qty: 10,
  don_gia: 100,
  note: null,
  da_dao: false,
  ...p,
})

describe('tongSoXuat', () => {
  it('bỏ phiếu đã đảo, hoàn kho trừ tiền, đếm dòng thiếu giá', () => {
    const t = tongSoXuat([
      dong({}),
      dong({ qty: -2, kind: 'return', doc_code: 'PNK-1' }),
      dong({ da_dao: true, qty: 999 }),
      dong({ material_id: 'm2', don_gia: null }),
    ])
    expect(t).toEqual({ so_dong: 3, so_vat_tu: 2, tien: 800, thieu_gia: 1 })
  })
})

describe('gomTheoVatTu / gomTheoThang', () => {
  const rows = [
    dong({}),
    dong({ doc_date: '2026-12-01', qty: -4, kind: 'return' }),
    dong({ material_id: 'm2', code: 'VT2', name: 'Bu lông', qty: 5, don_gia: 10 }),
    dong({ da_dao: true, qty: 50 }),
  ]
  it('cộng net xuất − hoàn từng mã', () => {
    const v = gomTheoVatTu(rows)
    expect(v.find((x) => x.code === 'VT1')).toMatchObject({
      qty: 6,
      so_lan: 2,
      lan_cuoi: '2026-12-01',
    })
    expect(v).toHaveLength(2)
  })
  it('gom theo tháng, mới nhất trước', () => {
    expect(gomTheoThang(rows).map((t) => [t.thang, t.so_dong])).toEqual([
      ['2026-12', 1],
      ['2026-11', 2],
    ])
  })
})

describe('locNoiNhan / doanNhom / khoangSo', () => {
  const ds: NoiNhan[] = [
    { id: '1', name: 'Khoán Sự', grp: 'khoan', department_id: null },
    { id: '2', name: 'Tổ Hàn', grp: 'to', department_id: null },
    { id: '3', name: 'Văn phòng', grp: 'khac', department_id: null },
  ]
  it('xếp theo nhóm rồi tên; lọc không dấu', () => {
    expect(locNoiNhan(ds, '').map((n) => n.id)).toEqual(['2', '1', '3'])
    expect(locNoiNhan(ds, 'khoan').map((n) => n.id)).toEqual(['1'])
  })
  it('đoán nhóm từ tên', () => {
    expect(doanNhom('Khoán Lai')).toBe('khoan')
    expect(doanNhom('Tổ Sơn 2')).toBe('to')
    expect(doanNhom('Bảo vệ')).toBe('khac')
  })
  it('khoảng kỳ gồm cả ngày cuối tháng', () => {
    expect(khoangSo('2026-02', '2026-12-05')).toEqual({
      tu: '2026-02-01',
      den: '2026-02-28',
    })
    expect(khoangSo('tat-ca', '2026-12-05')).toEqual({
      tu: '2020-01-01',
      den: '2026-12-05',
    })
  })
})
