import { describe, expect, it } from 'vitest'
import {
  baoTruTheoDong,
  coDauVao,
  dauVaoTheoSp,
  gopDauVao,
  seTru,
  trangThaiCon,
  type DauVaoNhomVao,
  type DongGo,
} from './dau-vao-ghep'

const con = (key: string, received: number | null, total: number) => ({
  key,
  name: key,
  spec: null,
  unit: 'cái',
  received,
  total,
})
const nhom = (
  o: Partial<DauVaoNhomVao> & Pick<DauVaoNhomVao, 'cons'>,
): DauVaoNhomVao => ({
  lsx_id: 'L',
  product_code: 'BN0229HG-IR',
  stage: 'han',
  key: 'cum me',
  ten: 'Cụm mê',
  unit: 'cụm',
  can: 5456,
  ghi: 3233,
  ...o,
})

describe('gopDauVao — số thật BN0229HG-IR 11/12/2026', () => {
  it('Cụm mê: đã dùng = ghi × ĐM, ráp thêm theo chi tiết chậm nhất', () => {
    const [n] = gopDauVao([
      nhom({
        cons: [
          con('Thanh LK chân trước', 11256, 2 * 5456),
          con('Pat LK mê-chân sau', 8065, 2 * 5456),
          con('Viền tựa lưng', 4250, 5456),
        ],
      }),
    ])
    const tlk = n.cons[0]
    expect(tlk).toMatchObject({ dm: 2, nhan: 11256, dung: 6466, con: 4790, du_cho: 2395 })
    expect(n.cons[1]).toMatchObject({ con: 1599, du_cho: 799 })
    expect(n.rap_them).toBe(799)
    expect(n.cham).toBe('Pat LK mê-chân sau')
    expect(n.so_thieu).toBe(0)
  })

  it('âm khi đã có nhận = thiếu; ráp thêm null (Q2)', () => {
    const [n] = gopDauVao([
      nhom({
        key: 'do truoc',
        ten: 'Đố trước',
        ghi: 3750,
        cons: [con('Chốt Liên kết', 1961, 5456), con('Bịt đầu chốt', 5628, 5456)],
      }),
    ])
    expect(n.cons[0]).toMatchObject({ con: -1789, du_cho: null, trang_thai: 'thieu' })
    expect(n.rap_them).toBeNull()
    expect(n.so_thieu).toBe(1)
  })

  it('âm mà chưa nhận gì = chưa thấy về (Q4)', () => {
    const [n] = gopDauVao([
      nhom({ ghi: 672, can: 672, cons: [con('Giằng bắt pát xoay', 0, 4 * 672)] }),
    ])
    expect(n.cons[0].trang_thai).toBe('chua_ve')
    expect(n.so_chua_ve).toBe(1)
    expect(n.so_thieu).toBe(0)
    expect(n.rap_them).toBeNull()
  })

  it('gộp mọi dòng SP cùng mã (không chia đợt); đã dùng theo tỉ lệ từng dòng', () => {
    const [n] = gopDauVao([
      nhom({ can: 100, ghi: 50, cons: [con('A', 200, 200)] }),
      nhom({ can: 300, ghi: 0, cons: [con('A', 100, 600)] }),
    ])
    expect(n.can).toBe(400)
    expect(n.ghi).toBe(50)
    expect(n.cons[0]).toMatchObject({
      dm: 2,
      nhan: 300,
      dung: 100,
      con: 200,
      du_cho: 100,
    })
    expect(n.rap_them).toBe(100)
  })

  it('ráp thêm kẹp trần cần − đã ghi (cùng trần headReceived)', () => {
    const [n] = gopDauVao([nhom({ can: 10, ghi: 8, cons: [con('A', 100, 10)] })])
    expect(n.cons[0].du_cho).toBe(92)
    expect(n.rap_them).toBe(2)
  })

  it('con không có khái niệm nhận (null) bị bỏ, nhóm rỗng không bày', () => {
    expect(gopDauVao([nhom({ cons: [con('A', null, 10)] })])).toEqual([])
  })
})

