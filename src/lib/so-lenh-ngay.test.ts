import { describe, expect, it } from 'vitest'
import {
  demNgay,
  dsDot,
  dsMaHang,
  dungLuoi,
  gomTheoMa,
  KHONG_DOT,
  khoaO,
  mucMacDinh,
  phoiDuCho,
  type SlnLine,
  type SlnRow,
} from './so-lenh-ngay'

const NHAN: Record<string, string> = {
  phoi: 'Phôi',
  han: 'Hàn',
  nguoi: 'Nguội',
  son: 'Sơn',
}
const base = { thuTu: ['phoi', 'han', 'nguoi', 'son'], nhan: (s: string) => NHAN[s] ?? s }
const cum: SlnRow = {
  id: 'cum',
  tier: 'cluster',
  parent_id: null,
  name: 'Cụm chân',
  cluster: 'Cụm chân',
  unit: 'cụm',
  qty_per_unit: 2,
  total_needed: 4408,
  route: ['han', 'nguoi', 'son'],
  done: { han: 2561, nguoi: 2124, son: 1872 },
}
const ct = (id: string, name: string, phoi: number): SlnRow => ({
  id,
  tier: 'part',
  parent_id: 'cum',
  name,
  cluster: 'Cụm chân',
  unit: null,
  qty_per_unit: 4,
  total_needed: 8816,
  route: ['phoi'],
  done: { phoi },
})
const roi: SlnRow = { ...ct('roi', 'Giằng rời', 10), parent_id: null, cluster: null }
const line: SlnLine = {
  id: 'l1',
  code: '2722239',
  name: 'IBIZA Bàn chữ nhật',
  dot: 'Xuất 11.11',
  qty: 2204,
  unit: 'bộ',
  rows: [
    cum,
    ct('chan', 'Chân', 7426),
    ct('pat', 'Pát chân', 6322),
    ct('bit', 'bịt chân', 3942),
    roi,
  ],
}
const o: Record<string, Record<string, number>> = {
  [khoaO('cum', 'han')]: { '2026-11-11': 161, '2026-11-12': 80 },
  [khoaO('cum', 'son')]: { '2026-11-15': 200 },
  [khoaO('bit', 'phoi')]: { '2026-11-05': 300 },
}

describe('phoiDuCho', () => {
  it('MIN qua chi tiết con ⌊phôi ÷ chi tiết/cụm⌋, chỉ ra chi tiết ít nhất', () => {
    expect(
      phoiDuCho(
        cum,
        line.rows.filter((r) => r.parent_id === 'cum'),
      ),
    ).toEqual({ du: 1971, itNhat: 'bit' })
    expect(phoiDuCho(cum, [])).toBeNull()
  })
})

describe('dungLuoi — một công đoạn', () => {
  it('mức Cụm: chỉ cụm đi qua công đoạn, kèm phôi đủ cho và cảnh báo khi hàn vượt phôi', () => {
    const [n] = dungLuoi([line], o, {
      ...base,
      cd: 'han',
      muc: 'cum',
      sp: null,
      chiCoGhi: false,
    })
    expect(n.hang.map((h) => h.ten)).toEqual(['Cụm chân'])
    expect(n.hang[0]).toMatchObject({
      can: 4408,
      da: 2561,
      du: 1971,
      canh: true,
      sum: 241,
    })
  })

  it('mức Cụm + chi tiết: chi tiết bày ngay dưới cụm với số phôi; chi tiết ít nhất được đánh dấu', () => {
    const [n] = dungLuoi([line], o, {
      ...base,
      cd: 'han',
      muc: 'ca',
      sp: null,
      chiCoGhi: false,
    })
    expect(n.hang.map((h) => `${h.thut}:${h.ten}:${h.stage}`)).toEqual([
      '0:Cụm chân:han',
      '1:Chân:phoi',
      '1:Pát chân:phoi',
      '1:bịt chân:phoi',
    ])
    const bit = n.hang.find((h) => h.row_id === 'bit')!
    expect(bit).toMatchObject({ canh: true, du: 1971, phu: 'phôi · 2/cụm', sum: 300 })
    expect(n.hang.find((h) => h.row_id === 'chan')!.canh).toBe(false)
  })

  it('mức Chi tiết ở Phôi: mọi chi tiết (cả rời), không cụm', () => {
    const [n] = dungLuoi([line], o, {
      ...base,
      cd: 'phoi',
      muc: 'ct',
      sp: null,
      chiCoGhi: false,
    })
    expect(n.hang.map((h) => h.ten)).toEqual([
      'Chân',
      'Pát chân',
      'bịt chân',
      'Giằng rời',
    ])
  })

  it('chỉ dòng có ghi trong tháng + lọc một sản phẩm', () => {
    const [n] = dungLuoi([line], o, {
      ...base,
      cd: 'phoi',
      muc: 'ct',
      sp: null,
      chiCoGhi: true,
    })
    expect(n.hang.map((h) => h.ten)).toEqual(['bịt chân'])
    expect(
      dungLuoi([line], o, {
        ...base,
        cd: 'phoi',
        muc: 'ct',
        sp: 'khac',
        chiCoGhi: false,
      }),
    ).toEqual([])
  })
})

