import { describe, expect, it } from 'vitest'
import {
  laCaNhan,
  traDaiNgoai,
  chanPhuongAn,
  gomTheoMa,
  khoang,
  lenhDiNgoaiTron,
  maDiNgoaiTron,
  nhanDiem,
  phamViTuLenh,
  tenDiemGon,
  thamChieuDon,
  traDiemNgoai,
  xuongLam,
  type PhuongAn,
} from './lam-ngoai'

const stages = [
  { code: 'phoi', label: 'Phôi' },
  { code: 'han', label: 'Hàn' },
  { code: 'son', label: 'Sơn' },
  { code: 'dong_goi', label: 'Đóng gói' },
]

const lines = [
  {
    product_code: '2722875',
    product_name: 'Ghế xoay',
    unit: 'cái',
    qty: 5000,
    rows: [
      { tier: 'cluster', name: 'Cụm mê ngồi', qty_per_unit: 1 },
      { tier: 'cluster', name: 'Cụm chân', qty_per_unit: 2 },
      { tier: 'part', name: 'Ống', qty_per_unit: 4 },
    ],
  },
  {
    product_code: '2722875',
    product_name: 'Ghế xoay',
    unit: 'cái',
    qty: 3960,
    rows: [{ tier: 'cluster', name: 'Cụm mê ngồi', qty_per_unit: 1 }],
  },
  { product_code: 'BT-HG01', product_name: 'Bàn', unit: 'cái', qty: 352, rows: [] },
]

const pa = (o: Partial<PhuongAn>): PhuongAn => ({
  id: 'x',
  product_code: '2722875',
  cluster_name: 'Cụm mê ngồi',
  stage_from: 'han',
  stage_to: 'han',
  supplier_id: 's1',
  supplier_name: 'HT Tech',
  qty: null,
  due_date: null,
  po_id: null,
  po_code: null,
  note: null,
  auto_created: false,
  ...o,
})

describe('phamViTuLenh', () => {
  it('gộp đợt theo mã, cụm theo tên, cần = SL × cụm/SP', () => {
    const pv = phamViTuLenh(lines)
    expect(pv).toHaveLength(2)
    expect(pv[0]).toMatchObject({ product_code: '2722875', qty: 8960, dot: 2 })
    expect(pv[0].clusters).toEqual([
      { name: 'Cụm mê ngồi', qty_per_unit: 1, can: 8960 },
      { name: 'Cụm chân', qty_per_unit: 2, can: 17920 },
    ])
    expect(pv[1].clusters).toEqual([])
  })
})

describe('khoang', () => {
  it('theo thứ tự danh mục, ngược thì rỗng', () => {
    expect(khoang(stages, 'phoi', 'son')).toEqual(['phoi', 'han', 'son'])
    expect(khoang(stages, 'son', 'phoi')).toEqual([])
    expect(khoang(stages, 'han', 'han')).toEqual(['han'])
  })
})

describe('chanPhuongAn', () => {
  const phamVi = phamViTuLenh(lines)
  const base = {
    product_code: '2722875',
    cluster_names: ['Cụm mê ngồi'],
    stage_from: 'han',
    stage_to: 'han',
    supplier_id: 's2',
    qty: null as number | null,
  }
  it('hợp lệ → rỗng; nhiều điểm cho một cụm được (B1-5)', () => {
    expect(chanPhuongAn(base, { stages, phamVi, plans: [pa({})] })).toEqual([])
  })
  it('khoảng ngược', () => {
    expect(
      chanPhuongAn(
        { ...base, stage_from: 'son', stage_to: 'phoi' },
        { stages, phamVi, plans: [] },
      ),
    ).toContain('"Đến công đoạn" đứng trước "Từ công đoạn"')
  })
  it('trùng điểm + khoảng', () => {
    const r = chanPhuongAn(
      { ...base, supplier_id: 's1' },
      { stages, phamVi, plans: [pa({})] },
    )
    expect(r[0]).toMatch(/đã có phương án/)
  })
  it('SL vượt cần tính cả điểm khác có khoảng giao nhau', () => {
    const r = chanPhuongAn(
      { ...base, qty: 5000 },
      {
        stages,
        phamVi,
        plans: [pa({ qty: 4000 }), pa({ qty: 999, stage_from: 'son', stage_to: 'son' })],
      },
    )
    expect(r).toEqual([
      'Cụm mê ngồi: SL 5.000 + đã khai 4.000 ở điểm khác vượt cần 8.960',
    ])
  })
  it('cả SP: cần = SL SP', () => {
    const r = chanPhuongAn(
      {
        ...base,
        product_code: 'BT-HG01',
        cluster_names: null,
        stage_from: 'phoi',
        stage_to: 'dong_goi',
        qty: 400,
      },
      { stages, phamVi, plans: [] },
    )
    expect(r[0]).toMatch(/vượt cần 352/)
  })
  it('chế độ cụm mà không tick cụm nào', () => {
    expect(
      chanPhuongAn({ ...base, cluster_names: [] }, { stages, phamVi, plans: [] }),
    ).toContain('Chọn ít nhất một cụm')
  })
})

