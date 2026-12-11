import { describe, expect, it } from 'vitest'
import {
  soDonMuaUrl,
  LOC_TRONG,
  NGOAI_LENH,
  buildSoDonMua,
  demRo,
  dongKhop,
  dsTrongRo,
  khuChoChu,
  roHien,
  type SdmVao,
} from './kho-so-don-mua'

const TODAY = '2026-12-07'

function vao(p: Partial<SdmVao> = {}): SdmVao {
  return {
    dons: [
      // Về một phần, NCC đã xác nhận, quá hẹn 27 ngày, có 2 phiếu.
      {
        id: 'a',
        code: 'PO-2026-0235',
        status: 'confirmed',
        expected_at: '2026-11-10',
        lenh: ['01/26-27 - GIGA'],
        ncc: 'An Khương',
        nguoi: 'Nga',
        so_ncc: null,
      },
      // Về đủ, ngoài lệnh.
      {
        id: 'b',
        code: 'PO-2026-0265',
        status: 'received',
        expected_at: '2026-11-17',
        lenh: [],
        ncc: 'Garan',
        nguoi: 'Thi',
        so_ncc: 'HĐ-77',
      },
      // Chưa về, đã duyệt (NCC chưa xác nhận → không tính trễ dù quá hẹn).
      {
        id: 'c',
        code: 'PO-2026-0283',
        status: 'approved',
        expected_at: '2026-11-20',
        lenh: ['02/26-27 - ROSCO'],
        ncc: 'Phúc Lâm',
        nguoi: 'Truyền',
        so_ncc: null,
      },
      // Huỷ không phiếu → không vào sổ.
      {
        id: 'd',
        code: 'PO-2026-0320',
        status: 'cancelled',
        expected_at: null,
        lenh: [],
        ncc: 'X',
        nguoi: 'Q',
        so_ncc: null,
      },
      // Huỷ còn phiếu → rổ huỷ.
      {
        id: 'e',
        code: 'PO-2026-0400',
        status: 'cancelled',
        expected_at: null,
        lenh: [],
        ncc: 'Y',
        nguoi: 'Q',
        so_ncc: null,
      },
    ],
    dongs: [
      {
        id: 'a1',
        po_id: 'a',
        ma: 'SON0112',
        ten: 'Sơn tĩnh điện đen',
        dvt: 'kg',
        qty: 500,
        received: 380,
        closed: false,
        khu_cho: 120,
        nhom: 'Sơn',
      },
      {
        id: 'a2',
        po_id: 'a',
        ma: 'OC0450',
        ten: 'Ốc M6',
        dvt: 'con',
        qty: 100,
        received: 0,
        closed: false,
        khu_cho: 0,
        nhom: 'Ngũ kim',
      },
      {
        id: 'b1',
        po_id: 'b',
        ma: 'PKN0395',
        ten: 'Nệm mê Ghế xoay',
        dvt: 'cái',
        qty: 10,
        received: 10,
        closed: false,
        khu_cho: 0,
        nhom: 'Nệm',
      },
      {
        id: 'c1',
        po_id: 'c',
        ma: 'VAI0262',
        ten: 'Vải bố',
        dvt: 'm',
        qty: 50,
        received: 0,
        closed: false,
        khu_cho: 0,
        nhom: 'Vải',
      },
      {
        id: 'e1',
        po_id: 'e',
        ma: 'X1',
        ten: 'X',
        dvt: 'cái',
        qty: 1,
        received: 1,
        closed: false,
        khu_cho: 0,
        nhom: null,
      },
    ],
    phieu: new Map([
      [
        'a',
        [
          { date: '2026-12-01', so_ncc: 'PG-9' },
          { date: '2026-12-05', so_ncc: null },
        ],
      ],
      ['b', [{ date: '2026-11-21', so_ncc: null }]],
      ['e', [{ date: '2026-12-02', so_ncc: null }]],
      // Huỷ, từng có phiếu nhưng hàng đã trả NCC hết (không còn dòng nào đã về).
      ['d', [{ date: '2026-12-06', so_ncc: null }]],
    ]),
    suCo: new Map(),
    today: TODAY,
    ...p,
  }
}

describe('buildSoDonMua', () => {
  const ds = buildSoDonMua(vao())
  const by = (code: string) => ds.find((d) => d.code === code)!

  it('bỏ đơn huỷ không còn hàng, giữ đơn huỷ còn hàng', () => {
    expect(ds.map((d) => d.code)).not.toContain('PO-2026-0320')
    expect(by('PO-2026-0400').tinh).toBe('huy')
  })

  it('tình trạng, dòng đủ, phiếu gần nhất', () => {
    const a = by('PO-2026-0235')
    expect(a.tinh).toBe('mot_phan')
    expect([a.dong_du, a.dong_tong]).toEqual([0, 2])
    expect([a.phieu, a.phieu_cuoi]).toEqual([2, '2026-12-05'])
    expect(a.so_ncc).toEqual(['PG-9'])
    expect(by('PO-2026-0265').tinh).toBe('du')
    expect(by('PO-2026-0283').tinh).toBe('chua_ve')
  })

  it('trễ chỉ tính khi NCC đã xác nhận (cùng luật Đơn mua theo lệnh)', () => {
    expect(by('PO-2026-0235').tre).toBe(27)
    expect(by('PO-2026-0283').tre).toBeNull()
  })

  it('dòng chốt thiếu không còn chờ', () => {
    const v = vao()
    v.dongs[1] = { ...v.dongs[1], closed: true }
    v.dongs[0] = { ...v.dongs[0], received: 500, khu_cho: 0 }
    const a = buildSoDonMua(v).find((d) => d.id === 'a')!
    expect(a.tinh).toBe('du')
    expect(a.dong.map((x) => x.con)).toEqual([0, 0])
  })
})

