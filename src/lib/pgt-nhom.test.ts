import { describe, expect, it } from 'vitest'
import { chonNhom, gomNhom, raiSo, tickNhom, type NhomRow } from './pgt-nhom'

const R = (o: Partial<NhomRow>): NhomRow => ({
  component_id: 'x',
  product_code: 'SP1',
  cluster: null,
  name: 'Cụm chân',
  kind: 'assembly',
  unit: 'cụm',
  dot: null,
  dot_date: null,
  need: 10,
  done: 10,
  shipped: 0,
  on_hand: 10,
  ...o,
})

describe('gomNhom', () => {
  it('SP → cụm → đợt sớm trước, đợt không ngày xếp cuối', () => {
    const g = gomNhom([
      R({ component_id: 'a', dot: 'Còn lại' }),
      R({ component_id: 'b', dot: 'Xuất 23.11', dot_date: '2026-11-23' }),
      R({ component_id: 'c', name: 'Cụm mê ngồi', dot_date: '2026-11-11' }),
      R({ component_id: 'd', dot: 'Xuất 11.11', dot_date: '2026-11-11' }),
      R({ component_id: 'e', product_code: 'SP2' }),
    ])
    expect(g.map((s) => s.sp)).toEqual(['SP1', 'SP2'])
    expect(g[0].cums.map((c) => c.cum)).toEqual(['Cụm chân', 'Cụm mê ngồi'])
    expect(g[0].cums[0].rows.map((r) => r.component_id)).toEqual(['d', 'b', 'a'])
    expect(g[0].cums[0]).toMatchObject({ motThu: true, unit: 'cụm', on_hand: 30 })
    expect(g[0]).toMatchObject({ on_hand: 40, unit: 'cụm' })
  })

  it('chi tiết gộp mọi đợt thành một dòng, khác quy cách thì tách', () => {
    const P = (o: Partial<NhomRow>) =>
      R({ kind: 'part', cluster: 'Cụm chân', unit: 'cái', ...o })
    const g = gomNhom([
      P({ component_id: 'a', name: 'Giằng', dot_date: '2026-11-23', on_hand: 4 }),
      P({ component_id: 'b', name: 'Bịt', dot_date: '2026-11-11' }),
      P({ component_id: 'c', name: 'Giằng', dot_date: '2026-11-11', on_hand: 6 }),
      P({ component_id: 'd', name: 'Giằng', spec: '40×20', on_hand: 1 }),
    ])
    const cts = g[0].cums[0].cts
    expect(cts.map((c) => [c.name, c.spec, c.rows.map((r) => r.component_id)])).toEqual([
      ['Bịt', null, ['b']],
      ['Giằng', null, ['c', 'a']],
      ['Giằng', '40×20', ['d']],
    ])
    expect(cts[1]).toMatchObject({ on_hand: 10, unit: 'cái' })
  })

  it('cụm chứa chi tiết khác tên → không gõ tổng; lẫn đơn vị → không cộng', () => {
    const g = gomNhom([
      R({
        component_id: 'a',
        kind: 'part',
        cluster: 'Cụm chân',
        name: 'Chân trước',
        unit: 'cái',
      }),
      R({
        component_id: 'b',
        kind: 'part',
        cluster: 'Cụm chân',
        name: 'Thanh giằng',
        unit: 'm',
      }),
    ])
    expect(g[0].cums[0]).toMatchObject({
      cum: 'Cụm chân',
      motThu: false,
      unit: null,
      need: 0,
    })
  })
})

describe('raiSo', () => {
  const rows = [
    { component_id: 'a', on_hand: 224 },
    { component_id: 'b', on_hand: 672 },
    { component_id: 'c', on_hand: 0 },
    { component_id: 'd', on_hand: 1120 },
  ]
  it('đợt sớm trước, mỗi dòng tối đa tồn, dòng tồn 0 bỏ qua', () => {
    expect(raiSo(rows, 1000)).toEqual({ a: 224, b: 672, d: 104 })
  })
  it('vượt tổng tồn → dư dồn vào dòng cuối', () => {
    expect(raiSo(rows, 2100)).toEqual({ a: 224, b: 672, d: 1204 })
  })
  it('hết tồn → rải theo số còn cần, đợt sớm trước', () => {
    const r2 = [
      { component_id: 'a', on_hand: 0, need: 24, shipped: 0 },
      { component_id: 'b', on_hand: 0, need: 16, shipped: 4 },
    ]
    expect(raiSo(r2, 30)).toEqual({ a: 24, b: 6 })
    expect(raiSo(r2, 40)).toEqual({ a: 24, b: 16 })
    expect(raiSo([{ ...r2[0], on_hand: 5 }, r2[1]], 10)).toEqual({ a: 10 })
  })
  it('0 / rỗng → không chọn dòng nào', () => {
    expect(raiSo(rows, 0)).toEqual({})
    expect(raiSo([], 5)).toEqual({})
  })
})

describe('chonNhom / tickNhom', () => {
  it('điền tồn dòng còn tồn, giữ số đã gõ', () => {
    const rows = [
      { component_id: 'a', on_hand: 5 },
      { component_id: 'b', on_hand: 0 },
    ]
    expect(chonNhom(rows, { a: '2' })).toEqual({ a: '2' })
    expect(chonNhom(rows, {})).toEqual({ a: '5' })
    expect(tickNhom(rows, { a: '5' })).toBe('mot_phan')
    expect(tickNhom(rows, {})).toBe('khong')
  })
  it('không dòng nào còn tồn → chọn hết, ô trống', () => {
    const rows = [
      { component_id: 'a', on_hand: 0 },
      { component_id: 'b', on_hand: 0 },
    ]
    const x = chonNhom(rows, {})
    expect(x).toEqual({ a: '', b: '' })
    expect(tickNhom(rows, x)).toBe('het')
  })
})
