import { describe, expect, it } from 'vitest'
import {
  bangCongDoan,
  chanCot,
  congTheoDv,
  conTon,
  cotTon,
  dinhCot,
  gopTon,
  tachLenh,
  maTran,
  nhanHan,
  nhomCongDoan,
  tiLe,
  xepTheoHan,
  type TonNguon,
} from './ton-btp'
import { tomChoGiao } from './pgt-cho-giao'

const dong = (p: Partial<TonNguon>): TonNguon => ({
  lsx_id: 'L1',
  lsx_code: '02/26-27',
  customer_name: 'ROSCO',
  stage: 'han',
  component_id: 'c1',
  product_code: 'SP1',
  cluster: null,
  name: 'CỤM MÊ',
  kind: 'assembly',
  unit: null,
  dot: null,
  dot_date: null,
  need: 0,
  done: 0,
  shipped: 0,
  on_hand: 0,
  dang_giao: 0,
  ...p,
})

describe('gopTon', () => {
  it('gộp mọi đợt của cùng một cụm; tồn = khả dụng + đang giao đi', () => {
    const [d, ...rest] = gopTon([
      dong({
        component_id: 'a',
        dot: 'Đợt 1',
        done: 100,
        shipped: 60,
        on_hand: 40,
        dang_giao: 20,
      }),
      dong({ component_id: 'b', dot: 'Đợt 2', done: 50, shipped: 0, on_hand: 50 }),
    ])
    expect(rest).toHaveLength(0)
    expect(d).toMatchObject({
      done: 150,
      kha_dung: 90,
      cho_giao: 90,
      dang_giao: 20,
      ton: 110,
      unit: 'cụm',
    })
  })

  it('chờ giao cộng TỪNG đợt dương — khớp tab Chờ giao, không bù trừ đợt âm', () => {
    const rows = [
      dong({ component_id: 'a', on_hand: 30, done: 30 }),
      dong({ component_id: 'b', on_hand: -10, done: 0, shipped: 10 }),
    ]
    const [d] = gopTon(rows)
    expect(d.kha_dung).toBe(20)
    expect(d.cho_giao).toBe(30)
    expect(tomChoGiao(rows.map((r) => ({ ...r, next_stage: null })))?.ton).toEqual([
      ['cụm', 30],
    ])
  })

  it('khác lệnh / khác công đoạn là dòng khác', () => {
    const xs = gopTon([
      dong({ on_hand: 1 }),
      dong({ stage: 'nguoi', on_hand: 1 }),
      dong({ lsx_id: 'L2', on_hand: 1 }),
    ])
    expect(xs).toHaveLength(3)
  })

  it('conTon: chỉ dòng còn khả dụng hoặc đang giao đi', () => {
    const [a, b, c] = gopTon([
      dong({ component_id: 'x', name: 'A', done: 5, shipped: 5, on_hand: 0 }),
      dong({
        component_id: 'y',
        name: 'B',
        done: 5,
        shipped: 5,
        on_hand: 0,
        dang_giao: 5,
      }),
      dong({ component_id: 'z', name: 'C', done: 5, on_hand: 5 }),
    ])
    expect([conTon(a), conTon(b), conTon(c)]).toEqual([false, true, true])
  })
})

