import { describe, expect, it } from 'vitest'
import {
  bangKeCuaLoai,
  chanVeHoSo,
  hoSoCuaLoai,
  maNhomGhi,
  xemVeHoSo,
  type BkDong,
  type BkMa,
  type HsDong,
} from './bang-ke-ve-ho-so'

const bk = (
  id: string,
  nhom: string,
  name: string,
  them: Partial<BkDong> = {},
): BkDong => ({
  id,
  sort_order: Number(id.replace(/\D/g, '')) || 0,
  group_name: nhom,
  name,
  spec: null,
  unit: 'cái',
  qty_per_product: 1,
  buy_unit: null,
  per_buy_unit: null,
  no_compare: false,
  note: null,
  ...them,
})

const hs = (
  id: string,
  nhom: string,
  name: string,
  them: Partial<HsDong> = {},
): HsDong => ({
  id,
  group_code: nhom,
  part_name: name,
  qty: 1,
  unit: 'cái',
  material_code: null,
  material_note: null,
  note: null,
  ...them,
})

const ma = (need_id: string, code: string, unit: string | null = 'Cái'): BkMa => ({
  need_id,
  code,
  unit,
})

const MA_HOP_LE = [
  'FRAME',
  'WOOD',
  'CUSHION',
  'HARDWARE',
  'NGU_KIM',
  'PACKAGING',
  'OTHER',
]

const xem = (
  loai: string,
  dong: BkDong[],
  dsMa: BkMa[] = [],
  dsHs: HsDong[] = [],
  khoa = false,
) => xemVeHoSo({ loai, dong, ma: dsMa, hs: dsHs, khoa, maHopLe: MA_HOP_LE })

describe('bangKeCuaLoai — dòng bảng kê của một loại', () => {
  it('gom mọi nhóm tự do cùng loại, giữ thứ tự bảng kê', () => {
    const dong = [
      bk('n3', 'XỐP', 'Xốp góc'),
      bk('n1', 'BAO BÌ', 'Thùng carton'),
      bk('n2', 'NGŨ KIM', 'Bulong M6'),
    ]
    expect(bangKeCuaLoai(dong, 'PACKAGING').map((d) => d.name)).toEqual([
      'Thùng carton',
      'Xốp góc',
    ])
  })
})

describe('maNhomGhi — mã nhóm định mức cho dòng mới', () => {
  it('hồ sơ đang dùng mã nào cho loại thì ghi tiếp bằng mã đó', () => {
    const cu = [hs('p1', 'HARDWARE', 'Bulong')]
    expect(maNhomGhi('NGU_KIM', hoSoCuaLoai(cu, 'NGU_KIM'), MA_HOP_LE)).toBe('HARDWARE')
  })

  it('hồ sơ chưa có dòng loại đó → mã chuẩn của loại', () => {
    expect(maNhomGhi('NGU_KIM', [], MA_HOP_LE)).toBe('NGU_KIM')
    expect(maNhomGhi('PACKAGING', [], MA_HOP_LE)).toBe('PACKAGING')
  })

  it('danh mục không có nhóm cho loại → null', () => {
    expect(maNhomGhi('PANEL', [], MA_HOP_LE)).toBeNull()
  })
})

