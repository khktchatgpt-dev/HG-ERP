import { describe, expect, it } from 'vitest'
import type { HangDem } from './dem-gop-dot'
import { binhQuan, congBo, docKy, gomCongDoan, soatHang } from './gd-bao-cao'
import type { SlLanGhi } from './gd-san-luong'

const nay = '2026-12-28'
const cot = [
  { code: 'han', label: 'Hàn' },
  { code: 'nguoi', label: 'Nguội' },
  { code: 'son', label: 'Sơn' },
]

describe('kỳ báo cáo', () => {
  it('tháng: đủ ngày, qua năm, tháng sau chưa tới thì khoá', () => {
    expect(docKy(undefined, undefined, '2026-12-22', nay)).toEqual({
      kieu: 'thang',
      tu: '2026-12-01',
      den: '2026-12-31',
      truoc: { tu: '2026-11-01', den: '2026-11-30' },
      sau: null,
    })
    const t1 = docKy('thang', '2027-01-31', nay, '2027-03-05')
    expect(t1).toMatchObject({ tu: '2027-01-01', den: '2027-01-31', sau: '2027-02-01' })
    expect(t1.truoc).toEqual({ tu: '2026-12-01', den: '2026-12-31' })
    expect(docKy('thang', '2027-02-10', nay, '2027-03-05').den).toBe('2027-02-28')
  })
  it('tuần: thứ hai tới chủ nhật', () => {
    expect(docKy('tuan', '2026-12-16', nay, nay)).toMatchObject({
      tu: '2026-12-14',
      den: '2026-12-20',
      truoc: { tu: '2026-12-07', den: '2026-12-13' },
      sau: '2026-12-21',
    })
  })
  it('ngày sai hoặc chưa tới thì lấy ngày mặc định', () => {
    for (const x of ['2026-02-31', 'abc', '2027-01-05'])
      expect(docKy('tuan', x, '2026-12-22', nay).tu).toBe('2026-12-21')
  })
})

describe('hàng dư và sổ lệch', () => {
  const h = (cd: HangDem['cd'], x: Partial<HangDem> = {}): HangDem => ({
    ma: 'A',
    level: 'cluster',
    unit: 'cụm',
    cum: null,
    ten: 'Chân',
    khoa: 'Chân',
    ids: ['1'],
    bo: 100,
    cd,
    ...x,
  })
  const cho = { lsx: { id: 'L', code: '02' }, ma: 'A' }
  it('dư so với số cần, lệch so với công đoạn liền trước mà cụm có đi qua', () => {
    const r = soatHang(
      cho,
      [
        h({ han: { needed: 100, done: 120 }, son: { needed: 100, done: 90 } }),
        h({ han: { needed: 100, done: 50 }, son: { needed: 100, done: 60 } }, { ten: 'Mê', khoa: 'Mê' }), // prettier-ignore
        h({ nguoi: { needed: 10, done: 10 } }, { level: 'part', cum: 'Mê', ten: 'Pat', khoa: 'Pat' }), // prettier-ignore
      ],
      cot,
    )
    expect(r.du).toHaveLength(1)
    expect(r.du[0]).toMatchObject({ ten: 'Chân', cd: 'Hàn', can: 100, lam: 120, du: 20 })
    expect(r.lech).toHaveLength(1)
    expect(r.lech[0]).toMatchObject({ ten: 'Mê', truoc: 'Hàn', sau: 'Sơn', lech: 10 })
  })
})

describe('sản lượng theo công đoạn', () => {
  const g = (ngay: string, qty: number, x: Partial<SlLanGhi> = {}): SlLanGhi => ({
    ngay,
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
  it('tách kỳ, tách đơn vị, bình quân chia cho ngày có ghi', () => {
    const r = gomCongDoan(
      [
        g('2026-12-01', 100),
        g('2026-12-01', 50, { lsx: { id: 'K', code: '01' } }),
        g('2026-12-20', 30),
        g('2026-11-30', 80),
        g('2026-10-31', 999),
        g('2026-12-02', 7, { don_vi: 'chi tiết' }),
      ],
      docKy('thang', '2026-12-20', nay, nay),
      cot,
    )
    expect(r.map((x) => x.don_vi)).toEqual(['cụm', 'chi tiết'])
    expect(r[0]).toMatchObject({
      nay: { qty: 180, ngay: 2 },
      truoc: { qty: 80, ngay: 1 },
    })
    expect(r[0].lenh.map((l) => [l.code, l.nay.qty])).toEqual([
      ['02', 130],
      ['01', 50],
    ])
    expect(binhQuan(r[0].nay)).toBe(90)
    expect(binhQuan({ qty: 0, ngay: 0 })).toBeNull()
  })
})

it('cộng bộ: không tính được thì bỏ qua, tất cả không tính được thì giữ trống', () => {
  const r = congBo([
    { han: { ky: 5, con: 10 }, son: { ky: null, con: null } },
    { han: { ky: null, con: 3 }, son: { ky: null, con: null } },
  ])
  expect(r).toEqual({ han: { ky: 5, con: 13 }, son: { ky: null, con: null } })
})
