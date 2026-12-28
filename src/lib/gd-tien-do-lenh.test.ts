import { describe, expect, it } from 'vitest'
import type { HangDem } from './dem-gop-dot'
import type { SoPhuongAn } from './gia-cong-so'
import {
  chiaNhomDon,
  chiaNhomMa,
  gopGiaCong,
  mucDon,
  phanTram,
  tinhTrangMa,
  xepDon,
  type TdlMa,
} from './gd-tien-do-lenh'

const COT = [
  { code: 'phoi', label: 'Phôi' },
  { code: 'han', label: 'Hàn' },
  { code: 'nguoi', label: 'Nguội' },
  { code: 'son', label: 'Sơn' },
]
/** [đã làm, cần] theo công đoạn. */
type So = Record<string, [number, number]>
const hang = (level: 'part' | 'cluster', ten: string, so: So): HangDem => ({
  ma: 'A',
  level,
  unit: level === 'part' ? 'chi tiết' : 'cụm',
  cum: null,
  khoa: 'k',
  ids: [],
  bo: 1,
  ten,
  cd: Object.fromEntries(
    Object.entries(so).map(([k, [done, needed]]) => [k, { done, needed }]),
  ),
})
const ct = (done: number, needed: number) =>
  hang('part', 'Chân', { phoi: [done, needed] })
const cum = (so: So, ten = 'Khung') => hang('cluster', ten, so)
const ma = (h: HangDem[], x: Partial<TdlMa> = {}): TdlMa => ({
  code: 'A',
  ten: 'Ghế',
  sl: 10,
  don_vi: 'cái',
  so_dong: 1,
  co_bang: 1,
  hang: h,
  ghi_cuoi: null,
  ...x,
})
const tt = (h: HangDem[], x: Partial<TdlMa> = {}) => tinhTrangMa(ma(h, x), COT)

describe('tình trạng một mã', () => {
  it('thiếu bảng, chưa có sổ', () => {
    expect(tt([], { co_bang: 0 }).nhom).toBe('chua_bang')
    expect(tt([ct(0, 50), cum({ han: [0, 10] })]).nhom).toBe('chua_so')
  })
  it('nói công đoạn đầu tiên còn thiếu và thiếu bao nhiêu', () => {
    expect(tt([ct(50, 50), cum({ han: [4, 10], son: [0, 10] })])).toEqual({
      nhom: 'dang_lam',
      text: 'Hàn còn 6 cụm',
      soat: [],
    })
  })
  it('đủ hết các công đoạn đang bày', () => {
    expect(tt([ct(50, 50), cum({ han: [10, 10] })]).text).toBe('Xong tới Hàn')
  })
  it('cụm dư không che được cụm thiếu, và phần dư phải nói ra', () => {
    const r = tt([cum({ han: [14, 10] }), cum({ han: [7, 10] }, 'Đố')])
    expect(r).toMatchObject({ text: 'Hàn còn 3 cụm', soat: ['Hàn dư 4 cụm'] })
  })
  it('sau hơn trước chỉ so cùng cụm; phôi đếm chi tiết không so với hàn đếm cụm', () => {
    expect(tt([cum({ han: [4, 10], nguoi: [5, 10] })]).soat).toEqual(['Nguội hơn Hàn 1'])
    expect(tt([ct(5, 50), cum({ han: [8, 10] })]).soat).toEqual([])
  })
  it('mã nhiều đợt mà thiếu bảng một phần thì nói ra', () => {
    expect(tt([ct(5, 50)], { so_dong: 3, co_bang: 1 }).soat).toEqual([
      '2 đợt chưa có bảng',
    ])
  })
  it('chia nhóm: mã phải soát lên đầu, nhóm rỗng bỏ', () => {
    const ds = [
      ma([ct(1, 5)], { code: 'thuong' }),
      ma([ct(6, 5)], { code: 'soat' }),
      ma([], { code: 'thieu', co_bang: 0 }),
    ].map((m) => ({ ...m, cd: {}, tt: tinhTrangMa(m, COT) }))
    expect(chiaNhomMa(ds).map((n) => [n.ten, n.ma.map((m) => m.code)])).toEqual([
      ['Đang làm', ['soat', 'thuong']],
      ['Chưa có bảng chi tiết', ['thieu']],
    ])
  })
  it('phần trăm làm tròn xuống và không tính phần dư', () => {
    const u = { level: 'cluster' as const, unit: 'cụm', needed: 1000, du: 0 }
    expect(phanTram([{ ...u, done: 996, xong: 996 }])).toBe(99)
    expect(phanTram([{ ...u, done: 1200, xong: 900, du: 300 }])).toBe(90)
    expect(phanTram([{ ...u, done: 0, xong: 0 }])).toBeNull()
  })
})

