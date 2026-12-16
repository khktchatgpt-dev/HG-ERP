import { describe, expect, it } from 'vitest'
import { giuKhoa, gopBangTheoMa, khoaDong, lopCua, moTheoDot } from './gom-dot-ma'

type R = {
  id?: string | null
  production_order_line_id: string
  kind?: 'part' | 'assembly'
  cluster?: string | null
  name: string
  lop?: string | null
  qty?: number
  stages?: string[] | null
}
const r = (line: string, id: string | null, name: string, x: Partial<R> = {}): R => ({
  id,
  production_order_line_id: line,
  kind: 'part',
  cluster: null,
  name,
  ...x,
})
const lines = [
  { id: 'd1', product_code: 'SOFA' },
  { id: 'd2', product_code: 'SOFA' },
  { id: 'd3', product_code: 'SOFA' },
  { id: 'x1', product_code: 'BAN' },
]
const ten = (rows: readonly R[]) =>
  rows.map((x) => `${x.production_order_line_id}:${x.name}:${x.id ?? '-'}`)

describe('khoaDong', () => {
  it('không phân biệt hoa thường / khoảng trắng thừa — như máy chủ lúc ghép', () => {
    expect(khoaDong({ kind: 'part', cluster: ' Cụm  mê ', name: 'VIền tựa lưng' })).toBe(
      khoaDong({ kind: 'part', cluster: 'cụm mê', name: 'Viền tựa  lưng ' }),
    )
    expect(khoaDong({ kind: 'part', cluster: null, name: 'Chân' })).not.toBe(
      khoaDong({ kind: 'assembly', cluster: null, name: 'Chân' }),
    )
  })
})

describe('gopBangTheoMa', () => {
  it('các đợt giống nhau → một bảng trên đại diện, mỗi dòng nhớ id ở từng đợt', () => {
    const g = gopBangTheoMa(lines, [
      r('d1', 'a1', 'Chân'),
      r('d1', 'a2', 'Mê'),
      r('d2', 'b1', 'Chân'),
      r('d2', 'b2', 'Mê'),
      r('d3', 'c1', 'Chân'),
      r('d3', 'c2', 'Mê'),
      r('x1', 'x', 'Mặt'),
    ])
    expect([...g.gom]).toEqual([['d1', ['d2', 'd3']]])
    expect(ten(g.rows)).toEqual(['d1:Chân:a1', 'd1:Mê:a2', 'x1:Mặt:x'])
    expect([...g.thanhVien.get('a1')!]).toEqual([
      ['d1', 'a1'],
      ['d2', 'b1'],
      ['d3', 'c1'],
    ])
    expect(g.lopCuaId.get('c2')).toBe('a2')
    // Mã một đợt giữ nguyên, không mang lớp.
    expect(g.rows[2].lop).toBeUndefined()
  })

  it('các đợt LỆCH nhau vẫn gom: bảng là hợp các dòng, dòng thiếu ở đại diện có id trống', () => {
    // Sofa lệnh 02 ROSCO: đợt đầu đã dọn (đổi tên + bỏ dòng), các đợt sau còn bảng cũ.
    const g = gopBangTheoMa(lines, [
      r('d1', 'a1', 'Ống chân'),
      r('d1', 'a2', 'Viền mê ngoài'),
      r('d2', 'b1', 'Ống chân'),
      r('d2', 'b2', 'Viền mê ngồi'),
      r('d2', 'b3', 'Thanh dọc'),
      r('d3', 'c1', 'Ống chân'),
      r('d3', 'c2', 'Viền mê ngồi'),
    ])
    expect(g.gom.get('d1')).toEqual(['d2', 'd3'])
    // Dòng chỉ có ở đợt sau chèn ngay sau dòng đứng trước nó trong đợt đó.
    expect(ten(g.rows)).toEqual([
      'd1:Ống chân:a1',
      'd1:Viền mê ngồi:-',
      'd1:Thanh dọc:-',
      'd1:Viền mê ngoài:a2',
    ])
    expect(g.rows[1].lop).toBe('b2')
    expect([...g.thanhVien.get('b2')!.keys()]).toEqual(['d2', 'd3'])
    expect([...g.thanhVien.get('a2')!.keys()]).toEqual(['d1'])
  })

  it('số liệu của dòng bày lấy theo đợt ĐẦU có dòng đó', () => {
    const g = gopBangTheoMa(lines, [
      r('d1', 'a1', 'Chân', { qty: 4 }),
      r('d2', 'b1', 'Chân', { qty: 2 }),
      r('d2', 'b2', 'Mê', { qty: 1 }),
      r('d3', 'c2', 'Mê', { qty: 9 }),
    ])
    expect(g.rows.map((x) => x.qty)).toEqual([4, 1])
  })

  it('một đợt có hai dòng trùng tên → hai lớp, khớp theo thứ tự lặp', () => {
    const g = gopBangTheoMa(lines, [
      r('d1', 'a1', 'Pát'),
      r('d1', 'a2', 'Pát'),
      r('d2', 'b1', 'Pát'),
      r('d3', 'c1', 'Pát'),
      r('d3', 'c2', 'Pát'),
    ])
    expect(ten(g.rows)).toEqual(['d1:Pát:a1', 'd1:Pát:a2'])
    expect([...g.thanhVien.get('a1')!.values()]).toEqual(['a1', 'b1', 'c1'])
    expect([...g.thanhVien.get('a2')!.values()]).toEqual(['a2', 'c2'])
  })

  it('mọi đợt cùng trống → vẫn gom về dòng đầu (lệnh chưa có định mức)', () => {
    const g = gopBangTheoMa(lines, [])
    expect([...g.gom]).toEqual([['d1', ['d2', 'd3']]])
    expect(g.rows).toEqual([])
  })
})