describe('xuongLam + maDiNgoaiTron + gomTheoMa', () => {
  const phamVi = phamViTuLenh(lines)
  it('có dòng theo thực tế → null; đủ số → cần − Σ', () => {
    expect(
      xuongLam(phamVi[0], 'Cụm mê ngồi', [pa({ qty: 8000 }), pa({ qty: null })]),
    ).toBeNull()
    expect(xuongLam(phamVi[0], 'Cụm mê ngồi', [pa({ qty: 8000 })])).toBe(960)
  })
  it('trọn SP chỉ khi Σ cả SP ≥ cần', () => {
    const can = new Map([
      ['BT-HG01', 352],
      ['2722875', 8960],
    ])
    const plans = [
      pa({ product_code: 'BT-HG01', cluster_name: null, qty: 352 }),
      pa({ cluster_name: null, qty: 100 }),
      pa({ cluster_name: 'Cụm mê ngồi', qty: 8960 }),
    ]
    expect([...maDiNgoaiTron(plans, can)]).toEqual(['BT-HG01'])
  })
  it('gom theo mã, bỏ mã không có phương án', () => {
    const g = gomTheoMa(phamVi, [pa({ product_code: 'BT-HG01', cluster_name: null })])
    expect(g.map((x) => x.pv.product_code)).toEqual(['BT-HG01'])
  })
})

describe('traDiemNgoai', () => {
  it('cả SP phủ mọi cụm; cụm chỉ phủ đúng cụm; ngoài khoảng thì rỗng', () => {
    const tra = traDiemNgoai(
      [
        pa({
          product_code: 'BT-HG01',
          cluster_name: null,
          stage_from: 'phoi',
          stage_to: 'son',
          supplier_name: 'Dragon',
        }),
        pa({ supplier_name: 'HT Tech' }),
        pa({ supplier_name: 'A.Thạch' }),
      ],
      stages,
    )
    expect(tra('BT-HG01', null, 'han')).toEqual(['Dragon'])
    expect(tra('BT-HG01', 'Cụm bất kỳ', 'son')).toEqual(['Dragon'])
    expect(tra('BT-HG01', null, 'dong_goi')).toEqual([])
    expect(tra('2722875', null, 'han')).toEqual([])
    expect(tra('2722875', 'Cụm mê ngồi', 'han')).toEqual(['HT Tech', 'A.Thạch'])
    expect(nhanDiem(tra('2722875', 'Cụm mê ngồi', 'han'))).toBe('2 điểm')
  })
})

describe('lenhDiNgoaiTron', () => {
  it('chỉ lệnh có MỌI mã đi ngoài cả SP đủ số', () => {
    const lines = [
      { production_order_id: 'A', product_code: 'BT-HG01', qty: 352 },
      { production_order_id: 'A', product_code: 'BT-HG02', qty: 1548 },
      { production_order_id: 'B', product_code: 'X', qty: 10 },
      { production_order_id: 'B', product_code: 'Y', qty: 10 },
    ]
    const plans = [
      { production_order_id: 'A', product_code: 'BT-HG01', cluster_name: null, qty: 352 },
      {
        production_order_id: 'A',
        product_code: 'BT-HG02',
        cluster_name: null,
        qty: 1548,
      },
      { production_order_id: 'B', product_code: 'X', cluster_name: null, qty: 10 },
    ]
    expect([...lenhDiNgoaiTron(plans, lines)]).toEqual(['A'])
  })
})

