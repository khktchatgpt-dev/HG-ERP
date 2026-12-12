import { describe, expect, it } from 'vitest'
import {
  bacCua,
  cayDuThieu,
  congSo,
  gopDuThieu,
  phanTram,
  soDong,
  theoCongDoan,
  trangO,
  type DtNguon,
} from './du-thieu'

const FIN = ['lap_rap', 'dong_goi']
const r = (o: Partial<DtNguon>): DtNguon => ({
  component_id: 'c',
  product_code: 'BN',
  cluster: 'Đố trước',
  name: 'Chốt',
  kind: 'part',
  unit: 'cái',
  dot: null,
  dot_date: null,
  need: 0,
  done: 0,
  shipped: 0,
  on_hand: 0,
  stage: 'phoi',
  ...o,
})

describe('du-thieu', () => {
  it('bậc đếm: chi tiết · cụm · bộ ở chặng thành phẩm', () => {
    expect(bacCua({ kind: 'part' }, 'phoi', FIN)).toBe('chi_tiet')
    expect(bacCua({ kind: 'assembly' }, 'han', FIN)).toBe('cum')
    expect(bacCua({ kind: 'assembly' }, 'lap_rap', FIN)).toBe('bo')
  })

  it('gộp mọi đợt TRƯỚC khi trừ (Q5: không chia đợt)', () => {
    // đợt 1 giao dư 10, đợt 2 thiếu 10 → theo tổng đơn là đủ
    const g = gopDuThieu(
      [
        r({ component_id: 'a', need: 100, done: 110, shipped: 110 }),
        r({ component_id: 'b', need: 100, done: 90, shipped: 90 }),
      ],
      FIN,
    )
    expect(g).toHaveLength(1)
    expect(soDong(g[0])).toMatchObject({ need: 200, thieu: 0, cho: 0, chua_lam: 0 })
  })

  it('còn thiếu = chờ giao + chưa làm khi xong ≤ cần', () => {
    const s = soDong({ bac: 'chi_tiet', need: 5456, done: 1961, shipped: 1961 })
    expect(s).toMatchObject({ thieu: 3495, cho: 0, chua_lam: 3495 })
    const t = soDong({ bac: 'cum', need: 100, done: 80, shipped: 50 })
    expect(t).toMatchObject({ thieu: 50, cho: 30, chua_lam: 20 })
    expect(t.cho + t.chua_lam).toBe(t.thieu)
  })

  it('làm dư không thành thiếu âm', () => {
    const s = soDong({ bac: 'chi_tiet', need: 10, done: 15, shipped: 12 })
    expect(s).toMatchObject({ thieu: 0, cho: 3, chua_lam: 0 })
  })

  it('cộng ô: chi tiết dư không bù chi tiết khác thiếu; tách bậc, bậc lớn trước', () => {
    const so = congSo([
      { bac: 'chi_tiet', need: 10, done: 20, shipped: 20 },
      { bac: 'chi_tiet', need: 10, done: 0, shipped: 0 },
      { bac: 'cum', need: 5, done: 5, shipped: 5 },
    ])
    expect(so.map((x) => x.bac)).toEqual(['cum', 'chi_tiet'])
    expect(so[1]).toMatchObject({ need: 20, thieu: 10, shipped: 20 })
    expect(so[0].thieu).toBe(0)
  })

  it('trạng thái ô + %', () => {
    const du = soDong({ bac: 'cum', need: 5, done: 5, shipped: 5 })
    expect(trangO(du)).toBe('du')
    expect(phanTram(du)).toBe(100)
    expect(trangO(soDong({ bac: 'cum', need: 5, done: 3, shipped: 1 }))).toBe('cho')
    expect(trangO(soDong({ bac: 'cum', need: 5, done: 0, shipped: 0 }))).toBe('chua')
    expect(trangO(soDong({ bac: 'cum', need: 5, done: 2, shipped: 2 }))).toBe('dang')
    expect(phanTram(soDong({ bac: 'cum', need: 0, done: 0, shipped: 0 }))).toBe(0)
  })

  it('theo công đoạn: công đoạn không có dòng thì không có ô', () => {
    const g = gopDuThieu(
      [r({ need: 4 }), r({ kind: 'assembly', name: 'Đố trước', stage: 'han', need: 2 })],
      FIN,
    )
    const o = theoCongDoan(g, ['phoi', 'han', 'son'])
    expect(Object.keys(o)).toEqual(['phoi', 'han'])
    expect(o.han[0].bac).toBe('cum')
  })

  it('cây mã → cụm → chi tiết, bộ tách riêng', () => {
    const g = gopDuThieu(
      [
        r({ name: 'Chốt', need: 4 }),
        r({ name: 'Ống', need: 8 }),
        r({ kind: 'assembly', name: 'Đố trước', stage: 'han', need: 2 }),
        r({
          kind: 'assembly',
          cluster: null,
          name: 'Thành phẩm',
          stage: 'lap_rap',
          need: 1,
        }),
      ],
      FIN,
    )
    const [m] = cayDuThieu(g)
    expect(m.product_code).toBe('BN')
    expect(m.bo).toHaveLength(1)
    expect(m.cums).toHaveLength(1)
    expect(m.cums[0].cum).toBe('Đố trước')
    expect(m.cums[0].cts.map((x) => x.name)).toEqual(['Chốt', 'Ống'])
    expect(m.cums[0].dong).toHaveLength(3)
  })
})

describe('C3 — còn thiếu đo bằng ĐÃ NHẬN ĐẠT (12/12/2026)', () => {
  it('giao 1.000, tổ sau nhận đạt 970 → thiếu 30, đang đi / chênh 30', () => {
    const s = soDong({
      bac: 'chi_tiet',
      need: 1000,
      done: 1000,
      shipped: 1000,
      nhan: 970,
    })
    expect(s.thieu).toBe(30)
    expect(s.dang_di).toBe(30)
    expect(s.cho).toBe(0)
  })
  it('dòng không mang số nhận → coi như giao là tới (dữ liệu cũ)', () => {
    expect(soDong({ bac: 'cum', need: 10, done: 8, shipped: 8 }).thieu).toBe(2)
  })
})
