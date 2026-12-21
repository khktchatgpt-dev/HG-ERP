import { describe, expect, it } from 'vitest'
import {
  gomManh,
  hauToPhan,
  ghepCum,
  manhChoChia,
  tenCumKhongTrung,
  tenPhan,
  type ManhDat,
} from './cum-phan-khach'

const m = (code: string, name: string, qty: number, lsx = '03'): ManhDat => ({
  customer_item_code: code,
  name_vi: name,
  unit: 'cái',
  qty,
  lsx_code: lsx,
})

describe('cum-phan-khach', () => {
  it('hauToPhan: P1 / FIX là phần; .11 .12 là SP nguyên chiếc; không có chấm → null', () => {
    expect(hauToPhan('1705778.P1')).toBe('P1')
    expect(hauToPhan('1705778.fix')).toBe('FIX')
    expect(hauToPhan('1708412.P25')).toBe('P25')
    expect(hauToPhan('1705777.11')).toBeNull()
    expect(hauToPhan('1709725.12')).toBeNull()
    expect(hauToPhan('1705778')).toBeNull()
    expect(hauToPhan('1705778.')).toBeNull()
    expect(hauToPhan(null)).toBeNull()
  })

  it('tenPhan: cắt ở " - " đầu tiên, trống thì lấy dự phòng', () => {
    expect(tenPhan('Khung ngồi - Ghế Hali dây dù màu đen', 'P1')).toBe('Khung ngồi')
    expect(tenPhan('Bộ phụ kiện (A-C) - Ghế Hali', 'FIX')).toBe('Bộ phụ kiện (A-C)')
    expect(tenPhan('Chân Bàn Hali 235cm', 'P2')).toBe('Chân Bàn Hali 235cm')
    expect(tenPhan('', 'P3')).toBe('P3')
  })

  it('gomManh: gom theo hậu tố qua nhiều lệnh, bỏ dòng SP nguyên chiếc', () => {
    const g = gomManh([
      m('1705778.P1', 'Khung ngồi - Ghế', 20),
      m('1705778.P2', 'Khung đế - Ghế', 86),
      m('1705777.11', 'Ghế nguyên chiếc', 5),
      m('1705778.P1', 'Khung ngồi - Ghế', 4, '07'),
    ])
    expect(g.map((x) => [x.phan, x.qty, x.lenh.join(',')])).toEqual([
      ['P1', 24, '03,07'],
      ['P2', 86, '03'],
    ])
  })

  it('manhChoChia: bỏ mảnh đã có cụm cùng mã (không phân biệt hoa thường)', () => {
    const g = gomManh([
      m('1.P1', 'A - x', 1),
      m('1.P2', 'B - x', 1),
      m('1.FIX', 'C - x', 1),
    ])
    const cho = manhChoChia(g, [
      { customer_part_code: 'p1' },
      { customer_part_code: null },
    ])
    expect(cho.map((x) => x.phan)).toEqual(['P2', 'FIX'])
  })

  it('tenCumKhongTrung: trùng tên cụm đã có thì gắn mã phần', () => {
    expect(tenCumKhongTrung('Nệm tựa', 'P9', ['Nệm  tựa', 'Chân'])).toBe('Nệm tựa (P9)')
    expect(tenCumKhongTrung('Khung tay', 'P12', ['Nệm tựa'])).toBe('Khung tay')
  })
})

describe('ghepCum', () => {
  const pid = new Map([['CH0213HG-IR', 'sp1']])
  const cl = [
    { id: 'c1', product_id: 'sp1', customer_part_code: 'P1' },
    { id: 'c2', product_id: 'sp1', customer_part_code: null },
  ]
  const d = (id: string, code: string, cluster_id: string | null = null) => ({
    id,
    product_code: 'CH0213HG-IR',
    customer_item_code: code,
    cluster_id,
  })

  it('nối mảnh có cụm cùng mã phần; mảnh chưa có cụm giữ null', () => {
    expect(ghepCum([d('a', '1705777.p1'), d('b', '1705777.P3')], pid, cl)).toEqual([
      { id: 'a', cluster_id: 'c1' },
    ])
  })

  it('đã nối đúng thì không đổi; cụm bỏ mã thì gỡ về null', () => {
    expect(ghepCum([d('a', '1705777.P1', 'c1')], pid, cl)).toEqual([])
    expect(ghepCum([d('a', '1705777.P1', 'c1')], pid, [cl[1]])).toEqual([
      { id: 'a', cluster_id: null },
    ])
  })

  it('SP nguyên chiếc (.11) hoặc mã HG lạ không nối', () => {
    expect(
      ghepCum(
        [d('a', '1705777.11'), { ...d('b', '1.P1'), product_code: 'XX' }],
        pid,
        cl,
      ),
    ).toEqual([])
  })
})