describe('bangCongDoan', () => {
  it('một hàng mỗi (công đoạn × đơn vị), phiếu chờ ghi ở hàng đầu, giữ thứ tự danh mục', () => {
    const rows = gopTon([
      dong({
        stage: 'phoi',
        kind: 'part',
        name: 'Ống',
        done: 500,
        on_hand: 300,
        shipped: 200,
        dang_giao: 100,
      }),
      dong({ stage: 'son', component_id: 's1', done: 40, on_hand: 40 }),
      dong({
        stage: 'son',
        component_id: 's2',
        kind: 'part',
        name: 'Tấm gỗ',
        done: 8,
        on_hand: 8,
      }),
    ])
    const b = bangCongDoan(
      rows,
      ['phoi', 'han', 'son'],
      new Map([
        ['phoi', 2],
        ['han', 1],
      ]),
    )
    expect(b.map((r) => [r.stage, r.unit, r.ton, r.phieu_cho])).toEqual([
      ['phoi', 'cái', 400, 2],
      ['han', '', 0, 1],
      ['son', 'cụm', 40, 0],
      ['son', 'cái', 8, null],
    ])
    expect(b[0]).toMatchObject({ done: 500, cho_giao: 300, dang_giao: 100 })
  })

  it('congTheoDv không cộng dọc khác đơn vị', () => {
    const rows = gopTon([
      dong({ on_hand: 3 }),
      dong({ component_id: 'p', kind: 'part', name: 'Ống', on_hand: 7 }),
    ])
    expect(congTheoDv(rows, (r) => r.ton)).toEqual([
      ['cụm', 3],
      ['cái', 7],
    ])
  })
})

describe('Tồn BTP ba tầng', () => {
  const ds = gopTon([
    // lệnh L1 (02/26-27 ROSCO): SP1 phôi 2 chi tiết + hàn 1 cụm; SP2 sơn
    dong({
      component_id: 'p1',
      stage: 'phoi',
      kind: 'part',
      name: 'Chân',
      cluster: 'Cụm chân',
      done: 10,
      on_hand: 4,
    }),
    dong({
      component_id: 'p2',
      stage: 'phoi',
      kind: 'part',
      name: 'Giằng',
      cluster: 'Cụm chân',
      done: 10,
      on_hand: 6,
    }),
    dong({
      component_id: 'h1',
      stage: 'han',
      name: 'Cụm chân',
      done: 8,
      on_hand: 3,
      dang_giao: 2,
    }),
    dong({
      component_id: 's1',
      stage: 'son',
      product_code: 'SP2',
      name: 'Khung',
      done: 5,
      on_hand: 5,
    }),
    // lệnh L2: hàn giao quá (âm), phôi đã giao hết
    dong({
      lsx_id: 'L2',
      lsx_code: '01/26-27',
      component_id: 'h2',
      stage: 'han',
      name: 'Cụm mê',
      done: 4,
      shipped: 6,
      on_hand: -2,
    }),
    dong({
      lsx_id: 'L2',
      lsx_code: '01/26-27',
      component_id: 'p3',
      stage: 'phoi',
      kind: 'part',
      name: 'Nan',
      done: 3,
      shipped: 3,
      on_hand: 0,
    }),
  ])
  const stages = ['phoi', 'han', 'nguoi', 'son']

  it('cotTon: Q1 ẩn công đoạn không còn số, giữ thứ tự danh mục', () => {
    expect(cotTon(ds, stages, 'cho_giao').map((c) => c.key)).toEqual([
      'phoi|cái',
      'han|cụm',
      'son|cụm',
    ])
  })

  it('maTran tầng 1: một lệnh một hàng, ô = Σ chờ giao, đếm mã SP, cờ giao quá', () => {
    const t1 = maTran(
      ds,
      (d) => d.lsx_id,
      (d) => d.lsx_code,
      'cho_giao',
    )
    expect(t1.map((h) => h.nhan)).toEqual(['01/26-27', '02/26-27'])
    const [l2, l1] = t1
    expect(l1.o).toEqual({
      'phoi|cái': { qty: 10, am: false },
      'han|cụm': { qty: 3, am: false },
      'son|cụm': { qty: 5, am: false },
    })
    expect(l1.so_sp).toBe(2)
    // L2: hàn âm → ô 0 nhưng tô đỏ; phôi hết hàng → không có ô
    expect(l2.o).toEqual({ 'han|cụm': { qty: 0, am: true } })
    expect(chanCot(t1)).toEqual({ 'phoi|cái': 10, 'han|cụm': 3, 'son|cụm': 5 })
  })

  it('Q2 "Tồn" cộng cả đang giao đi', () => {
    const [, l1] = maTran(
      ds,
      (d) => d.lsx_id,
      (d) => d.lsx_code,
      'ton',
    )
    expect(l1.o['han|cụm'].qty).toBe(5)
  })

  it('tầng 2 lọc từ hàng tầng 1, gom theo mã SP', () => {
    const l1 = maTran(
      ds,
      (d) => d.lsx_id,
      (d) => d.lsx_code,
      'cho_giao',
    )[1]
    const t2 = maTran(
      l1.rows,
      (d) => d.product_code,
      (d) => d.product_code,
      'cho_giao',
    )
    expect(t2.map((h) => [h.nhan, h.o])).toEqual([
      ['SP1', { 'phoi|cái': { qty: 10, am: false }, 'han|cụm': { qty: 3, am: false } }],
      ['SP2', { 'son|cụm': { qty: 5, am: false } }],
    ])
  })

  it('nhomCongDoan tầng 3: nhóm theo công đoạn có tổng con', () => {
    const sp1 = ds.filter((d) => d.lsx_id === 'L1' && d.product_code === 'SP1')
    const g = nhomCongDoan(sp1, stages, 'cho_giao')
    expect(
      g.map((n) => [n.key, n.rows.map((d) => d.name), n.done, n.dang_giao, n.qty]),
    ).toEqual([
      ['phoi|cái', ['Chân', 'Giằng'], 20, 0, 10],
      ['han|cụm', ['Cụm chân'], 8, 2, 3],
    ])
    expect(sp1.every((d) => d.ct && d.key.endsWith(d.ct))).toBe(true)
  })
})