describe('xemVeHoSo — hồ sơ chưa có dòng nào của loại: thêm tất cả', () => {
  it('một mã → nhận mã và đơn vị của mã; quy cách vào cột vật liệu', () => {
    const dong = [
      bk('n1', 'NGŨ KIM', 'Bulong M6x30', { spec: 'inox 304', qty_per_product: 8 }),
    ]
    const x = xem('NGU_KIM', dong, [ma('n1', 'NK-0012', 'Con')])
    expect(x.chan).toBeNull()
    expect(x.dem).toEqual({ moi: 1, doi: 0, dien: 0, giu: 0, chiHoSo: 0 })
    expect(x.dong[0].doi).toEqual(['định mức 8 Con', 'mã NK-0012'])
    expect(x.ghi.sua).toEqual([])
    expect(x.ghi.them).toEqual([
      {
        group_code: 'NGU_KIM',
        section_title: null,
        part_name: 'Bulong M6x30',
        material_code: 'NK-0012',
        material_note: 'inox 304',
        qty: 8,
        unit: 'Con',
        note: null,
      },
    ])
  })

  it('nhiều mã → lấy mã gắn trước nhất, ghi mọi mã vào ghi chú', () => {
    const dong = [
      bk('n1', 'SƠN', 'Bột sơn tĩnh điện', { unit: 'kg', qty_per_product: 0.114552 }),
    ]
    const [g] = xem('SON_HC', dong, [
      ma('n1', 'SO-0001', 'Kg'),
      ma('n1', 'SO-0007', 'Kg'),
    ]).ghi.them
    expect(g.material_code).toBe('SO-0001')
    expect(g.note).toBe('Mã kho dùng được: SO-0001, SO-0007')
    // Các mã cùng đơn vị → ghi đơn vị của mã.
    expect(g.unit).toBe('Kg')
    // Cột định mức của hồ sơ giữ 4 số lẻ.
    expect(g.qty).toBe(0.1146)
  })

  it('nhiều mã khác đơn vị nhau → giữ đơn vị của dòng', () => {
    const dong = [bk('n1', 'BAO BÌ', 'Dây đai', { unit: 'm' })]
    const [g] = xem('PACKAGING', dong, [
      ma('n1', 'BB-0001', 'Cuộn'),
      ma('n1', 'BB-0002', 'Kg'),
    ]).ghi.them
    expect(g.unit).toBe('m')
  })

  it('có quy đổi → định mức và đơn vị theo dòng, quy đổi ghi vào ghi chú', () => {
    const dong = [
      bk('n1', 'BAO BÌ', 'Nẹp góc', {
        qty_per_product: 4,
        buy_unit: 'Bì',
        per_buy_unit: 104,
        note: 'đặt theo bì',
      }),
    ]
    const [g] = xem('PACKAGING', dong, [ma('n1', 'BB-0009', 'Bì')]).ghi.them
    expect(g.qty).toBe(4)
    expect(g.unit).toBe('cái')
    expect(g.note).toBe('đặt theo bì · 1 Bì = 104 cái')
  })

  it('dòng "không so" giữ đơn vị của dòng, không lấy đơn vị của mã', () => {
    const dong = [bk('n1', 'MẶT BÀN', 'Thanh đỡ', { no_compare: true })]
    const x = xemVeHoSo({
      loai: 'PANEL',
      dong,
      ma: [ma('n1', 'KI-0018', 'Tấm')],
      hs: [],
      khoa: false,
      maHopLe: [...MA_HOP_LE, 'PANEL'],
    })
    expect(x.ghi.them[0].unit).toBe('cái')
    expect(x.ghi.them[0].material_code).toBe('KI-0018')
  })

  it('nhóm khác nhãn chuẩn của loại thì giữ làm tiêu đề khối; trùng nhãn thì bỏ', () => {
    const dong = [bk('n1', 'XỐP', 'Xốp góc'), bk('n2', 'Bao bì', 'Thùng carton')]
    expect(xem('PACKAGING', dong).ghi.them.map((g) => g.section_title)).toEqual([
      'XỐP',
      null,
    ])
  })

  it('bảng kê chưa điền định mức, chưa gắn mã → dòng mới để trống hai ô đó', () => {
    const dong = [bk('n1', 'NGŨ KIM', 'Ốc', { qty_per_product: null })]
    const x = xem('NGU_KIM', dong)
    const [g] = x.ghi.them
    expect(g.qty).toBeNull()
    expect(g.material_code).toBeNull()
    expect(x.dong[0].doi).toEqual(['chưa có định mức', 'chưa gắn mã'])
  })
})