describe('moTheoDot', () => {
  const goc = [
    r('d1', 'a1', 'Ống chân'),
    r('d1', 'a2', 'Viền mê ngoài'),
    r('d2', 'b1', 'Ống chân', { stages: ['phoi'] }),
    r('d2', 'b2', 'Viền mê ngồi'),
    r('d3', 'c1', 'Ống chân'),
    r('d3', 'c2', 'Viền mê ngồi'),
    r('x1', 'x', 'Mặt'),
  ]
  const g = gopBangTheoMa(lines, goc)

  it('mỗi dòng bày ra một dòng cho TỪNG đợt: đợt đã có thì mang id của nó, chưa có thì trống', () => {
    const { rows, nhap } = moTheoDot(g.rows, g)
    expect(nhap).toEqual([])
    expect(ten(rows)).toEqual([
      'x1:Mặt:x',
      'd1:Ống chân:a1',
      'd1:Viền mê ngồi:-',
      'd1:Viền mê ngoài:a2',
      'd2:Ống chân:b1',
      'd2:Viền mê ngồi:b2',
      'd2:Viền mê ngoài:-',
      'd3:Ống chân:c1',
      'd3:Viền mê ngồi:c2',
      'd3:Viền mê ngoài:-',
    ])
  })

  it('đổi tên dòng bày → đổi ở mọi đợt, id giữ nguyên (số đi theo)', () => {
    const sua = g.rows.map((x) =>
      x.name === 'Ống chân' ? { ...x, name: 'Ống chân Ø25' } : x,
    )
    const { rows } = moTheoDot(sua, g)
    expect(ten(rows).filter((t) => t.includes('Ø25'))).toEqual([
      'd1:Ống chân Ø25:a1',
      'd2:Ống chân Ø25:b1',
      'd3:Ống chân Ø25:c1',
    ])
  })

  it('đổi tên dòng cũ cho TRÙNG dòng mới (ở các đợt khác nhau) → nhập làm một, không đợt nào thêm dòng', () => {
    const sua = g.rows.map((x) =>
      x.name === 'Viền mê ngồi' ? { ...x, name: 'viền mê  ngoài' } : x,
    )
    const { rows, nhap } = moTheoDot(sua, g)
    // Dòng KHÔNG bị đổi tên là dòng nhận — dù nó đứng dưới: tên + số liệu của nó ở lại.
    expect(nhap.map(([x, y]) => [x.name, y.name])).toEqual([
      ['viền mê  ngoài', 'Viền mê ngoài'],
    ])
    // id từng đợt là của dòng đang có ở đợt đó — số của b2 / c2 không mất.
    expect(ten(rows).filter((t) => !t.startsWith('x1'))).toEqual([
      'd1:Ống chân:a1',
      'd1:Viền mê ngoài:a2',
      'd2:Ống chân:b1',
      'd2:Viền mê ngoài:b2',
      'd3:Ống chân:c1',
      'd3:Viền mê ngoài:c2',
    ])
  })

  it('đổi tên dòng MỚI cho trùng dòng cũ → dòng cũ (không đổi tên) nhận; cả hai cùng đổi → dòng trên nhận', () => {
    const veCu = g.rows.map((x) =>
      x.name === 'Viền mê ngoài' ? { ...x, name: 'Viền mê ngồi', qty: 9 } : x,
    )
    const a = moTheoDot(veCu, g)
    expect(a.nhap.map(([x, y]) => [x.qty ?? null, y.name])).toEqual([[9, 'Viền mê ngồi']])
    expect(
      a.rows.filter((x) => x.name === 'Viền mê ngồi').map((x) => x.qty ?? null),
    ).toEqual([null, null, null])

    const caHai = g.rows.map((x) =>
      x.name === 'Viền mê ngồi'
        ? { ...x, name: 'Viền mê', qty: 1 }
        : x.name === 'Viền mê ngoài'
          ? { ...x, name: 'Viền mê', qty: 2 }
          : x,
    )
    const b = moTheoDot(caHai, g)
    expect(b.nhap.map(([x, y]) => [x.qty, y.qty])).toEqual([[2, 1]])
    expect(ten(b.rows).filter((t) => t.includes('Viền mê'))).toEqual([
      'd1:Viền mê:a2',
      'd2:Viền mê:b2',
      'd3:Viền mê:c2',
    ])
  })

  it('hai dòng trùng tên CÙNG có ở một đợt thì không nhập (đợt đó có hai dòng thật)', () => {
    const g2 = gopBangTheoMa(lines, [
      r('d1', 'a1', 'Pát'),
      r('d1', 'a2', 'Pát'),
      r('d2', 'b1', 'Pát'),
    ])
    const { rows, nhap } = moTheoDot(g2.rows, g2)
    expect(nhap).toEqual([])
    expect(ten(rows)).toEqual([
      'd1:Pát:a1',
      'd1:Pát:a2',
      'd2:Pát:b1',
      'd2:Pát:-',
      'd3:Pát:-',
      'd3:Pát:-',
    ])
  })

  it('dòng mới thêm (chưa có lớp) vào mọi đợt với id trống, kể cả khi gõ trùng tên', () => {
    const moi: R = r('d1', null, 'Ống chân')
    const { rows, nhap } = moTheoDot([...g.rows, moi], g)
    expect(nhap).toEqual([])
    expect(ten(rows).filter((t) => t.includes('Ống chân'))).toEqual([
      'd1:Ống chân:a1',
      'd1:Ống chân:-',
      'd2:Ống chân:b1',
      'd2:Ống chân:-',
      'd3:Ống chân:c1',
      'd3:Ống chân:-',
    ])
  })

  it('bỏ một dòng bày → id của nó ở MỌI đợt vắng khỏi bộ đem lưu (máy chủ xoá cả)', () => {
    const { rows } = moTheoDot(
      g.rows.filter((x) => x.name !== 'Viền mê ngồi'),
      g,
    )
    const ids = rows.map((x) => x.id)
    expect(ids).not.toContain('b2')
    expect(ids).not.toContain('c2')
  })

  it('rieng: dòng đang có ở đợt nào giữ phần riêng của đợt đó (lộ trình), đợt thiếu lấy của dòng bày', () => {
    const { rows } = moTheoDot(g.rows, g, {
      rieng: (id) => ({ stages: goc.find((x) => x.id === id)?.stages ?? null }),
    })
    const chan = rows.filter((x) => x.name === 'Ống chân')
    expect(chan.map((x) => x.stages)).toEqual([null, ['phoi'], null])
  })

  it('giuNguyen: mã không ai sửa gửi lại nguyên bộ gốc — không tự thêm dòng cho đợt đang lệch', () => {
    const { rows } = moTheoDot(g.rows, g, {
      giuNguyen: (dd) =>
        dd === 'd1' ? goc.filter((x) => x.production_order_line_id !== 'x1') : null,
    })
    expect(ten(rows)).toEqual(ten([goc[6], ...goc.slice(0, 6)]))
  })

  it('sau Lưu chưa kịp nhận bảng mới: hai dòng bày cũ nay cùng một lớp vẫn chỉ ra một dòng mỗi đợt', () => {
    // Bảng trên lệnh sau khi nhập "Viền mê ngồi" vào "Viền mê ngoài".
    const sau = gopBangTheoMa(lines, [
      r('d1', 'a1', 'Ống chân'),
      r('d1', 'a2', 'Viền mê ngoài'),
      r('d2', 'b1', 'Ống chân'),
      r('d2', 'b2', 'Viền mê ngoài'),
      r('d3', 'c1', 'Ống chân'),
      r('d3', 'c2', 'Viền mê ngoài'),
    ])
    const banNhapCu = g.rows.map((x) =>
      x.name === 'Viền mê ngồi' ? { ...x, name: 'Viền mê ngoài' } : x,
    )
    const { rows, nhap } = moTheoDot(banNhapCu, sau)
    expect(nhap).toHaveLength(1)
    expect(
      rows.filter((x) => x.production_order_line_id === 'd2').map((x) => x.id),
    ).toEqual(['b1', 'b2'])
  })
})

