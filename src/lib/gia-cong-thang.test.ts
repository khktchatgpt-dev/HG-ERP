import { describe, expect, it } from 'vitest'
import {
  khoangThang,
  kgDinhMuc,
  ngayCo,
  soThang,
  thangMacDinh,
  type CompKg,
  type DongThang,
} from './gia-cong-thang'
import { soTheoPhuongAn } from './gia-cong-so'

const d = (
  p: Partial<DongThang> & Pick<DongThang, 'kind' | 'entry_date'>,
): DongThang => ({
  move_kind: null,
  plan_id: 'A',
  to_plan_id: null,
  qty: 0,
  defect_qty: 0,
  returned_qty: 0,
  signed_qty: null,
  ...p,
})
const ten = (id: string) => (id === 'B' ? 'Trang Phúc' : 'HT TECH')

describe('khoangThang / thangMacDinh', () => {
  it('tháng 2 năm thường, tháng 12', () => {
    expect(khoangThang('2026-02')).toEqual({ tu: '2026-02-01', den: '2026-02-28' })
    expect(khoangThang('2026-12')).toEqual({ tu: '2026-12-01', den: '2026-12-31' })
  })
  it('≤ ngày 5 lấy tháng trước, qua năm', () => {
    expect(thangMacDinh('2026-12-05')).toBe('2026-11')
    expect(thangMacDinh('2026-12-06')).toBe('2026-12')
    expect(thangMacDinh('2027-01-02')).toBe('2026-12')
  })
})

describe('soThang (B4)', () => {
  const lines: DongThang[] = [
    d({ kind: 'giao', entry_date: '2026-10-26', qty: 1053 }),
    d({ kind: 'nhan', entry_date: '2026-10-29', qty: 0 }),
    d({ kind: 'giao', entry_date: '2026-11-05', qty: 300 }),
    d({ kind: 'nhan', entry_date: '2026-11-01', qty: 351, doc_no: 'PGC-0001' }),
    d({
      kind: 'nhan',
      entry_date: '2026-11-10',
      qty: 100,
      defect_qty: 2,
      returned_qty: 3,
      return_reason: 'phoi_loi',
      doc_no: 'PGC-0002',
    }),
    d({
      kind: 'chuyen',
      move_kind: 'nguyen_trang',
      entry_date: '2026-11-16',
      qty: 50,
      signed_qty: 48,
      to_plan_id: 'B',
      doc_no: 'PGC-0003',
    }),
    d({ kind: 'giao', entry_date: '2026-12-01', qty: 999 }),
  ]
  const ks = soThang(lines, '2026-11', ten)
  const A = ks.find((k) => k.plan_id === 'A')!
  const B = ks.find((k) => k.plan_id === 'B')!

  it('còn đầu = ở điểm trước tháng; còn cuối = ở điểm tới hết tháng (cùng hàm sổ)', () => {
    expect(A.con_dau).toBe(1053)
    const toiHet = soTheoPhuongAn(lines.filter((l) => l.entry_date <= '2026-11-30'))
    expect(A.con_cuoi).toBe(toiHet.get('A')!.o_diem)
    expect(B.con_cuoi).toBe(toiHet.get('B')!.o_diem)
  })
  it('còn cuối = đầu + giao − đạt − lỗi − trả − chuyển (cả thiếu khi chuyển)', () => {
    expect(A.giao).toBe(300)
    expect(A.dat).toBe(451)
    expect(A.chuyen_di).toBe(50)
    expect(A.con_cuoi).toBe(
      A.con_dau + A.giao - A.dat - A.loi_ve - A.tra_nguyen - A.chuyen_di,
    )
    expect(A.con_cuoi).toBe(1053 + 300 - 451 - 2 - 3 - 50)
  })
  it('theo ngày: nhận chuyển tới vào cột giao của điểm đến; phiếu tháng sau không vào', () => {
    expect(A.giao_ngay).toEqual({ '2026-11-05': 300 })
    expect(A.dat_ngay).toEqual({ '2026-11-01': 351, '2026-11-10': 100 })
    expect(B.giao_ngay).toEqual({ '2026-11-16': 48 })
    expect(B.con_dau).toBe(0)
    expect(ngayCo(ks, 'giao_ngay')).toEqual(['2026-11-05', '2026-11-16'])
  })
  it('ghi chú nói lý do trả + số phiếu, chuyển nói điểm đến và thiếu', () => {
    expect(A.ghi_chu).toContain('10/11 trả nguyên 3 — Phôi lỗi xưởng (PGC-0002)')
    expect(A.ghi_chu.some((g) => g.includes('→ Trang Phúc, thiếu 2'))).toBe(true)
    expect(B.ghi_chu[0]).toContain('nhận chuyển từ HT TECH 48')
  })
  it('khoản không còn gì và không có phiếu trong tháng thì không vào', () => {
    const r = soThang(
      [
        d({ kind: 'giao', entry_date: '2026-10-01', qty: 5 }),
        d({ kind: 'nhan', entry_date: '2026-10-02', qty: 5 }),
      ],
      '2026-11',
      ten,
    )
    expect(r).toEqual([])
  })
})

describe('kgDinhMuc (B4-3)', () => {
  const p = (
    name: string,
    cluster: string | null,
    kg: number | null,
    qpa: number,
    qpu = qpa,
  ): CompKg => ({
    kind: 'part',
    name,
    cluster,
    dm_kg: kg,
    qty_per_unit: qpu,
    qty_per_assembly: cluster ? qpa : null,
  })
  const cum = (name: string, kg: number | null, qpu = 1): CompKg => ({
    kind: 'assembly',
    name,
    cluster: null,
    dm_kg: kg,
    qty_per_unit: qpu,
    qty_per_assembly: null,
  })
  it('cụm có kg thì lấy kg cụm', () => {
    expect(kgDinhMuc([cum('Cụm chân', 2.38)], 'Cụm chân')).toBe(2.38)
  })
  it('cụm thiếu kg: cộng chi tiết con × SL/cụm (Cụm chân 2,376)', () => {
    const c = [
      cum('Cụm chân', null),
      p('Chân', 'Cụm chân', 0.41, 4),
      p('Giằng', 'Cụm chân', 0.34, 2),
      p('Bịt', 'Cụm chân', 0.014, 4),
    ]
    expect(kgDinhMuc(c, 'Cụm chân')).toBe(2.376)
  })
  it('một chi tiết con thiếu kg → null', () => {
    expect(
      kgDinhMuc([cum('X', null), p('a', 'X', 1, 1), p('b', 'X', null, 1)], 'X'),
    ).toBeNull()
  })
  it('cả SP: Σ cụm × SL cụm/SP + chi tiết rời', () => {
    const c = [cum('Mê', 3.84, 2), cum('Chân', 2.38), p('Tay', null, 0.5, 1, 2)]
    expect(kgDinhMuc(c, null)).toBe(11.06)
  })
  it('không có định hình → null', () => {
    expect(kgDinhMuc([], null)).toBeNull()
    expect(kgDinhMuc([], 'X')).toBeNull()
  })
})
