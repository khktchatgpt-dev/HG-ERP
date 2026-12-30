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
  SDM_RO,
  timTrongDon,
  tinhChu,
  tenGon,
  lienHeChu,
  type SdmDon,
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
      chua_dat: 0,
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
    for (const r of SDM_RO)
      expect(dsTrongRo(ds, LOC_TRONG, r, TODAY)).toHaveLength(dem[r])
  })

  it('sự cố mở cũng vào rổ khu chờ / sự cố', () => {
    const d2 = buildSoDonMua(vao({ suCo: new Map([['c', 1]]) }))
    expect(demRo(d2).khu_cho).toBe(2)
  })

  it('tab ngoại lệ ẩn khi 0, trừ khi đang đứng', () => {
    const dem = {
      chua_dat: 0,
      chua_ve: 3,
      mot_phan: 1,
      khu_cho: 0,
      du: 2,
      huy: 0,
      all: 6,
    }
    expect(roHien(dem, 'all')).toEqual(['chua_ve', 'mot_phan', 'du', 'all'])
    expect(roHien(dem, 'huy')).toContain('huy')
    expect(roHien(dem, 'chua_dat')).toContain('chua_dat')
    expect(roHien({ ...dem, chua_dat: 2 }, 'all')[0]).toBe('chua_dat')
  })

  it('đơn nháp / chờ duyệt (22/12): tab riêng, có trong Tất cả, xếp cuối, chỉ xem', () => {
    const v = vao()
    v.dons.push(
      {
        id: 'f',
        code: 'PO-2026-0500',
        status: 'draft',
        // Hẹn đã qua — nháp KHÔNG bị tính trễ, và vẫn xếp sau mọi đơn đã duyệt.
        expected_at: '2026-11-01',
        lenh: ['01/26-27 - GIGA'],
        ncc: 'Phúc Lâm',
        nguoi: 'Nga',
        so_ncc: null,
      },
      {
        id: 'g',
        code: 'PO-2026-0501',
        status: 'pending_approval',
        expected_at: null,
        lenh: [],
        ncc: 'Z',
        nguoi: 'Nga',
        so_ncc: null,
      },
    )
    v.dongs.push({
      id: 'f1',
      po_id: 'f',
      ma: 'XOP0016',
      ten: 'Xốp D16',
      dvt: 'tấm',
      qty: 40,
      received: 0,
      closed: false,
      khu_cho: 0,
      nhom: 'Mút xốp',
    })
    const d2 = buildSoDonMua(v)
    const f = d2.find((d) => d.id === 'f')!
    expect(f.tinh).toBe('chua_dat')
    expect(f.tre).toBeNull()
    expect(tinhChu(f)).toBe('Nháp')
    expect(tinhChu(d2.find((d) => d.id === 'g')!)).toBe('Chờ duyệt')
    expect(tinhChu(d2.find((d) => d.id === 'c')!)).toBe('Chưa về')

    const dem = demRo(d2)
    expect([dem.chua_dat, dem.chua_ve, dem.all]).toEqual([2, 1, 6])
    expect(dsTrongRo(d2, LOC_TRONG, 'chua_dat', TODAY).map((d) => d.code)).toEqual([
      'PO-2026-0500',
      'PO-2026-0501',
    ])
    expect(
      dsTrongRo(d2, LOC_TRONG, 'all', TODAY)
        .map((d) => d.code)
        .slice(-2),
    ).toEqual(['PO-2026-0500', 'PO-2026-0501'])
    // Ô tìm ở "Tất cả" ra cả đơn nháp — theo mã đơn và theo vật tư của dòng.
    const tim = (q: string) =>
      dsTrongRo(d2, { ...LOC_TRONG, q }, 'all', TODAY).map((d) => d.code)
    expect(tim('PO-2026-0500')).toEqual(['PO-2026-0500'])
    expect(tim('xop d16')).toEqual(['PO-2026-0500'])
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

describe('timTrongDon — khớp theo TỪNG DÒNG, không rải chữ khắp đơn', () => {
  const dong = (ma: string, ten: string) => ({
    id: ma,
    ma,
    ten,
    dvt: 'Tấm',
    dat: 100,
    ve: 0,
    con: 100,
    khu_cho: 0,
    nhom: null,
  })
  const don = (code: string, lenh: string, ...ds: ReturnType<typeof dong>[]): SdmDon => ({
    id: code, code, status: 'confirmed', lenh: [lenh], ncc: 'Mút Xốp HÀ BẮC', hen: null,
    tinh: 'chua_ve', tre: null, dong_du: 0, dong_tong: ds.length, su_co: 0, phieu: 0,
    phieu_cuoi: null, nguoi: 'Nga', nguoi_chuc: null, nguoi_sdt: null, so_ncc: ['PG-920'], dong: ds,
  }) // prettier-ignore
  const A = don(
    'PO-2026-0323',
    '06/26-27 - MX',
    dong('XM-0159', 'Xốp tấm D16 920x85x10mm'),
    dong('XM-0158', 'Xốp tấm D10 1510x910x10mm'),
  )
  // Có "xốp", "D16" và "920" — nhưng ở BA dòng khác nhau / số phiếu NCC.
  const B = don(
    'PO-2026-0400',
    '01/26-27 - GIGA',
    dong('XM-0160', 'Xốp tấm D16 1500x85x10mm'),
    dong('PHI-8', 'Thép phi 8 đặc'),
  )
  const ma = (d: SdmDon, q: string) => timTrongDon(d, q).dong.map((x) => x.ma)

  it('chữ rải ở nhiều dòng / số phiếu không còn kéo đơn vào', () => {
    expect(timTrongDon(A, 'xốp D16 920').khop).toBe(true)
    expect(ma(A, 'xốp D16 920')).toEqual(['XM-0159'])
    expect(timTrongDon(B, 'xốp D16 920').khop).toBe(false)
  })

  it('bày MỌI dòng khớp, không chỉ dòng đầu', () => {
    expect(ma(A, 'xop tam')).toEqual(['XM-0159', 'XM-0158'])
  })

  it('tìm theo mã đơn / NCC / lệnh: khớp cả đơn, không bày dòng', () => {
    expect(timTrongDon(A, 'PO-2026-0323')).toEqual({ khop: true, dong: [] })
    expect(timTrongDon(B, 'giga')).toEqual({ khop: true, dong: [] })
    expect(timTrongDon(A, 'mx').khop).toBe(true)
  })

  it('trộn trường đơn + vật tư: chỉ dòng có phần vật tư', () => {
    expect(ma(A, 'PO-2026-0323 D10')).toEqual(['XM-0158'])
    expect(ma(A, '0323 D10')).toEqual(['XM-0158'])
    expect(ma(B, 'giga D16')).toEqual(['XM-0160'])
    expect(timTrongDon(B, 'PO-2026-0323 D10').khop).toBe(false)
  })

  it('chữ ngắn không mượn trường đơn: "phi 6" không ra dòng phi 8', () => {
    // "6" nằm trong "PO-2026-0400" nhưng ngắn quá, không được tính.
    expect(timTrongDon(B, 'phi 6').khop).toBe(false)
    expect(ma(B, 'phi 8')).toEqual(['PHI-8'])
  })

  it('chữ số đứng đầu con số: "6" không ăn "16" hay "0.6"', () => {
    const C = don(
      'PO-2026-0500',
      '01/26-27 - LAURA',
      dong('ST-0014', 'Sắt đặc phi 6'),
      dong('NH-0572', 'Nhôm phi 16x1'),
      dong('SAT0543', 'Thép ống phi 15.9 x 0.6mm'),
    )
    expect(ma(C, 'phi 6')).toEqual(['ST-0014'])
    expect(ma(C, 'phi 16')).toEqual(['NH-0572'])
    expect(ma(C, '0.6')).toEqual(['SAT0543'])
    expect(timTrongDon(C, '0500').khop).toBe(true)
  })

  it('chữ đứng đầu từ: "phi" không ăn "graphit", "Dolphin"', () => {
    const D = don(
      'PO-2026-0501',
      '01/26-27 - LAURA',
      dong('BAN-1', 'Bàn khung nhôm, sơn graphit'),
      dong('KINH-1', 'Kính sơn màu — Dolphin grey'),
      dong('NH-1', 'Nhôm phi 25'),
    )
    expect(ma(D, 'phi')).toEqual(['NH-1'])
    expect(ma(D, 'son')).toEqual(['BAN-1', 'KINH-1'])
    expect(timTrongDon(D, 'laura').khop).toBe(true)
  })

  it('ô trống: khớp mọi đơn', () => {
    expect(timTrongDon(B, '  ')).toEqual({ khop: true, dong: [] })
  })
})

describe('người phụ trách', () => {
  it('tên gọn: hai chữ cuối', () => {
    expect(tenGon('Đặng Thị Thanh Nga')).toBe('Thanh Nga')
    expect(tenGon('  Nguyễn  Đình Huy ')).toBe('Đình Huy')
    expect(tenGon('Huy')).toBe('Huy')
    expect(tenGon('')).toBe('')
  })
  it('chú thích liên hệ nói rõ khi thiếu số', () => {
    expect(
      lienHeChu({ ten: 'Nguyễn Đình Huy', chuc: 'mua hàng', sdt: '0905 123 456' }),
    ).toBe('Nguyễn Đình Huy · mua hàng · 0905 123 456')
    expect(lienHeChu({ ten: 'Đặng Thị Thanh Nga', chuc: null, sdt: null })).toBe(
      'Đặng Thị Thanh Nga · chưa có số điện thoại',
    )
    expect(lienHeChu({ ten: '', chuc: null, sdt: null })).toBe(
      'Chưa rõ người phụ trách · chưa có số điện thoại',
    )
  })
})

describe('hàng về chỉ biết tên hàng + NCC (30/12/2026)', () => {
  const d = (
    id: string,
    tinh: SdmDon['tinh'],
    con: number,
    p: Partial<SdmDon['dong'][number]> = {},
  ) =>
    // prettier-ignore
    ({
      id,
      code: 'PO-2026-0' + id,
      status: 'confirmed',
      lenh: [],
      ncc: 'Mút Xốp HÀ BẮC',
      hen: null,
      tinh,
      tre: null,
      dong_du: 0,
      dong_tong: 1,
      su_co: 0,
      phieu: con ? 0 : 1,
      phieu_cuoi: con ? null : '2026-12-01',
      nguoi: '',
      nguoi_chuc: null,
      nguoi_sdt: null,
      so_ncc: [],
      dong: [
        { id: 'l' + id, ma: 'XOP01', ten: 'Xốp D8', dvt: 'Tấm', dat: 10, ve: 10 - con, con, khu_cho: 0, nhom: null, quy_cach: '1000*800*50mm', ghi_chu: 'ghế Tilos', ...p }, // prettier-ignore
      ],
    }) satisfies SdmDon
  it('tìm được theo quy cách, chữ NCC hai ký tự và ghi chú', () => {
    const x = d('1', 'chua_ve', 10)
    for (const q of ['ha bac xop 1000x800', '1000 * 800', 'xop tilos', 'ha bac tilos'])
      expect(dongKhop(x, q).map((r) => r.id)).toEqual(['l1'])
    expect(timTrongDon(x, 'xop halli').khop).toBe(false)
  })
  it('tìm theo NCC: bày món còn chờ; đơn đã đủ hoặc tìm theo mã đơn thì không', () => {
    const x = d('1', 'chua_ve', 10)
    expect(dongKhop(x, 'ha bac xop').map((r) => r.id)).toEqual(['l1'])
    expect(dongKhop(x, 'ha bac').map((r) => r.id)).toEqual(['l1'])
    const y = d('4', 'chua_ve', 10, { ten: 'Mút D8 xám' })
    expect(dongKhop(y, 'ha bac xop').map((r) => r.id)).toEqual(['l4'])
    expect(dongKhop(d('1', 'du', 0), 'ha bac')).toEqual([])
    expect(dongKhop(x, 'PO-2026-01')).toEqual([])
    const ds = [d('1', 'du', 0), d('3', 'chua_ve', 10)]
    expect(dsTrongRo(ds, { ...LOC_TRONG, q: 'ha bac' }, 'all', TODAY)[0].id).toBe('3')
  })
  it('đang tìm: đơn còn chờ đúng món đứng trước đơn đã về đủ; đơn nháp không chen lên', () => {
    const ds = [d('1', 'du', 0), d('2', 'chua_dat', 10), d('3', 'chua_ve', 10)]
    const ids = (q: string) => dsTrongRo(ds, { ...LOC_TRONG, q }, 'all', TODAY).map((x) => x.id) // prettier-ignore
    expect(ids('xop')).toEqual(['3', '1', '2'])
    expect(ids('')).toEqual(['1', '3', '2'])
  })
})