describe('thamChieuDon', () => {
  it('gom theo lệnh, nói mã + phạm vi', () => {
    const r = thamChieuDon([
      {
        production_order_id: 'A',
        lsx_code: '01/26-27 - BLACKIN',
        product_code: 'BT-HG01',
        cluster_name: null,
      },
      {
        production_order_id: 'A',
        lsx_code: '01/26-27 - BLACKIN',
        product_code: 'BT-HG02',
        cluster_name: null,
      },
    ])
    expect(r).toEqual([
      { lsx_id: 'A', lsx_code: '01/26-27 - BLACKIN', text: 'BT-HG01, BT-HG02 · cả SP' },
    ])
  })
})

describe('tenDiemGon', () => {
  it('bỏ tiền tố "Cá nhân —"', () => {
    expect(tenDiemGon('Cá nhân — Anh Cảnh')).toBe('Anh Cảnh')
    expect(tenDiemGon('Cá nhân - Viên')).toBe('Viên')
  })
  it('bỏ phần pháp nhân đứng đầu', () => {
    expect(tenDiemGon('CÔNG TY TNHH SẢN XUẤT VÀ XUẤT KHẨU DRAGON')).toBe('DRAGON')
    expect(tenDiemGon('CÔNG TY TNHH SẢN XUẤT THƯƠNG MẠI PHƯƠNG VY')).toBe('PHƯƠNG VY')
    expect(tenDiemGon('Gia công TTP')).toBe('Gia công TTP')
    expect(tenDiemGon('NAM GIANG')).toBe('NAM GIANG')
  })
})

describe('traDaiNgoai', () => {
  const st = ['phoi', 'han', 'nguoi', 'son', 'lap_rap'].map((code) => ({
    code,
    label: code,
  }))
  const pa = (
    id: string,
    cluster_name: string | null,
    stage_from: string,
    stage_to: string,
    supplier_name: string,
  ) => ({ id, product_code: 'CH1', cluster_name, stage_from, stage_to, supplier_name })
  const plans = [
    pa('a', 'C1', 'han', 'nguoi', 'Cá nhân — Anh Cảnh'),
    pa('b', 'C1', 'han', 'nguoi', 'Cá nhân — Viên'),
    pa('c', 'C2', 'son', 'son', 'CÔNG TY TNHH NAM GIANG'),
    pa('d', null, 'lap_rap', 'lap_rap', 'CÔNG TY TNHH SẢN XUẤT DRAGON'),
  ]
  const so = { a: { o_diem: 13 }, b: { o_diem: 5 }, c: { o_diem: -2 }, d: { o_diem: 12 } }
  const dai = traDaiNgoai(plans, so, st)

  it('gộp khoảng liền nhau cùng tập phương án thành một đoạn, cộng ở điểm theo điểm', () => {
    expect(dai('CH1', 'C1')).toEqual([
      {
        stages: ['han', 'nguoi'],
        diem: [
          { ten: 'Anh Cảnh', o_diem: 13 },
          { ten: 'Viên', o_diem: 5 },
        ],
      },
      { stages: ['lap_rap'], diem: [{ ten: 'DRAGON', o_diem: 0 }] },
    ])
  })
  it('ở điểm âm (lệch) không cộng vào dải', () => {
    expect(dai('CH1', 'C2')[0]).toEqual({
      stages: ['son'],
      diem: [{ ten: 'NAM GIANG', o_diem: 0 }],
    })
  })
  it('dòng mã chỉ tính phương án cả SP; số cả SP không ghi lên dòng cụm', () => {
    expect(dai('CH1', null)).toEqual([
      { stages: ['lap_rap'], diem: [{ ten: 'DRAGON', o_diem: 12 }] },
    ])
    expect(dai('XX', 'C1')).toEqual([])
  })
})

describe('laCaNhan', () => {
  it('"Cá nhân — …" là cá nhân, còn lại công ty', () => {
    expect(laCaNhan('Cá nhân — Anh Cảnh')).toBe(true)
    expect(laCaNhan('cá nhân - Viên')).toBe(true)
    expect(laCaNhan('CÔNG TY TNHH SẢN XUẤT DRAGON')).toBe(false)
    expect(laCaNhan('NAM GIANG')).toBe(false)
  })
})