describe('dungLuoi — Tất cả công đoạn', () => {
  it('mỗi cụm một nhóm, mỗi công đoạn lộ trình một hàng, theo thứ tự danh mục', () => {
    const [n] = dungLuoi([line], o, {
      ...base,
      cd: null,
      muc: 'cum',
      sp: null,
      chiCoGhi: false,
    })
    expect(n.hang.map((h) => `${h.cap}:${h.ten}`)).toEqual([
      'nhom:Cụm chân',
      'cd:Hàn',
      'cd:Nguội',
      'cd:Sơn',
    ])
    expect(n.hang[1]).toMatchObject({ da: 2561, sum: 241 })
  })

  it('chỉ dòng có ghi: nhóm giữ hàng công đoạn có số', () => {
    const [n] = dungLuoi([line], o, {
      ...base,
      cd: null,
      muc: 'cum',
      sp: null,
      chiCoGhi: true,
    })
    expect(n.hang.map((h) => h.ten)).toEqual(['Cụm chân', 'Hàn', 'Sơn'])
  })
})

describe('chân tờ + mức mặc định', () => {
  it('đếm số hàng có ghi mỗi ngày, không đếm hàng nhóm', () => {
    const nhom = dungLuoi([line], o, {
      ...base,
      cd: null,
      muc: 'cum',
      sp: null,
      chiCoGhi: false,
    })
    expect(demNgay(nhom, ['2026-11-11', '2026-11-15', '2026-11-20'])).toEqual({
      '2026-11-11': 1,
      '2026-11-15': 1,
      '2026-11-20': 0,
    })
  })
  it('phôi (bậc chi tiết) → Chi tiết; còn lại → Cụm', () => {
    expect(mucMacDinh('phoi', new Set(['phoi']))).toBe('ct')
    expect(mucMacDinh('han', new Set(['phoi']))).toBe('cum')
    expect(mucMacDinh(null, new Set(['phoi']))).toBe('cum')
  })
})