describe('xemVeHoSo — hồ sơ đã có dòng: sửa tại chỗ, không xoá', () => {
  const dong = [
    bk('n1', 'NGŨ KIM', 'Bulong M6x30', { qty_per_product: 8, spec: 'inox' }),
    bk('n2', 'NGŨ KIM', 'Long đen', { qty_per_product: 8 }),
    bk('n3', 'NGŨ KIM', 'Nút nhựa'),
    bk('n4', 'BAO BÌ', 'Thùng carton'),
  ]
  const dsMa = [ma('n1', 'NK-0012', 'Con')]
  const cu = [
    hs('p1', 'HARDWARE', 'bulong  m6x30', { qty: 6, unit: 'con', note: 'LK chân' }),
    hs('p2', 'HARDWARE', 'Long đen', { qty: 8, material_code: 'NK-0300' }),
    hs('p3', 'HARDWARE', 'Vít gỗ'),
    hs('p9', 'FRAME', 'Chân ghế'),
  ]

  it('ghép theo tên: đổi, giữ, mới; dòng chỉ có ở hồ sơ thì giữ nguyên', () => {
    const x = xem('NGU_KIM', dong, dsMa, cu)
    expect(x.dong.map((d) => d.kieu)).toEqual(['doi', 'giu', 'moi'])
    expect(x.dong[0].doi).toEqual(['định mức 6 → 8', 'mã — → NK-0012', 'thêm quy cách'])
    expect(x.chiHoSo).toEqual(['Vít gỗ'])
    expect(x.dem).toEqual({ moi: 1, doi: 1, dien: 0, giu: 1, chiHoSo: 1 })
  })

  it('chỉ mang ô đổi; không đụng tên, tiêu đề khối, ghi chú đang có', () => {
    const x = xem('NGU_KIM', dong, dsMa, cu)
    expect(x.ghi.sua).toEqual([
      { id: 'p1', patch: { qty: 8, material_code: 'NK-0012', material_note: 'inox' } },
    ])
    // Dòng mới ghi bằng mã nhóm hồ sơ đang dùng cho loại.
    expect(x.ghi.them.map((g) => [g.group_code, g.part_name])).toEqual([
      ['HARDWARE', 'Nút nhựa'],
    ])
  })

  it('bảng kê chưa gắn mã → giữ mã hồ sơ đang gắn', () => {
    const x = xem('NGU_KIM', dong, dsMa, cu)
    expect(x.dong[1]).toEqual({ ten: 'Long đen', kieu: 'giu', doi: [] })
  })

  it('nhiều mã mà hồ sơ đang gắn một trong số đó → giữ mã hồ sơ, chỉ thêm ghi chú', () => {
    const d = [bk('n1', 'SƠN', 'Bột sơn', { unit: 'kg', qty_per_product: 0.114552 })]
    const m = [ma('n1', 'SO-0001', 'Kg'), ma('n1', 'SON0341', 'Kg')]
    const h = [
      hs('p1', 'SON_HC', 'Bột sơn', {
        qty: 0.1146,
        unit: 'Kg',
        material_code: 'SON0341',
      }),
    ]
    const x = xem('SON_HC', d, m, h)
    expect(x.dong[0]).toEqual({ ten: 'Bột sơn', kieu: 'dien', doi: ['thêm ghi chú'] })
    expect(x.ghi.sua).toEqual([
      { id: 'p1', patch: { note: 'Mã kho dùng được: SO-0001, SON0341' } },
    ])
  })

  it('đơn vị chỉ khác cách viết thì không sửa; một mã thì so theo đơn vị của mã', () => {
    const d = [bk('n1', 'BAO BÌ', 'Thùng carton', { unit: 'cái' })]
    const h = [
      hs('p1', 'PACKAGING', 'Thùng carton', { unit: 'thùng', material_code: 'BB-0001' }),
    ]
    expect(xem('PACKAGING', d, [ma('n1', 'BB-0001', 'Thùng')], h).dem.giu).toBe(1)
    // Không gắn mã: so đơn vị của dòng → lệch thật thì sửa.
    expect(xem('PACKAGING', d, [], h).dong[0].doi).toEqual(['đơn vị thùng → cái'])
  })

  it('"cái" và "con" là một đơn vị đếm chiếc — không sửa', () => {
    const d = [bk('n1', 'NGŨ KIM', 'Ốc', { unit: 'cái' })]
    const h = [hs('p1', 'NGU_KIM', 'Ốc', { unit: 'Con' })]
    expect(xem('NGU_KIM', d, [], h).dem.giu).toBe(1)
  })

  it('hồ sơ đã có quy cách thì không đè', () => {
    const d = [bk('n1', 'NGŨ KIM', 'Ốc', { spec: 'inox 304' })]
    const h = [hs('p1', 'NGU_KIM', 'Ốc', { material_note: 'thép mạ' })]
    expect(xem('NGU_KIM', d, [], h).dem.giu).toBe(1)
  })

  it('chạy lại sau khi đã cập nhật → không còn gì để đổi', () => {
    const d = [
      bk('n1', 'BAO BÌ', 'Nẹp góc', {
        qty_per_product: 4,
        buy_unit: 'Bì',
        per_buy_unit: 104,
      }),
    ]
    const m = [ma('n1', 'BB-0009', 'Bì'), ma('n1', 'BB-0010', 'Bì')]
    const lan1 = xem('PACKAGING', d, m)
    const daGhi = lan1.ghi.them.map((g, i) => hs(`p${i}`, g.group_code, g.part_name, g))
    const lan2 = xem('PACKAGING', d, m, daGhi)
    expect(lan2.dem).toEqual({ moi: 0, doi: 0, dien: 0, giu: 1, chiHoSo: 0 })
    expect(lan2.ghi).toEqual({ them: [], sua: [] })
  })
})