describe('đơn mua', () => {
  it('xếp theo hẹn, chưa hẹn xuống cuối; đỏ chỉ khi đã gửi NCC', () => {
    const d = (code: string, status: string, hen: string | null) => ({
      id: code,
      code,
      ncc: 'X',
      status,
      hen,
      chung: [],
    })
    const r = xepDon(
      [
        d('c', 'approved', null),
        d('b', 'approved', '2026-12-27'),
        d('a', 'confirmed', '2026-12-20'),
        d('e', 'confirmed', '2026-12-28'),
      ],
      '2026-12-28',
    )
    expect(r.map((x) => [x.code, x.con, mucDon(x)])).toEqual([
      ['a', -8, 'tre'],
      ['b', -1, 'qua_hen'],
      ['e', 0, null],
      ['c', null, null],
    ])
    expect(chiaNhomDon(r).map((n) => n.don.map((x) => x.code))).toEqual([
      ['a'],
      ['b'],
      ['e', 'c'],
    ])
  })
})

describe('gia công', () => {
  const so = (x: Partial<SoPhuongAn>): SoPhuongAn => ({
    giao: 0,
    dat: 0,
    loi_ve: 0,
    tra_nguyen: 0,
    chuyen_di: 0,
    thieu_chuyen: 0,
    o_diem: 0,
    lan_nhan_cuoi: null,
    lan_giao_cuoi: null,
    o_diem_tu: null,
    so_phieu: 1,
    ...x,
  })
  const p = (noi: string, cluster_name: string | null, s: Partial<SoPhuongAn>) => ({
    noi,
    cong_doan: 'Hàn',
    cluster_name,
    so: so(s),
  })
  it('gộp theo nơi và đơn vị, khoản âm không trừ vào hàng còn ở điểm', () => {
    const r = gopGiaCong(
      [
        p('Lâm', 'Khung', { giao: 100, dat: 60, o_diem: 40, o_diem_tu: '2026-12-20' }),
        p('Lâm', 'Chân', { giao: 10, dat: 15, o_diem: -5, lan_nhan_cuoi: '2026-12-22' }),
        p('Lâm', null, { giao: 7, dat: 7 }),
      ],
      '2026-12-28',
    )
    expect(r).toEqual([
      { noi: 'Lâm', cong_doan: 'Hàn', don_vi: 'cụm', giao: 110, dat: 75, o_diem: 40, cuoi: '2026-12-22', soat: 'Nhận nhiều hơn giao 5' }, // prettier-ignore
      { noi: 'Lâm', cong_doan: 'Hàn', don_vi: 'bộ', giao: 7, dat: 7, o_diem: 0, cuoi: null, soat: null }, // prettier-ignore
    ])
  })
  it('hàng nằm quá 14 ngày thì nhắc', () => {
    const f = (tu: string) =>
      gopGiaCong([p('Sự', 'Khung', { giao: 5, o_diem: 5, o_diem_tu: tu })], '2026-12-28')
        [0].soat // prettier-ignore
    expect(f('2026-12-14')).toBeNull()
    expect(f('2026-12-13')).toBe('15 ngày chưa nhận về')
  })
})