describe('lopCua + giuKhoa', () => {
  it('khoá lớp cũ (id một thành viên) vẫn dò ra lớp của bảng vừa tải lại', () => {
    const g = gopBangTheoMa(lines, [r('d1', 'a1', 'Chân'), r('d2', 'b1', 'Chân')])
    expect(lopCua({ lop: 'b1' }, g)).toBe('a1')
    expect(lopCua({ id: 'a1' }, g)).toBe('a1')
    expect(lopCua({ id: null, lop: null }, g)).toBeNull()
  })

  it('bảng mới nhận lại khoá React của dòng cũ: theo lớp, dòng vừa thêm thì theo tên', () => {
    type K = R & { key: string }
    const g = gopBangTheoMa(lines, [
      r('d1', 'a1', 'Chân'),
      r('d2', 'b1', 'Chân'),
      r('d1', 'n1', 'Mê'),
      r('d2', 'n2', 'Mê'),
    ])
    const cu: K[] = [
      { ...r('d1', null, 'Chân', { lop: 'b1' }), key: 'k1' },
      { ...r('d1', null, 'Mê'), key: 'k2' },
    ]
    const moi: K[] = g.rows.map((x, i) => ({ ...x, key: `m${i}` }))
    expect(giuKhoa(cu, moi, g).map((x) => `${x.name}:${x.key}`)).toEqual([
      'Chân:k1',
      'Mê:k2',
    ])
  })
})
