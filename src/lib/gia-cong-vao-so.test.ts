import { describe, expect, it } from 'vitest'
import { datVaoSo, type DongLenhSo, type ThanhPhanSo } from './gia-cong-vao-so'

const MN = 'Cụm khung (mặc nhiên)'
const sum = (o: ReturnType<typeof datVaoSo>, id: string, stage: string) =>
  o.find((x) => x.component_id === id && x.stage === stage)?.qty ?? 0

// Dòng có cụm thật "Chân giữa" (2 cụm/SP) gồm chi tiết ống (4 ống/cụm).
const L1: DongLenhSo = {
  id: 'L1',
  product_code: 'SP1',
  qty: 100,
  virtual_stages: [],
  absorbed: [],
  finish: { id: 'fin:L1', route: ['lap_rap', 'dong_goi'] },
}
const C1: ThanhPhanSo[] = [
  {
    id: 'cum',
    line_id: 'L1',
    kind: 'assembly',
    name: 'Chân giữa',
    cluster: 'CG',
    total_needed: 200,
    route: ['han', 'son'],
    is_finish: false,
  },
  {
    id: 'ong',
    line_id: 'L1',
    kind: 'part',
    name: 'Ống',
    cluster: 'CG',
    total_needed: 800,
    route: ['phoi'],
    is_finish: false,
  },
  {
    id: 'tay',
    line_id: 'L1',
    kind: 'part',
    name: 'Tay',
    cluster: null,
    total_needed: 200,
    route: ['phoi', 'han'],
    is_finish: false,
  },
]

describe('datVaoSo', () => {
  it('phương án một cụm: dòng cụm nhận đạt, chi tiết trong cụm nhân tỉ lệ', () => {
    const o = datVaoSo(
      [
        {
          product_code: 'SP1',
          cluster_name: 'Chân giữa',
          stages: ['phoi', 'han'],
          dat: 50,
        },
      ],
      [L1],
      C1,
      MN,
    )
    expect(sum(o, 'cum', 'han')).toBe(50)
    expect(sum(o, 'cum', 'son')).toBe(0) // ngoài khoảng
    expect(sum(o, 'ong', 'phoi')).toBe(200) // 50 × 4
    expect(sum(o, 'tay', 'han')).toBe(0) // không thuộc cụm
  })

  it('cả SP: mọi thành phần trong khoảng + dòng thành phẩm', () => {
    const o = datVaoSo(
      [
        {
          product_code: 'SP1',
          cluster_name: null,
          stages: ['han', 'son', 'lap_rap'],
          dat: 10,
        },
      ],
      [L1],
      C1,
      MN,
    )
    expect(sum(o, 'cum', 'han')).toBe(20) // 2 cụm/SP
    expect(sum(o, 'tay', 'han')).toBe(20)
    expect(sum(o, 'ong', 'phoi')).toBe(0) // phôi ngoài khoảng
    expect(sum(o, 'fin:L1', 'lap_rap')).toBe(10)
    expect(sum(o, 'fin:L1', 'dong_goi')).toBe(0)
  })

  it('mã ở nhiều dòng: rót lần lượt, dư dồn dòng cuối', () => {
    const L2 = { ...L1, id: 'L2', qty: 30 }
    const L3 = { ...L1, id: 'L3', qty: 20 }
    const comps = [L2, L3].map((l): ThanhPhanSo => ({
      id: `f-${l.id}`,
      line_id: l.id,
      kind: 'part',
      name: 'Khung',
      cluster: null,
      total_needed: l.qty,
      route: ['han'],
      is_finish: false,
    }))
    const o = datVaoSo(
      [{ product_code: 'SP1', cluster_name: null, stages: ['han'], dat: 55 }],
      [L2, L3],
      comps,
      MN,
    )
    expect(sum(o, 'f-L2', 'han')).toBe(30)
    expect(sum(o, 'f-L3', 'han')).toBe(25) // 20 cần + 5 dư
  })

  it('cụm mặc nhiên: chi tiết bị gộp nhận số ở công đoạn của cụm mặc nhiên', () => {
    const L = {
      ...L1,
      id: 'LF',
      virtual_stages: ['han', 'son'],
      absorbed: ['a', 'b'],
      finish: null,
    }
    const comps: ThanhPhanSo[] = [
      { ...C1[2], id: 'a', line_id: 'LF', route: ['phoi'], total_needed: 100 },
      { ...C1[2], id: 'b', line_id: 'LF', route: ['phoi'], total_needed: 300 },
    ]
    const o = datVaoSo(
      [{ product_code: 'SP1', cluster_name: MN, stages: ['han'], dat: 40 }],
      [L],
      comps,
      MN,
    )
    expect(sum(o, 'a', 'han')).toBe(40)
    expect(sum(o, 'b', 'han')).toBe(120)
    expect(sum(o, 'a', 'phoi')).toBe(0)
  })

  it('đạt 0 hoặc mã không có trong lệnh: không ghi gì', () => {
    expect(
      datVaoSo(
        [
          { product_code: 'SP1', cluster_name: null, stages: ['han'], dat: 0 },
          { product_code: 'KHAC', cluster_name: null, stages: ['han'], dat: 9 },
        ],
        [L1],
        C1,
        MN,
      ),
    ).toEqual([])
  })
})
