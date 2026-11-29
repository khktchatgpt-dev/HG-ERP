import { describe, expect, it } from 'vitest'
import {
  coLech,
  gopLech,
  lechKetCau,
  moTaLech,
  type DongHoSo,
  type DongLenh,
} from './lech-ket-cau'

const hs = (p: Partial<DongHoSo> & { part_name: string }): DongHoSo => ({
  cluster: null,
  qty: 1,
  group_code: 'FRAME',
  dim_a_mm: null,
  dim_b_mm: null,
  cut_length_mm: null,
  ...p,
})
const ln = (p: Partial<DongLenh> & { name: string }): DongLenh => ({
  cluster: null,
  qty_per_unit: 1,
  group_code: 'FRAME',
  spec_thickness_mm: null,
  spec_width_mm: null,
  spec_length_mm: null,
  ...p,
})

describe('lechKetCau', () => {
  it('lệnh nạp nguyên từ hồ sơ → không lệch', () => {
    const h = [
      hs({
        part_name: 'Chân',
        cluster: 'Cụm khung',
        qty: 4,
        dim_a_mm: 20,
        dim_b_mm: 40,
        cut_length_mm: 300,
      }),
    ]
    const l = [
      ln({
        name: 'Chân',
        cluster: 'Cụm khung',
        qty_per_unit: 4,
        spec_thickness_mm: 20,
        spec_width_mm: 40,
        spec_length_mm: 300,
      }),
    ]
    expect(coLech(lechKetCau(l, h, ['Cụm khung']))).toBe(false)
  })

  it('xưởng tách dòng gộp → một dòng thiếu, hai dòng thêm', () => {
    const r = lechKetCau(
      [
        ln({ name: 'Chân trước', qty_per_unit: 2 }),
        ln({ name: 'Chân sau', qty_per_unit: 2 }),
      ],
      [hs({ part_name: 'Chân trước + chân sau', qty: 4 })],
      [],
    )
    expect(r.thieu.map((x) => x.ten)).toEqual(['Chân trước + chân sau'])
    expect(r.them.map((x) => x.ten)).toEqual(['Chân trước', 'Chân sau'])
  })

  it('cùng tên khác cụm → đổi cụm; cụm không có trong hồ sơ → cụm mới', () => {
    const r = lechKetCau(
      [ln({ name: 'Giằng chân', cluster: 'CỤM CHÂN TRƯỚC' })],
      [hs({ part_name: 'giằng  chân' })],
      ['Cụm mê'],
    )
    expect(r.doiCum).toEqual([{ ten: 'Giằng chân', tu: null, sang: 'CỤM CHÂN TRƯỚC' }])
    expect(r.cumMoi).toEqual(['CỤM CHÂN TRƯỚC'])
    expect(r.them).toEqual([])
  })

  it('so tên không phân biệt hoa thường / khoảng trắng; cụm có sẵn không gọi là mới', () => {
    const r = lechKetCau(
      [ln({ name: 'TAY VIN', cluster: 'cụm khung' })],
      [hs({ part_name: 'Tay  vin', cluster: 'Cụm Khung' })],
      ['Cụm Khung'],
    )
    expect(coLech(r)).toBe(false)
  })

  it('bỏ qua hàng mua / ngoài khung ở cả hai phía', () => {
    const r = lechKetCau(
      [ln({ name: 'Nệm', group_code: 'CUSHION' })],
      [
        hs({ part_name: 'Bu lông', group_code: 'NGU_KIM' }),
        hs({ part_name: 'Thùng', group_code: 'PACKAGING' }),
      ],
      [],
    )
    expect(coLech(r)).toBe(false)
  })

  it('khác số CT/SP và quy cách; ô quy cách lệnh để trống không tính', () => {
    const r = lechKetCau(
      [
        ln({
          name: 'Tay vịn',
          qty_per_unit: 1,
          spec_thickness_mm: 10,
          spec_width_mm: 40,
          spec_length_mm: 515,
        }),
        ln({
          name: 'Chốt',
          spec_thickness_mm: null,
          spec_width_mm: 11.5,
          spec_length_mm: 55,
        }),
      ],
      [
        hs({
          part_name: 'Tay vịn',
          qty: 2,
          dim_a_mm: 10,
          dim_b_mm: 40,
          cut_length_mm: 517,
        }),
        hs({ part_name: 'Chốt', dim_a_mm: 11.5, dim_b_mm: 11.5, cut_length_mm: 55 }),
      ],
      [],
    )
    expect(r.khacSL).toEqual([{ ten: 'Tay vịn', hoSo: 2, lenh: 1 }])
    expect(r.khacQC).toEqual([{ ten: 'Tay vịn', hoSo: '10×40×517', lenh: '10×40×515' }])
  })

  it('tên trùng nhiều dòng ghép đủ số lượng, không ghép hai lần một dòng hồ sơ', () => {
    const r = lechKetCau(
      [ln({ name: 'Nan' }), ln({ name: 'Nan' }), ln({ name: 'Nan' })],
      [hs({ part_name: 'Nan' }), hs({ part_name: 'Nan' })],
      [],
    )
    expect(r.them).toHaveLength(1)
    expect(r.thieu).toHaveLength(0)
  })
})

describe('gopLech', () => {
  it('SP lặp ở nhiều đợt → không kể trùng', () => {
    const a = lechKetCau([ln({ name: 'X' })], [], [])
    expect(gopLech([a, a]).them).toHaveLength(1)
  })
})

describe('moTaLech', () => {
  const lenh = { code: '02/26-27 - ROSCO', id: 'abc' }
  it('kể từng mã, kể cả mã chưa có định mức', () => {
    const lech = lechKetCau(
      [ln({ name: 'Chân sau', qty_per_unit: 2 })],
      [hs({ part_name: 'Chân trước + chân sau' })],
      [],
    )
    const t = moTaLech(
      lenh,
      [
        { ma: 'CH0221HG-AL', ten: 'Ghế', chuaDinhMuc: false, lech },
        { ma: 'BN0229HG-IR', ten: 'Băng', chuaDinhMuc: true, soDong: 15 },
      ],
      '27/11/2026',
      'Loan',
    )
    expect(t).toContain('ở 2 mã')
    expect(t).toContain('Hồ sơ có, lệnh không: Chân trước + chân sau (không cụm)')
    expect(t).toContain('Lệnh có, hồ sơ không: Chân sau (không cụm) ×2')
    expect(t).toContain('CHƯA có định mức — thống kê đã tự khai 15 chi tiết')
    expect(t).toContain('/thongke/lsx/abc/dinh-hinh')
  })

  it('không vượt trần, nói còn bao nhiêu mã', () => {
    const lech = lechKetCau(
      Array.from({ length: 30 }, (_, i) =>
        ln({ name: `Chi tiết số ${i} có tên khá dài để làm đầy` }),
      ),
      [],
      [],
    )
    const ds = Array.from({ length: 20 }, (_, i) => ({
      ma: `SP${i}`,
      ten: 'SP',
      chuaDinhMuc: false as const,
      lech,
    }))
    const t = moTaLech(lenh, ds, '27/11/2026', 'Loan')
    expect(t.length).toBeLessThanOrEqual(5000)
    expect(t).toMatch(/… và \d+ mã nữa/)
    expect(t).toContain('/thongke/lsx/abc/dinh-hinh')
  })
})
