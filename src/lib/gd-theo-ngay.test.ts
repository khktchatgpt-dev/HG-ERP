import { describe, expect, it } from 'vitest'
import type { HangDem } from './dem-gop-dot'
import type { SlLanGhi } from './gd-san-luong'
import { congO, docKhoang, dungTheoNgay, spThem } from './gd-theo-ngay'

const h = (ten: string, needed: number, done: number): HangDem => ({
  ma: 'A',
  level: 'cluster',
  unit: 'cụm',
  cum: null,
  ten,
  khoa: ten,
  ids: [ten],
  bo: 100,
  cd: { han: { needed, done } },
})

describe('khoảng ngày', () => {
  const t = '2026-12-28'
  it('một đầu là một ngày, ngược thì đảo, sai hoặc chưa tới thì bỏ', () => {
    expect(docKhoang('2026-12-22', undefined, t)).toEqual({ tu: '2026-12-22', den: '2026-12-22' }) // prettier-ignore
    expect(docKhoang(undefined, '2026-12-22', t)).toEqual({ tu: '2026-12-22', den: '2026-12-22' }) // prettier-ignore
    expect(docKhoang('2026-12-22', '2026-12-20', t)).toEqual({ tu: '2026-12-20', den: '2026-12-22' }) // prettier-ignore
    expect(docKhoang('2026-02-31', undefined, t)).toBeNull()
    expect(docKhoang('2026-12-29', undefined, t)).toBeNull()
  })
})

describe('sản phẩm đủ thêm', () => {
  it('chỉ ra sản phẩm khi đủ mọi cụm', () => {
    const truoc = [h('Chân', 200, 0), h('Giằng', 100, 0)]
    const ngay1 = [h('Chân', 200, 100), h('Giằng', 100, 0)]
    const ngay2 = [h('Chân', 200, 100), h('Giằng', 100, 80)]
    expect(spThem(truoc, ngay1, 'han', 100)).toBe(0)
    expect(spThem(ngay1, ngay2, 'han', 100)).toBe(50)
  })
  it('điều chỉnh giảm thì âm; ghi dư không tính thêm; không đi qua thì null', () => {
    expect(spThem([h('Chân', 200, 100)], [h('Chân', 200, 60)], 'han', 100)).toBe(-20)
    expect(spThem([h('Chân', 200, 200)], [h('Chân', 200, 300)], 'han', 100)).toBe(0)
    expect(spThem([], [h('Chân', 200, 60)], 'son', 100)).toBeNull()
  })
})

describe('bảng theo ngày', () => {
  const g = (qty: number, x: Partial<SlLanGhi> = {}): SlLanGhi => ({
    ngay: '2026-12-22',
    qty,
    cd: 'han',
    nguon: 'to',
    noi: 'Tổ Hàn',
    don_vi: 'cụm',
    lsx: { id: 'L', code: '02' },
    ma: 'A',
    cum: 'Chân',
    loi: 0,
    ...x,
  })
  const b = dungTheoNgay(
    [g(10), g(5), g(7, { cum: 'Giằng' }), g(3, { ma: 'B' }), g(99, { cd: 'phoi', don_vi: 'chi tiết' }), g(1, { lsx: { id: 'K', code: '01' } })], // prettier-ignore
    (_, ma) => ({ ten: `Ghế ${ma}`, sl: 100, don_vi: 'cái' }),
    (_, ma, cd) => (cd === 'han' ? (ma === 'A' ? 4 : 2) : null),
  )
  it('cộng theo lệnh, mã, cụm; không cộng cụm với chi tiết', () => {
    expect(b.map((x) => x.code)).toEqual(['01', '02'])
    const l = b[1]
    expect(l.o.han).toEqual({ sp: 6, ghi: [{ don_vi: 'cụm', qty: 25 }] })
    expect(l.o.phoi).toEqual({ sp: null, ghi: [{ don_vi: 'chi tiết', qty: 99 }] })
    expect(l.ma[0]).toMatchObject({ ma: 'A', ten: 'Ghế A', sl: 100 })
    expect(l.ma[0].cum.map((c) => [c.ten, c.o.han?.ghi[0].qty])).toEqual([
      ['Chân', 15],
      ['Giằng', 7],
    ])
  })
  it('cộng cả bảng không sửa số của từng dòng', () => {
    expect(congO(b).han.ghi[0].qty).toBe(26)
    expect(congO(b).han.ghi[0].qty).toBe(26)
  })
})