describe('chanVeHoSo — vướng gì thì chưa cập nhật được', () => {
  const coBan = { soDong: 3, soThem: 3, khoa: false, maNhom: 'NGU_KIM' }

  it('đủ điều kiện → null', () => {
    expect(chanVeHoSo({ loai: 'NGU_KIM', ...coBan })).toBeNull()
  })

  it('khung, gỗ không đi đường này', () => {
    expect(chanVeHoSo({ loai: 'FRAME', ...coBan })).toMatch(/Khung, gỗ/)
    expect(chanVeHoSo({ loai: 'WOOD', ...coBan })).toMatch(/Khung, gỗ/)
  })

  it('nhóm tên lạ, loại không có dòng, hồ sơ khoá', () => {
    expect(chanVeHoSo({ loai: 'ten:LINH TINH', ...coBan })).toMatch(/đổi nhóm/)
    expect(chanVeHoSo({ loai: 'NGU_KIM', ...coBan, soDong: 0 })).toMatch(/chưa có dòng/)
    expect(chanVeHoSo({ loai: 'NGU_KIM', ...coBan, khoa: true })).toMatch(/đã khoá/)
  })

  it('danh mục thiếu nhóm chỉ chặn khi có dòng phải thêm', () => {
    expect(chanVeHoSo({ loai: 'PANEL', ...coBan, maNhom: null })).toMatch(/chưa có nhóm/)
    expect(chanVeHoSo({ loai: 'PANEL', ...coBan, maNhom: null, soThem: 0 })).toBeNull()
  })
})

describe('xemVeHoSo — dấu vết và số đếm', () => {
  const dong = [
    bk('n1', 'NGŨ KIM', 'Bulong M6x30', { qty_per_product: 8 }),
    bk('n2', 'BAO BÌ', 'Thùng carton'),
  ]
  const cu = [hs('p1', 'HARDWARE', 'Bulong M6x30', { qty: 6 })]

  it('dấu vết đổi khi bảng kê hoặc hồ sơ cùng loại đổi, đứng yên khi không đổi', () => {
    const a = xem('NGU_KIM', dong, [], cu).phien
    expect(xem('NGU_KIM', dong, [], cu).phien).toBe(a)
    const dongDoi = [{ ...dong[0], qty_per_product: 10 }, dong[1]]
    expect(xem('NGU_KIM', dongDoi, [], cu).phien).not.toBe(a)
    expect(xem('NGU_KIM', dong, [], [{ ...cu[0], qty: 7 }]).phien).not.toBe(a)
    // Dòng loại khác đổi thì không ảnh hưởng.
    const khac = [dong[0], { ...dong[1], qty_per_product: 2 }]
    expect(xem('NGU_KIM', khac, [], cu).phien).toBe(a)
  })

  it('đếm dòng nhiều mã và dòng có quy đổi của riêng loại đó', () => {
    const d2 = [
      bk('n1', 'BAO BÌ', 'Nẹp góc', { buy_unit: 'Bì', per_buy_unit: 104 }),
      bk('n2', 'BAO BÌ', 'Thùng carton'),
      bk('n3', 'NGŨ KIM', 'Ốc'),
    ]
    const m2 = [
      ma('n2', 'BB-0001'),
      ma('n2', 'BB-0002'),
      ma('n2', 'BB-0002'),
      ma('n3', 'NK-0001'),
      ma('n3', 'NK-0002'),
    ]
    const x = xem('PACKAGING', d2, m2)
    expect(x.nhieuMa).toBe(1)
    expect(x.quyDoi).toBe(1)
  })

  it('hồ sơ khoá → chặn', () => {
    expect(xem('NGU_KIM', dong, [], cu, true).chan).toMatch(/đã khoá/)
  })
})