describe('mã hàng và đợt giao là hai ô lọc riêng (02 ROSCO: 6 mã × 6–9 đợt)', () => {
  /** Một đợt nữa của cùng mã: cùng cấu trúc, id dòng khác, số riêng. */
  const dotNua = (hau: string, dot: string | null, qty: number): SlnLine => ({
    ...line,
    id: `l${hau}`,
    dot,
    qty,
    rows: line.rows.map((r) => ({
      ...r,
      id: `${r.id}${hau}`,
      parent_id: r.parent_id ? `${r.parent_id}${hau}` : null,
      total_needed: 100,
      done: Object.fromEntries(Object.keys(r.done).map((s) => [s, 10])),
    })),
  })
  const l2 = dotNua('2', 'Xuất 12.11', 50)
  const khac: SlnLine = { ...line, id: 'k1', code: '2722875', name: 'IBIZA Ghế xoay' }
  const o2 = {
    ...o,
    [khoaO('cum2', 'han')]: { '2026-11-11': 9, '2026-11-20': 4 },
  }
  const dong = {
    [`${khoaO('cum', 'han')}|2026-11-11`]: [{ id: 'e1', qty: 161 }],
    [`${khoaO('cum2', 'han')}|2026-11-11`]: [{ id: 'e2', qty: 9 }],
    [`${khoaO('cum2', 'han')}|2026-11-20`]: [{ id: 'e3', qty: 4 }],
  }

  it('ô Sản phẩm: mỗi mã MỘT dòng dù nằm ở nhiều đợt', () => {
    expect(dsMaHang([line, khac, l2])).toEqual([
      { code: '2722239', name: 'IBIZA Bàn chữ nhật' },
      { code: '2722875', name: 'IBIZA Ghế xoay' },
    ])
  })

  it('ô Đợt giao: đợt của cả lệnh hoặc của riêng một mã, dòng không ghi đợt có nhãn riêng', () => {
    const khongGhi = dotNua('3', null, 5)
    expect(dsDot([line, khac, l2, khongGhi], null)).toEqual([
      'Xuất 11.11',
      'Xuất 12.11',
      KHONG_DOT,
    ])
    expect(dsDot([line, khac, l2], '2722875')).toEqual(['Xuất 11.11'])
  })

  it('gom các đợt của cùng mã: cộng Cần, Đã làm, ô ngày; nối dòng sổ kèm nhãn đợt', () => {
    const g = gomTheoMa([line, l2, khac], o2, dong, null)
    expect(g.lines.map((l) => [l.code, l.dots, l.qty, l.dot])).toEqual([
      ['2722239', 2, 2254, null],
      ['2722875', 1, 2204, 'Xuất 11.11'],
    ])
    const [ban] = g.lines
    expect(ban.rows).toHaveLength(line.rows.length)
    const c = ban.rows.find((r) => r.name === 'Cụm chân')!
    expect(c).toMatchObject({ total_needed: 4508, done: { han: 2571 } })
    // Chi tiết vẫn nằm dưới đúng cụm đã gom.
    expect(ban.rows.filter((r) => r.parent_id === c.id).map((r) => r.name)).toEqual([
      'Chân',
      'Pát chân',
      'bịt chân',
    ])
    expect(g.o[khoaO(c.id, 'han')]).toEqual({
      '2026-11-11': 170,
      '2026-11-12': 80,
      '2026-11-20': 4,
    })
    expect(g.dong[`${khoaO(c.id, 'han')}|2026-11-11`]).toEqual([
      { id: 'e1', qty: 161, dot: 'Xuất 11.11' },
      { id: 'e2', qty: 9, dot: 'Xuất 12.11' },
    ])
    // Lưới dựng trên bản gom: một nhóm một mã, lọc theo MÃ.
    const nhom = dungLuoi(g.lines, g.o, {
      ...base,
      cd: 'han',
      muc: 'cum',
      sp: '2722239',
      chiCoGhi: false,
    })
    expect(nhom).toHaveLength(1)
    expect(nhom[0]).toMatchObject({ line_id: '2722239', dots: 2, qty: 2254 })
    expect(nhom[0].hang[0]).toMatchObject({ can: 4508, da: 2571, sum: 254 })
  })

  it('lọc một đợt: chỉ số của đợt đó', () => {
    const g = gomTheoMa([line, l2], o2, dong, 'Xuất 12.11')
    expect(g.lines).toHaveLength(1)
    expect(g.lines[0]).toMatchObject({ dots: 1, qty: 50, dot: 'Xuất 12.11' })
    const c = g.lines[0].rows.find((r) => r.name === 'Cụm chân')!
    expect(c.total_needed).toBe(100)
    expect(g.o[khoaO(c.id, 'han')]).toEqual({ '2026-11-11': 9, '2026-11-20': 4 })
    expect(gomTheoMa([line, l2], o2, dong, 'không có').lines).toEqual([])
  })

  it('hai chi tiết TRÙNG TÊN trong một dòng lệnh không bị nhập làm một', () => {
    const doi: SlnLine = {
      ...line,
      rows: [ct('a', 'Thanh ngang', 5), ct('b', 'Thanh ngang', 7)].map((r) => ({
        ...r,
        parent_id: null,
      })),
    }
    const g = gomTheoMa([doi, { ...doi, id: 'l9', dot: 'Xuất 12.11' }], {}, {}, null)
    expect(g.lines[0].rows.map((r) => r.done.phoi)).toEqual([10, 14])
  })
})
