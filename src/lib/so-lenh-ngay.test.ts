import { describe, expect, it } from 'vitest'
import {
  demNgay,
  dungLuoi,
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