describe('Tồn BTP bản vẽ v2', () => {
  it('nhanHan: trễ / hôm nay / còn, theo ngày lịch', () => {
    expect(nhanHan('2026-10-10', '2026-12-10')).toEqual({ chu: 'trễ 61 ngày', tre: true })
    expect(nhanHan('2026-12-10', '2026-12-10')).toEqual({ chu: 'hạn hôm nay', tre: true })
    expect(nhanHan('2027-03-17', '2026-12-10')).toEqual({
      chu: 'còn 97 ngày',
      tre: false,
    })
    expect(nhanHan(null, '2026-12-10')).toBeNull()
  })
  it('xepTheoHan: sớm trước, không hạn cuối, hoà theo nhãn', () => {
    const hs = [
      { nhan: 'B', h: '2027-01-11' },
      { nhan: 'Z', h: null },
      { nhan: 'C', h: '2026-11-29' },
      { nhan: 'A', h: '2026-11-29' },
    ]
    expect(xepTheoHan(hs, (x) => x.h).map((x) => x.nhan)).toEqual(['A', 'C', 'B', 'Z'])
  })
  it('dinhCot + tiLe: tỉ lệ trong cột, ô nhỏ vẫn ≥ 1 %, âm = 0', () => {
    const d = dinhCot([
      { o: { a: { qty: 124969, am: false }, b: { qty: -5, am: true } } },
      { o: { a: { qty: 21400, am: false } } },
    ])
    expect(d).toEqual({ a: 124969 })
    expect(tiLe(21400, d.a)).toBe(17)
    expect(tiLe(10, d.a)).toBe(1)
    expect(tiLe(-5, d.b)).toBe(0)
  })
})

describe('Tồn BTP v2 · tầng dùng chung màn + Excel', () => {
  it('tachLenh: tách ở " - ", khách lấy đuôi mã', () => {
    expect(tachLenh('02/26-27 - ROSCO', 'ROSCO')).toEqual({
      ma: '02/26-27',
      khach: 'ROSCO',
    })
    expect(tachLenh('06/26-27 - MX', 'MERXX HANDELS GMBH')).toEqual({
      ma: '06/26-27',
      khach: 'MX',
    })
    expect(tachLenh('LSX-01', 'GIGA')).toEqual({ ma: 'LSX-01', khach: 'GIGA' })
  })
})