describe('trangThaiCon', () => {
  it('0 không phải âm', () => {
    expect(trangThaiCon(10, 0)).toBe('con')
    expect(trangThaiCon(0, 0)).toBe('con')
  })
})

describe('dauVaoTheoSp', () => {
  it('SP có chi tiết thiếu lên đầu, chỉ lệnh đang xem', () => {
    const ns = gopDauVao([
      nhom({ product_code: 'B', cons: [con('A', 10000, 5456)] }),
      nhom({ product_code: 'A', cons: [con('A', 1, 5456)] }),
      nhom({ lsx_id: 'X', product_code: 'C', cons: [con('A', 1, 5456)] }),
    ])
    const sp = dauVaoTheoSp(ns, 'L', ['phoi', 'han'])
    expect(sp.map((s) => s.product_code)).toEqual(['A', 'B'])
    expect(sp[0].so_thieu).toBe(1)
    expect(sp[1]).toMatchObject({ so_du: 1 })
    expect(coDauVao(sp[1])).toBe(true)
    expect(coDauVao({ so_thieu: 0, so_chua_ve: 0, so_du: 0 })).toBe(false)
  })
})

describe('seTru — câu báo trước khi ghi', () => {
  it('trừ N × ĐM, báo con sẽ âm', () => {
    const [n] = gopDauVao([
      nhom({
        ghi: 3750,
        cons: [con('Chốt Liên kết', 1961, 5456), con('Ống chân', 100000, 2 * 5456)],
      }),
    ])
    expect(seTru(n, 300)).toEqual([
      { name: 'Chốt Liên kết', tru: 300, con_sau: -2089, am: true },
      { name: 'Ống chân', tru: 600, con_sau: 100000 - 7500 - 600, am: false },
    ])
  })
})

describe('baoTruTheoDong — dòng báo trước ở Ghi sản lượng', () => {
  const ns = gopDauVao([
    nhom({
      key: 'cum|đố trước',
      ten: 'Đố trước',
      ghi: 3750,
      cons: [con('Chốt Liên kết', 1961, 5456)],
    }),
    nhom({
      stage: 'lap_rap',
      key: 'bo',
      ten: 'Thành phẩm',
      ghi: 0,
      cons: [con('Cụm mê', 0, 5456)],
    }),
  ])
  const dong = (o: Partial<DongGo>): DongGo => ({
    lsx_id: 'L',
    product_code: 'BN0229HG-IR',
    kind: 'assembly',
    cluster: 'Đố  Trước',
    so: 100,
    ...o,
  })

  it('gom các đợt cùng mã + cụm (khoá cụm không phân biệt hoa thường), đạt + phế', () => {
    const r = baoTruTheoDong(ns, 'han', [dong({ so: 100 }), dong({ so: 200 })])
    expect(r).toHaveLength(1)
    expect(r[0].so).toBe(300)
    expect(r[0].tru[0]).toMatchObject({ tru: 300, con_sau: -2089, am: true })
  })

  it('dòng chi tiết, dòng 0, công đoạn khác, cụm không có nhóm → không báo', () => {
    expect(
      baoTruTheoDong(ns, 'han', [
        dong({ kind: 'part' }),
        dong({ so: 0 }),
        dong({ cluster: 'Cụm lạ' }),
      ]),
    ).toEqual([])
    expect(baoTruTheoDong(ns, 'phoi', [dong({})])).toEqual([])
  })

  it('dòng thành phẩm (không cụm) ở đầu chặng thành phẩm khớp nhóm bộ', () => {
    const r = baoTruTheoDong(ns, 'lap_rap', [dong({ cluster: null, so: 5 })])
    expect(r[0].n.ten).toBe('Thành phẩm')
    expect(r[0].tru[0]).toMatchObject({ tru: 5, am: true })
  })
})
