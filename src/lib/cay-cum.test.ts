import { describe, expect, it } from 'vitest'
import { dungCay, gopDoan, slTrenCum, soSeBay, type DongCay } from './cay-cum'

const THU_TU = [
  'phoi',
  'han',
  'nguoi',
  'son',
  'lap_rap',
  'bao_bi',
  'dong_goi',
  'hoan_thien',
]

let n = 0
const dong = (x: Partial<DongCay>): DongCay => ({
  key: `k${++n}`,
  kind: 'part',
  cluster: null,
  name: 'x',
  group_code: 'FRAME',
  qty_per_unit: 1,
  first_stage: null,
  final_stage: null,
  stages: null,
  ...x,
})
const cum = (ten: string, soCum: number) =>
  dong({
    kind: 'assembly',
    cluster: ten,
    name: ten,
    qty_per_unit: soCum,
    first_stage: 'han',
  })
const ct = (ten: string, cumTen: string | null, sl: number, x: Partial<DongCay> = {}) =>
  dong({
    name: ten,
    cluster: cumTen,
    qty_per_unit: sl,
    final_stage: cumTen ? 'phoi' : null,
    ...x,
  })

/** TB0298HG-AL của lệnh 01 GIGA SAU khi sửa 15/12: 2 cụm, 6 chi tiết dừng ở Phôi. */
const tb0298 = () => [
  cum('CỤM CHÂN', 2),
  ct('Chân', 'CỤM CHÂN', 4),
  ct('Giằng chân bàn', 'CỤM CHÂN', 2),
  ct('Bịt đầu giằng', 'CỤM CHÂN', 4),
  cum('CỤM MẶT BÀN', 1),
  ct('Viền bàn', 'CỤM MẶT BÀN', 2),
  ct('Giằng bàn', 'CỤM MẶT BÀN', 1),
  ct('Pat đỡ kính', 'CỤM MẶT BÀN', 6),
  ct('Mặt bàn', null, 1, { group_code: 'PANEL' }),
  ct('Tán rút M6 x 15', null, 7, { group_code: 'NGU_KIM' }),
]

describe('slTrenCum', () => {
  it('SL/SP ÷ số cụm/SP, làm tròn 4 lẻ; thiếu số thì null', () => {
    expect(slTrenCum(4, 2)).toBe(2)
    expect(slTrenCum(1, 3)).toBe(0.3333)
    expect(slTrenCum(null, 2)).toBeNull()
    expect(slTrenCum(4, 0)).toBeNull()
    expect(slTrenCum(4, null)).toBeNull()
  })
})

describe('dungCay', () => {
  it('xếp cụm → chi tiết, SL/cụm suy; ngoài khung tách riêng', () => {
    const c = dungCay(tb0298())
    expect(
      c.cum.map((x) => [x.ten, x.chiTiet.map((y) => [y.dong.name, y.slCum])]),
    ).toEqual([
      [
        'CỤM CHÂN',
        [
          ['Chân', 2],
          ['Giằng chân bàn', 1],
          ['Bịt đầu giằng', 2],
        ],
      ],
      [
        'CỤM MẶT BÀN',
        [
          ['Viền bàn', 2],
          ['Giằng bàn', 1],
          ['Pat đỡ kính', 6],
        ],
      ],
    ])
    expect(c.roi).toEqual([])
    expect(c.ngoai.map((r) => r.name)).toEqual(['Mặt bàn', 'Tán rút M6 x 15'])
  })

  it('tên cụm khớp không phân biệt hoa thường / khoảng trắng', () => {
    const c = dungCay([cum('Cụm chân', 2), ct('Chân', '  cụm   CHÂN ', 4)])
    expect(c.cum[0].chiTiet.map((x) => x.dong.name)).toEqual(['Chân'])
  })

  it('chi tiết gõ tên cụm chưa có dòng CỤM → mồ côi, không rơi mất', () => {
    const c = dungCay([ct('Chân', 'Cụm chân', 4)])
    expect(c.cum).toEqual([])
    expect(c.moCoi.map((r) => r.name)).toEqual(['Chân'])
  })

  it('dòng CỤM trùng tên không rơi khỏi cây', () => {
    const c = dungCay([cum('Cụm chân', 2), cum('cụm chân', 1)])
    expect(c.cum).toHaveLength(1)
    expect(c.cumTrung.map((r) => r.cluster)).toEqual(['cụm chân'])
  })

  it('dòng thành phẩm (bắt đầu ở lắp ráp) không thành cụm', () => {
    const tp = dong({ kind: 'assembly', name: 'Thành phẩm', first_stage: 'lap_rap' })
    const c = dungCay([cum('Cụm chân', 2), tp])
    expect(c.cum.map((x) => x.ten)).toEqual(['Cụm chân'])
    expect(c.thanhPham).toEqual([tp])
  })
})

describe('soSeBay', () => {
  it('GIGA sau khi sửa: Phôi 6 chi tiết · Hàn–Sơn 2 cụm · thành phẩm 1 bộ', () => {
    const doan = gopDoan(soSeBay(tb0298(), { thuTu: THU_TU }))
    expect(doan.map((d) => [d.stages, d.chiTiet, d.cum, d.bo, d.le])).toEqual([
      [['phoi'], 6, 0, 0, 0],
      [['han', 'nguoi', 'son'], 0, 2, 0, 0],
      [['lap_rap', 'bao_bi', 'dong_goi', 'hoan_thien'], 0, 0, 1, 0],
    ])
    expect(doan[1].tenCum).toEqual(['CỤM CHÂN', 'CỤM MẶT BÀN'])
  })

  it('GIGA trước khi sửa (cụm có, chi tiết không dừng ở Phôi): Hàn lẻ 6 chi tiết', () => {
    const truoc = tb0298().map((r) =>
      r.kind === 'part' ? { ...r, cluster: null, final_stage: null } : r,
    )
    const han = soSeBay(truoc, { thuTu: THU_TU }).find((d) => d.stage === 'han')!
    expect([han.chiTiet, han.cum, han.le]).toEqual([6, 2, 6])
  })

  it('BOM phẳng (không cụm thật): từ Hàn là cụm mặc nhiên, không cảnh báo lẻ', () => {
    const rows = [ct('Chân', null, 4), ct('Giằng', null, 2)]
    const ds = soSeBay(rows, { thuTu: THU_TU })
    const han = ds.find((d) => d.stage === 'han')!
    expect([han.chiTiet, han.cum, han.le, han.tenCum]).toEqual([
      0,
      1,
      0,
      ['Cụm khung (mặc nhiên)'],
    ])
    expect(ds.find((d) => d.stage === 'phoi')!.chiTiet).toBe(2)
  })

  it('gom đợt: dòng trùng kind·cụm·tên đếm một (như khoá gom của Ghi sản lượng)', () => {
    const rows = [...tb0298(), ...tb0298()]
    const phoi = soSeBay(rows, { thuTu: THU_TU }).find((d) => d.stage === 'phoi')!
    expect(phoi.chiTiet).toBe(6)
  })

  it('không join (cấu hình không đếm cụm) → không cảnh báo lẻ', () => {
    const rows = [cum('Cụm chân', 2), ct('Chân', null, 4)]
    const han = soSeBay(rows, {
      thuTu: THU_TU,
      counting: { join: null, finish: ['lap_rap'] },
    }).find((d) => d.stage === 'han')!
    expect(han.le).toBe(0)
  })

  it('mã rỗng → không bày gì', () => {
    expect(soSeBay([])).toEqual([])
  })
})
