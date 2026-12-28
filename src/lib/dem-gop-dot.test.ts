import { describe, expect, it } from 'vitest'
import { demHang, sauHonTruoc, soGop } from './dem-gop-dot'
import type { KlLineIn } from './khoi-luong'
import { DEFAULT_COUNTING } from './stage-config'

const LO = ['phoi', 'han', 'nguoi']
const dot = (id: string, qty: number): KlLineIn => ({
  id,
  product_id: null,
  product_code: 'SOFA',
  product_name: 'Sofa',
  qty,
  unit: 'cái',
  comps: ['Chân giữa', 'Đố trước'].map((name) => ({
    id: `${id}-${name}`,
    production_order_line_id: id,
    kind: 'assembly' as const,
    name,
    stages: LO,
    first_stage: 'phoi',
    final_stage: 'nguoi',
    qty_per_unit: 1,
    dm_kg: null,
    pcs_per_bar: null,
    line_qty: qty,
  })),
})
const dem = (so: Record<string, number>) =>
  demHang(
    [dot('a', 100), dot('b', 50)],
    new Map(),
    new Map(Object.entries(so)),
    DEFAULT_COUNTING,
  )
const han = (so: Record<string, number>) => soGop(dem(so), 'han')[0]

describe('đếm gộp đợt', () => {
  it('làm trước cho đợt sau KHÔNG phải là dư', () => {
    expect(han({ 'a-Chân giữa|han': 150 })).toMatchObject({
      needed: 300,
      done: 150,
      xong: 150,
      du: 0,
    })
  })
  it('một cụm dư thì vẫn thấy dù cụm khác thiếu, và không được tính vào phần xong', () => {
    expect(han({ 'a-Chân giữa|han': 170, 'a-Đố trước|han': 10 })).toMatchObject({
      done: 180,
      xong: 160,
      du: 20,
    })
  })
  it('gộp hai đợt thành một hàng mỗi cụm', () => {
    const h = dem({ 'a-Chân giữa|han': 1, 'b-Chân giữa|han': 2 })
    const cg = h.filter((x) => x.ten === 'Chân giữa' && x.level === 'cluster')
    expect(cg).toHaveLength(1)
    expect(cg[0].cd.han).toEqual({ needed: 150, done: 3 })
  })
  it('hai chi tiết trùng tên trong một bảng không bị nhập làm một', () => {
    const l = dot('a', 10)
    l.comps = [l.comps[0], { ...l.comps[0], id: 'a-2' }]
    const h = demHang([l], new Map(), new Map([['a-2|han', 15]]), DEFAULT_COUNTING)
    expect(soGop(h, 'han')[0]).toMatchObject({ needed: 20, done: 15, xong: 10, du: 5 })
  })
  it('công đoạn sau hơn công đoạn trước tính theo từng cụm', () => {
    const h = dem({
      'a-Chân giữa|han': 5,
      'a-Chân giữa|nguoi': 8,
      'a-Đố trước|han': 50,
    })
    expect(sauHonTruoc(h, 'han', 'nguoi')).toBe(3)
  })
})
