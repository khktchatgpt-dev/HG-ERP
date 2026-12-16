import { describe, expect, it } from 'vitest'
import {
  catTienTo,
  gomTheoSp,
  gopO,
  maCanTra,
  maGoc,
  spInfoTheoMa,
  tenNgan,
  tienToChung,
} from './lsx-gom-sp'

const d = (
  product_code: string,
  customer_item_code: string | null,
  unit = 'cái',
  qty = 1,
) => ({
  product_code,
  customer_item_code,
  unit,
  qty,
})

describe('gomTheoSp', () => {
  it('SP một dòng đứng riêng, không có hàng đầu (Q1)', () => {
    const b = gomTheoSp([d('A', '1'), d('B', '2')])
    expect(b.map((x) => x.sp)).toEqual([null, null])
    expect(b.map((x) => x.lines.length)).toEqual([1, 1])
  })

  it('hàng bù: gom chi tiết, mã gốc trước dấu chấm, khác ĐVT thì không cộng (Q3)', () => {
    const b = gomTheoSp([
      d('CH0302HG-IR', '1705778.P1', 'cái', 20),
      d('CH0302HG-IR', '1705778.P2', 'cái', 86),
      d('CH0302HG-IR', '1705778.FIX', 'bộ', 75),
      d('CH0213HG-IR', '1705777.P1', 'cái', 6),
    ])
    expect(b).toHaveLength(2)
    expect(b[0].sp).toEqual({
      code: 'CH0302HG-IR',
      root: '1705778',
      count: 3,
      unit: null,
      qty: null,
    })
    expect(b[1].sp).toBeNull()
  })

  it('cùng ĐVT thì cộng SL (ROSCO tách theo đợt)', () => {
    const b = gomTheoSp([
      d('2722875', '2722875', 'cái', 224),
      d('2722875', '2722875', 'cái', 672),
    ])
    expect(b[0].sp).toMatchObject({ root: '2722875', unit: 'cái', qty: 896 })
  })

  it('dòng cùng SP nằm rời được kéo về khối của lần xuất hiện đầu', () => {
    const b = gomTheoSp([d('A', 'a.1'), d('B', 'b'), d('A', 'a.2')])
    expect(b.map((x) => x.lines.map((l) => l.customer_item_code))).toEqual([
      ['a.1', 'a.2'],
      ['b'],
    ])
  })

  it('dòng không mã SP không bị gom với nhau', () => {
    const b = gomTheoSp([d('', 'x'), d(' ', 'y')])
    expect(b.map((x) => x.sp)).toEqual([null, null])
  })
})

describe('maGoc', () => {
  it('khác gốc hoặc thiếu mã thì null', () => {
    expect(maGoc(['1.P1', '2.P1'])).toBeNull()
    expect(maGoc(['1.P1', null])).toBeNull()
    expect(maGoc(['1.P1', '1.FIX'])).toBe('1')
  })
})

describe('tenNgan (Q2)', () => {
  it('bỏ đuôi " - tên SP", giữ gạch nối không khoảng trắng', () => {
    expect(tenNgan('Khung ngồi - Ghế Hali dây dù màu đen')).toBe('Khung ngồi')
    expect(tenNgan('Bộ phụ kiện (A-C) - Ghế Hali')).toBe('Bộ phụ kiện (A-C)')
    expect(tenNgan('Chân Bàn Hali 235cm')).toBe('Chân Bàn Hali 235cm')
    expect(tenNgan(null)).toBe('')
  })
})

describe('spInfoTheoMa', () => {
  it('ưu tiên khớp đúng mã HG rồi mới tới mã khách', () => {
    const rows = [
      {
        code: 'X1',
        name: 'theo mã khách',
        image_file_id: null,
        customer_item_code: 'CH1',
      },
      { code: 'ch1', name: 'đúng mã', image_file_id: 'f', customer_item_code: null },
    ]
    expect(spInfoTheoMa(['CH1', 'ZZ'], rows)).toEqual({
      CH1: { name: 'đúng mã', image_file_id: 'f', customer_item_code: null },
    })
  })
})

describe('maCanTra', () => {
  it('chỉ mã có ≥ 2 dòng trong cùng nhóm', () => {
    expect(
      maCanTra([
        { lines: [d('A', '1'), d('A', '2'), d('B', '3')] },
        { lines: [d('B', '4')] },
      ]),
    ).toEqual(['A'])
  })
})

describe('phiếu in gộp ô (Q1–Q4, 16/12/2026)', () => {
  it('tienToChung: cắt ở " - " cuối của phần chung', () => {
    expect(
      tienToChung([
        'Hali Rope Chair, Black - HG - Seat frame',
        'Hali Rope Chair, Black - HG - Base frame',
        'Hali Rope Chair, Black - HG - Seat cushion',
      ]),
    ).toBe('Hali Rope Chair, Black - HG')
    expect(catTienTo('Hali Rope Chair, Black - HG - Seat frame', 'Hali Rope Chair, Black - HG')).toBe('Seat frame') // prettier-ignore
  })
  it('tienToChung: một tên, tên rỗng, hay không có " - " chung → null', () => {
    expect(tienToChung(['A - x'])).toBeNull()
    expect(tienToChung(['A - x', ''])).toBeNull()
    expect(tienToChung(['Chair seat', 'Chair base'])).toBeNull()
    // cắt ở " - " cuối của PHẦN CHUNG, không phải của từng tên
    expect(tienToChung(['A - B', 'A - B - C'])).toBe('A')
  })
  it('catTienTo: không bắt đầu bằng tiền tố thì giữ nguyên', () => {
    expect(catTienTo('Khác - x', 'A')).toBe('Khác - x')
    expect(catTienTo(' x ', null)).toBe('x')
  })
  it('gopO: gộp ô liền nhau cùng chữ, bỏ qua ô rỗng', () => {
    expect(gopO(['a', 'a', 'a', 'b', '', '', 'b'])).toEqual([3, 0, 0, 1, 1, 1, 1])
    expect(gopO([])).toEqual([])
    expect(gopO(['x'])).toEqual([1])
  })
  it('gopO: hàng đánh dấu mới không gộp vào hàng trên', () => {
    expect(gopO(['a', 'a', 'a', 'a'], [false, false, true, false])).toEqual([2, 0, 2, 0])
  })
})