describe('rổ, lọc, xếp', () => {
  const ds = buildSoDonMua(vao())

  it('đếm rổ — khu chờ chéo rổ khác, Tất cả gồm mọi đơn', () => {
    expect(demRo(ds)).toEqual({
      chua_ve: 1,
      mot_phan: 1,
      khu_cho: 1,
      du: 1,
      huy: 1,
      all: 4,
    })
  })

  it('số trên tab = số dòng của tab (cùng hàm)', () => {
    const dem = demRo(ds)
    for (const r of ['chua_ve', 'mot_phan', 'khu_cho', 'du', 'huy', 'all'] as const)
      expect(dsTrongRo(ds, LOC_TRONG, r, TODAY)).toHaveLength(dem[r])
  })

  it('sự cố mở cũng vào rổ khu chờ / sự cố', () => {
    const d2 = buildSoDonMua(vao({ suCo: new Map([['c', 1]]) }))
    expect(demRo(d2).khu_cho).toBe(2)
  })

  it('tab ngoại lệ ẩn khi 0, trừ khi đang đứng', () => {
    const dem = { chua_ve: 3, mot_phan: 1, khu_cho: 0, du: 2, huy: 0, all: 6 }
    expect(roHien(dem, 'all')).toEqual(['chua_ve', 'mot_phan', 'du', 'all'])
    expect(roHien(dem, 'huy')).toContain('huy')
  })

  it('tìm theo mã vật tư, tên vật tư, số phiếu NCC', () => {
    const tim = (q: string) =>
      dsTrongRo(ds, { ...LOC_TRONG, q }, 'all', TODAY).map((d) => d.code)
    expect(tim('PKN0395')).toEqual(['PO-2026-0265'])
    expect(tim('nem me ghe')).toEqual(['PO-2026-0265'])
    expect(tim('PG-9')).toEqual(['PO-2026-0235'])
    expect(tim('HĐ-77')).toEqual(['PO-2026-0265'])
  })

  it('lọc Ngoài lệnh và một lệnh', () => {
    const lenh = (v: string) =>
      dsTrongRo(ds, { ...LOC_TRONG, lenh: v }, 'all', TODAY).map((d) => d.code)
    expect(lenh(NGOAI_LENH).sort()).toEqual(['PO-2026-0265', 'PO-2026-0400'])
    expect(lenh('02/26-27 - ROSCO')).toEqual(['PO-2026-0283'])
  })

  it('lọc kỳ nhận: phiếu trong 7 ngày qua', () => {
    const r = dsTrongRo(ds, { ...LOC_TRONG, ky: '7' }, 'all', TODAY).map((d) => d.code)
    expect(r.sort()).toEqual(['PO-2026-0235', 'PO-2026-0400'])
  })

  it('xếp: phiếu mới nhất trước, đơn chưa có phiếu sau', () => {
    expect(dsTrongRo(ds, LOC_TRONG, 'all', TODAY).map((d) => d.code)).toEqual([
      'PO-2026-0235',
      'PO-2026-0400',
      'PO-2026-0265',
      'PO-2026-0283',
    ])
  })

  it('cột Khớp và chữ khu chờ', () => {
    const a = ds.find((d) => d.id === 'a')!
    expect(dongKhop(a, 'son0112').map((x) => x.ma)).toEqual(['SON0112'])
    expect(dongKhop(a, '')).toEqual([])
    expect(khuChoChu(a, String)).toBe('120 kg')
    expect(
      khuChoChu(
        ds.find((d) => d.id === 'b')!,
        String,
      ),
    ).toBeNull()
  })
})

describe('soDonMuaUrl', () => {
  it('không từ khoá → địa chỉ gốc, bỏ cả tu', () => {
    expect(soDonMuaUrl('')).toBe('/warehouse/don-mua')
    expect(soDonMuaUrl('   ', true)).toBe('/warehouse/don-mua')
  })
  it('mã hoá từ khoá có dấu và khoảng trắng, cắt hai đầu', () => {
    expect(soDonMuaUrl('  xốp D16 ')).toBe('/warehouse/don-mua?q=x%E1%BB%91p+D16')
  })
  it('tu=ngoai chỉ khi có từ khoá', () => {
    expect(soDonMuaUrl('PO-0323', true)).toBe('/warehouse/don-mua?q=PO-0323&tu=ngoai')
  })
})
