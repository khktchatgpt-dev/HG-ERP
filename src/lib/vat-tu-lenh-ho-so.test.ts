import { describe, expect, it } from 'vitest'
import {
  chanLechDonVi,
  bangKeLo,
  chanLapLoai,
  chanSuaDongMua,
  laLoaiMua,
  loaiHoSoCo,
  loaiHoSoLo,
  nhomDeThem,
  theoTenNhomBangKe,
  loaiCuaMa,
  loaiCuaNhom,
  LY_DO_CHUA_MA,
  LY_DO_LECH_DON_VI,
  nhuCauTuHoSo,
  type HoSoMat,
  type HoSoPart,
} from './vat-tu-lenh-ho-so'
import {
  NGUON_HO_SO,
  tinhVatTuLenh,
  type VtlDongDon,
  type VtlLink,
  type VtlNeed,
} from './vat-tu-theo-lenh'

const part = (
  p: Partial<HoSoPart> & { product_id: string; part_name: string },
): HoSoPart => ({
  sort_order: 1,
  material_code: null,
  group_code: 'NGU_KIM',
  material_note: null,
  qty: 1,
  unit: 'cái',
  ...p,
})
const mat = (id: string, code: string, x: Partial<HoSoMat> = {}): HoSoMat => ({
  id,
  code,
  name: `Vật tư ${code}`,
  unit: 'Con',
  nhom: 'Bu lông',
  default_bar_length_m: null,
  ...x,
})
const MATS = [mat('m-bl', 'BUL0102', { name: 'Bu lông M8x45' }), mat('m-th', 'BB-0001')]

describe('nhuCauTuHoSo — dòng dựng từ định mức hồ sơ', () => {
  it('lấy mọi loại vật tư mua; khung, gỗ bỏ ra nhưng vẫn đếm', () => {
    const kq = nhuCauTuHoSo({
      spIds: ['sp1'],
      mats: MATS,
      parts: [
        part({ product_id: 'sp1', part_name: 'Chân trước', group_code: 'FRAME' }),
        part({ product_id: 'sp1', part_name: 'Nan gỗ', group_code: 'WOOD' }),
        part({ product_id: 'sp1', part_name: 'Nệm ngồi', group_code: 'CUSHION' }),
        part({
          product_id: 'sp1',
          part_name: 'Bu lông tay vịn',
          material_code: 'BUL0102',
          qty: 4,
        }),
        part({
          product_id: 'sp1',
          part_name: 'Thùng carton',
          group_code: 'PACKAGING',
          material_code: 'BB-0001',
          qty: 1,
        }),
      ],
    })
    expect(kq.dem.sp1).toEqual({ tong: 5, mua: 3, thay: 0 })
    // Thứ tự theo loại của biểu mẫu định mức: ngũ kim → nệm → bao bì.
    expect(
      kq.needs.map((n) => [n.group_name, n.name, n.qty_per_product, n.no_compare]),
    ).toEqual([
      ['Ngũ kim', 'Bu lông M8x45', 4, false],
      ['Nệm', 'Nệm ngồi', 1, true],
      ['Bao bì', 'Vật tư BB-0001', 1, false],
    ])
    expect(kq.needs.every((n) => n.source === NGUON_HO_SO)).toBe(true)
    // Dòng hồ sơ xếp sau mọi dòng bảng kê mua của cùng sản phẩm.
    expect(kq.needs.every((n) => n.sort_order > 100_000)).toBe(true)
    expect(kq.links.map((l) => [l.material_id, l.is_suggestion])).toEqual([
      ['m-bl', false],
      ['m-th', false],
    ])
  })

  it('cùng (sản phẩm, mã) gom một dòng: định mức cộng, ghi tên trên định mức', () => {
    const kq = nhuCauTuHoSo({
      spIds: ['sp1'],
      mats: MATS,
      parts: [
        part({
          product_id: 'sp1',
          part_name: 'Tay vịn',
          material_code: 'bul0102 ',
          qty: 4,
        }),
        part({
          product_id: 'sp1',
          sort_order: 2,
          part_name: 'Chân sau',
          material_code: 'BUL0102',
          qty: 6,
        }),
      ],
    })
    expect(kq.needs.length).toBe(1)
    expect(kq.needs[0]).toMatchObject({
      name: 'Bu lông M8x45',
      unit: 'Con',
      qty_per_product: 10,
      note: 'Tên ở định mức: Tay vịn · Chân sau',
    })
    expect(kq.links.length).toBe(1)
  })

  it('dòng chưa có mã kho: vẫn liệt kê, gom theo tên + đơn vị, không so', () => {
    const kq = nhuCauTuHoSo({
      spIds: ['sp1'],
      mats: MATS,
      parts: [
        part({ product_id: 'sp1', part_name: 'Vít M4 x 15', qty: 8 }),
        part({ product_id: 'sp1', sort_order: 2, part_name: 'vít m4x15', qty: 4 }),
        part({
          product_id: 'sp1',
          sort_order: 3,
          part_name: 'Gót chân',
          material_code: 'NK-9999',
          qty: 4,
        }),
      ],
    })
    expect(
      kq.needs.map((n) => [n.name, n.qty_per_product, n.no_compare, n.no_compare_reason]),
    ).toEqual([
      ['Vít M4 x 15', 12, true, LY_DO_CHUA_MA],
      ['Gót chân', 4, true, 'Mã NK-9999 không có trong danh mục kho'],
    ])
    expect(kq.links).toEqual([])
  })

  it('không đổi được sang đơn vị của mã: bỏ trống định mức, không so, nêu lý do', () => {
    const kq = nhuCauTuHoSo({
      spIds: ['sp1'],
      mats: [mat('m-bo', 'NK-0100', { unit: 'Bộ' })],
      parts: [
        part({
          product_id: 'sp1',
          part_name: 'Bản lề',
          material_code: 'NK-0100',
          qty: 2,
        }),
      ],
    })
    expect(kq.needs[0].qty_per_product).toBeNull()
    expect(kq.needs[0].no_compare).toBe(true)
    expect(kq.needs[0].no_compare_reason).toBeTruthy()
    // Vẫn giữ mã để người đọc thấy đơn đã đặt của mã đó.
    expect(kq.links.map((l) => l.material_id)).toEqual(['m-bo'])
  })

  it('chỉ dựng cho sản phẩm được hỏi; sản phẩm không có dòng nào vẫn có số đếm 0', () => {
    const kq = nhuCauTuHoSo({
      spIds: ['sp1', 'sp2'],
      mats: MATS,
      parts: [
        part({ product_id: 'sp1', part_name: 'A', material_code: 'BUL0102' }),
        part({ product_id: 'sp9', part_name: 'B', material_code: 'BUL0102' }),
      ],
    })
    expect(kq.needs.map((n) => n.product_id)).toEqual(['sp1'])
    expect(kq.dem).toEqual({
      sp1: { tong: 1, mua: 1, thay: 0 },
      sp2: { tong: 0, mua: 0, thay: 0 },
    })
  })

  it('loại bảng kê mua đang lo thì hồ sơ đứng ngoài — chỉ đếm, không dựng dòng', () => {
    const parts = [
      part({ product_id: 'sp1', part_name: 'Bu lông', material_code: 'BUL0102', qty: 4 }),
      part({
        product_id: 'sp1',
        sort_order: 2,
        part_name: 'Thùng carton',
        group_code: 'PACKAGING',
        material_code: 'BB-0001',
      }),
      part({ product_id: 'sp2', part_name: 'Bu lông', material_code: 'BUL0102', qty: 2 }),
    ]
    const kq = nhuCauTuHoSo({
      spIds: ['sp1', 'sp2'],
      mats: MATS,
      parts,
      // Bảng kê mua của sp1 có nhóm NGŨ KIM; sp2 chưa có bảng kê.
      daCo: bangKeLo([
        {
          id: 'b1',
          product_id: 'sp1',
          group_name: 'NGŨ KIM',
          name: 'Ốc',
          source: 'file_bom',
        },
      ]),
    })
    expect(kq.needs.map((n) => [n.product_id, n.group_name])).toEqual([
      ['sp1', 'Bao bì'],
      ['sp2', 'Ngũ kim'],
    ])
    expect(kq.dem).toEqual({
      sp1: { tong: 2, mua: 2, thay: 1 },
      sp2: { tong: 1, mua: 1, thay: 0 },
    })
  })
})

describe('người chỉ có quyền vật tư mua sửa một dòng định mức ở hồ sơ', () => {
  it('nhóm vật tư mua, không đổi cụm: được', () => {
    expect(chanSuaDongMua({ nhom: ['NGU_KIM'], doiCum: false })).toBeNull()
    expect(chanSuaDongMua({ nhom: ['hardware', 'PACKAGING'], doiCum: false })).toBeNull()
  })

  it('dòng khung / gỗ, hoặc chuyển dòng sang khung / gỗ: chặn', () => {
    expect(chanSuaDongMua({ nhom: ['FRAME'], doiCum: false })).toMatch(/Khung và gỗ/)
    expect(chanSuaDongMua({ nhom: ['NGU_KIM', 'WOOD'], doiCum: false })).toMatch(
      /Khung và gỗ/,
    )
  })

  it('đổi cụm của dòng: chặn', () => {
    expect(chanSuaDongMua({ nhom: ['NGU_KIM'], doiCum: true })).toMatch(/cụm/)
  })
})

describe('loại vật tư — khoá chung của bảng kê mua và định mức hồ sơ', () => {
  it('mã loại của định mức: HARDWARE là NGU_KIM; khung, gỗ không phải vật tư mua', () => {
    expect(loaiCuaMa(' hardware ')).toBe('NGU_KIM')
    expect(loaiCuaMa(null)).toBe('OTHER')
    expect(['FRAME', 'WOOD', 'PANEL', 'SON_HC', null].map(laLoaiMua)).toEqual([
      false,
      false,
      true,
      true,
      true,
    ])
  })

  it('tên nhóm chữ tự do của bảng kê quy về mã loại của định mức', () => {
    expect(
      [
        'BAO BÌ',
        'Xốp',
        'BỘ SỬA  MẶT BÀN',
        'NGŨ KIM',
        'Mặt bàn',
        'SƠN',
        'Sơn & hoá chất',
      ].map(loaiCuaNhom),
    ).toEqual([
      'PACKAGING',
      'PACKAGING',
      'PACKAGING',
      'NGU_KIM',
      'PANEL',
      'SON_HC',
      'SON_HC',
    ])
    expect(['NỆM', 'Vải', 'DÂY ĐAN', 'PHÔI', 'packaging', ''].map(loaiCuaNhom)).toEqual([
      'CUSHION',
      'FABRIC',
      'DAY_DAN',
      'OTHER',
      'PACKAGING',
      'OTHER',
    ])
  })

  it('tên nhóm lạ thành loại riêng — không che loại nào của hồ sơ', () => {
    expect(loaiCuaNhom('Keo dán')).toBe('ten:KEO DAN')
  })

  it('bangKeLo: gom loại, mã đã chọn, tên theo sản phẩm; bỏ dòng dựng từ hồ sơ', () => {
    const lo = bangKeLo(
      [
        {
          id: 'b1',
          product_id: 'a',
          group_name: 'BAO BÌ',
          name: 'Thùng  Carton',
          source: 'file_bom',
        },
        {
          id: 'b2',
          product_id: 'a',
          group_name: 'XỐP',
          name: 'Xốp 20x30',
          source: 'manual',
        },
        {
          id: 'h1',
          product_id: 'a',
          group_name: 'Ngũ kim',
          name: 'Ốc',
          source: NGUON_HO_SO,
        },
        { id: 'b3', product_id: 'b', group_name: 'NỆM', name: 'Nệm', source: null },
      ],
      [
        { need_id: 'b1', material_id: 'm1', is_suggestion: false },
        { need_id: 'b2', material_id: 'm2', is_suggestion: true },
        { need_id: 'h1', material_id: 'm3', is_suggestion: false },
      ],
    )
    expect([...lo.loai.get('a')!]).toEqual(['PACKAGING'])
    expect([...lo.loai.get('b')!]).toEqual(['CUSHION'])
    // Mã gợi ý (chưa ai chọn) và mã của dòng hồ sơ không tính.
    expect([...lo.ma.get('a')!]).toEqual(['m1'])
    expect([...lo.ten.get('a')!]).toEqual(['thùng carton', 'xốp 20x30'])
  })

  it('khác loại nhưng trùng mã kho hoặc trùng tên với bảng kê: hồ sơ đứng ngoài', () => {
    const kq = nhuCauTuHoSo({
      spIds: ['sp1'],
      mats: MATS,
      parts: [
        // Bảng kê xếp bu lông này ở nhóm MẶT BÀN và đã chọn đúng mã → không đếm đôi.
        part({
          product_id: 'sp1',
          part_name: 'Bu lông',
          material_code: 'BUL0102',
          qty: 4,
        }),
        // Chưa mã, trùng tên dòng bảng kê.
        part({
          product_id: 'sp1',
          sort_order: 2,
          part_name: 'Mặt bàn tròn  Cemboard',
          group_code: 'PACKAGING',
        }),
        part({
          product_id: 'sp1',
          sort_order: 3,
          part_name: 'Màng foam',
          group_code: 'PACKAGING',
        }),
      ],
      daCo: bangKeLo(
        [
          {
            id: 'b1',
            product_id: 'sp1',
            group_name: 'MẶT BÀN',
            name: 'Mặt bàn tròn Cemboard',
            source: 'file_bom',
          },
          {
            id: 'b2',
            product_id: 'sp1',
            group_name: 'MẶT BÀN',
            name: 'Ốc mặt bàn',
            source: 'file_bom',
          },
        ],
        [{ need_id: 'b2', material_id: 'm-bl', is_suggestion: false }],
      ),
    })
    expect(kq.needs.map((n) => n.name)).toEqual(['Màng foam'])
    expect(kq.dem.sp1).toEqual({ tong: 3, mua: 3, thay: 2 })
  })
})

describe('bảng kê mua không mở loại mà định mức hồ sơ đang lo', () => {
  const HS = loaiHoSoCo([
    { product_id: 'sp1', group_code: 'PACKAGING' },
    { product_id: 'sp1', group_code: 'hardware' },
    { product_id: 'sp1', group_code: 'FRAME' },
    { product_id: 'sp1', group_code: 'NGU_KIM' },
    { product_id: 'sp1', group_code: null },
    { product_id: 'sp2', group_code: 'WOOD' },
  ])

  it('loaiHoSoCo: loại vật tư mua theo thứ tự biểu mẫu; khung, gỗ không tính', () => {
    expect(HS.get('sp1')).toEqual(['NGU_KIM', 'PACKAGING', 'OTHER'])
    expect(HS.has('sp2')).toBe(false)
  })

  it('loaiHoSoLo: loại hồ sơ có mà bảng kê của sản phẩm chưa có dòng', () => {
    expect(loaiHoSoLo(HS.get('sp1'), ['NGŨ KIM', 'SƠN'])).toEqual(['PACKAGING', 'OTHER'])
    // XỐP cũng là bao bì: bảng kê đã lo loại đó.
    expect(loaiHoSoLo(HS.get('sp1'), ['NGŨ KIM', 'XỐP', 'Khác'])).toEqual([])
    expect(loaiHoSoLo(undefined, ['NGŨ KIM'])).toEqual([])
  })

  it('chanLapLoai: chặn mở loại hồ sơ đang lo; loại bảng kê đã có thì thêm được', () => {
    const hsLoai = HS.get('sp1')
    const nhomBangKe = ['NGŨ KIM', 'SƠN']
    expect(chanLapLoai({ nhom: 'BAO BÌ', nhomBangKe, hsLoai })).toBe(
      'Bao bì của sản phẩm này đang lấy số cần từ định mức hồ sơ — thêm, sửa ở hồ sơ sản phẩm.',
    )
    expect(chanLapLoai({ nhom: 'Xốp', nhomBangKe, hsLoai })).not.toBeNull()
    expect(chanLapLoai({ nhom: 'NGŨ KIM', nhomBangKe, hsLoai })).toBeNull()
    // Loại hồ sơ không có (nệm): Cung ứng lập bảng kê cho loại đó.
    expect(chanLapLoai({ nhom: 'NỆM', nhomBangKe, hsLoai })).toBeNull()
    // Sản phẩm chưa có định mức vật tư mua nào: không chặn gì.
    expect(chanLapLoai({ nhom: 'BAO BÌ', nhomBangKe, hsLoai: [] })).toBeNull()
  })

  it('theoTenNhomBangKe: dòng hồ sơ theo cách ghi tên nhóm của bảng kê', () => {
    const hs = nhuCauTuHoSo({
      spIds: ['sp1'],
      mats: MATS,
      parts: [
        part({ product_id: 'sp1', part_name: 'Bu lông', material_code: 'BUL0102' }),
        part({
          product_id: 'sp1',
          sort_order: 2,
          part_name: 'Thùng',
          group_code: 'PACKAGING',
          material_code: 'BB-0001',
        }),
      ],
    }).needs
    const kq = theoTenNhomBangKe(hs, [{ group_name: 'BAO BÌ' }, { group_name: 'XỐP' }])
    expect(kq.map((n) => n.group_name)).toEqual(['Ngũ kim', 'BAO BÌ'])
    // Lệnh không có bảng kê: giữ nguyên mảng.
    expect(theoTenNhomBangKe(hs, [])).toBe(hs)
  })
})

describe('nhomDeThem — nhóm để chọn khi thêm một dòng bảng kê', () => {
  it('lệnh chưa có bảng kê nào: các nhãn chuẩn của loại vật tư mua, không khung, gỗ', () => {
    const ds = nhomDeThem([], [])
    expect(ds[0]).toBe('Tấm')
    expect(ds).toContain('Bao bì')
    expect(ds).toContain('Khác')
    expect(ds).not.toContain('Khung sắt/nhôm')
    expect(ds).not.toContain('Gỗ')
    // HARDWARE và NGU_KIM là một loại: chỉ một nhãn "Ngũ kim".
    expect(ds.filter((x) => x === 'Ngũ kim')).toHaveLength(1)
  })

  it('nhóm của sản phẩm trước, nhóm của lệnh sau, rồi mới tới loại còn thiếu', () => {
    const ds = nhomDeThem(['NGŨ KIM'], ['SƠN', 'NGŨ KIM', 'BAO BÌ'])
    expect(ds.slice(0, 3)).toEqual(['NGŨ KIM', 'SƠN', 'BAO BÌ'])
    expect(ds).toContain('Tem nhãn')
  })

  it('loại đã có nhóm thì không thêm nhãn chuẩn — một loại không tách thành hai nhóm', () => {
    const ds = nhomDeThem([], ['SƠN', 'XỐP', 'PHÔI'])
    expect(ds).not.toContain('Sơn & hoá chất')
    expect(ds).not.toContain('Bao bì')
    expect(ds).not.toContain('Khác')
  })
})

describe('định mức hồ sơ đi cùng phép tính với bảng kê mua', () => {
  const dd = (p: Partial<VtlDongDon> & { line_id: string }): VtlDongDon => ({
    po_id: 'po1',
    po_code: 'PO-2026-0300',
    status: 'confirmed',
    ngay: '2026-12-01',
    ncc: null,
    material_id: 'm-bl',
    ten: 'Bu lông M8x45',
    dvt: 'Con',
    nhom: 'Bu lông',
    spec: null,
    qty: 0,
    ve: 0,
    closed: false,
    ...p,
  })

  it('cần = số sản phẩm × định mức; trừ đơn đã đặt theo mã; tờ ghi nguồn hồ sơ', () => {
    const hs = nhuCauTuHoSo({
      spIds: ['ghe', 'ban'],
      mats: MATS,
      parts: [
        part({
          product_id: 'ghe',
          part_name: 'Tay vịn',
          material_code: 'BUL0102',
          qty: 4,
        }),
        part({ product_id: 'ban', part_name: 'Chân', material_code: 'BUL0102', qty: 8 }),
        part({ product_id: 'ban', sort_order: 2, part_name: 'Nút nhựa', qty: 4 }),
      ],
    })
    const kq = tinhVatTuLenh({
      sps: [
        { id: 'ghe', code: 'CH01', ten: 'Ghế', sl: 100, maKhach: null, dvt: 'cái' },
        { id: 'ban', code: 'TB01', ten: 'Bàn', sl: 50, maKhach: null, dvt: 'cái' },
      ],
      needs: hs.needs,
      links: hs.links,
      mats: hs.mats,
      dongDon: [dd({ line_id: 'l1', qty: 500, ve: 300 })],
      lanVe: [],
      ton: new Map([['m-bl', 20]]),
    })
    const bl = kq.vatTu.find((v) => v.ten === 'Bu lông M8x45')!
    // 100 × 4 + 50 × 8 = 800; đặt 500, về 300.
    expect([bl.can, bl.dat, bl.ve, bl.con, bl.thieu, bl.tt]).toEqual([
      800,
      500,
      300,
      300,
      500,
      'dat_thieu',
    ])
    expect([bl.soDong, bl.hoSo, bl.soSp]).toEqual([2, 2, 2])
    const nut = kq.vatTu.find((v) => v.ten === 'Nút nhựa')!
    expect([nut.can, nut.tt, nut.khongSo]).toEqual([null, 'khong_so', LY_DO_CHUA_MA])
    expect(kq.sp.map((s) => [s.id, s.nguon, s.soDong, s.soBk])).toEqual([
      ['ghe', 'ho_so', 1, 0],
      ['ban', 'ho_so', 2, 0],
    ])
    expect(kq.canRa).toEqual([])
  })

  it('một sản phẩm hai nguồn: tờ ghi cả hai, đếm riêng dòng bảng kê', () => {
    const bk: VtlNeed = {
      id: 'bk1',
      product_id: 'ghe',
      sort_order: 1,
      group_name: 'NỆM',
      name: 'Nệm ngồi',
      spec: null,
      unit: 'cái',
      qty_per_product: 1,
      buy_unit: null,
      per_buy_unit: null,
      shared_name: null,
      no_compare: false,
      no_compare_reason: null,
      uncertain: false,
      source: 'manual',
      source_note: null,
      note: null,
      question: null,
      question_to: null,
      reviewed_at: null,
      reviewed_by_name: null,
      created_at: '',
      updated_at: '',
    }
    const hs = nhuCauTuHoSo({
      spIds: ['ghe'],
      mats: MATS,
      parts: [
        part({
          product_id: 'ghe',
          part_name: 'Tay vịn',
          material_code: 'BUL0102',
          qty: 4,
        }),
        part({
          product_id: 'ghe',
          sort_order: 2,
          part_name: 'Nệm cũ',
          group_code: 'CUSHION',
        }),
      ],
      daCo: bangKeLo([bk]),
    })
    const kq = tinhVatTuLenh({
      sps: [{ id: 'ghe', code: 'CH01', ten: 'Ghế', sl: 100, maKhach: null, dvt: 'cái' }],
      needs: [bk, ...hs.needs],
      links: hs.links,
      mats: hs.mats,
      dongDon: [],
      lanVe: [],
      ton: new Map(),
    })
    expect(kq.sp.map((s) => [s.nguon, s.soDong, s.soBk])).toEqual([['ca_hai', 2, 1]])
    // Nệm chỉ còn dòng của bảng kê; dòng nệm của hồ sơ không góp số.
    expect(kq.dong.map((d) => [d.ten, d.nguonLoai])).toEqual([
      ['Nệm ngồi', 'manual'],
      ['Bu lông M8x45', NGUON_HO_SO],
    ])
  })
})

describe('chanLechDonVi — lệnh có cả bảng kê mua lẫn định mức hồ sơ', () => {
  const need = (p: Partial<VtlNeed> & { id: string; product_id: string }): VtlNeed => ({
    sort_order: 1,
    group_name: 'Ngũ kim',
    name: p.id,
    spec: null,
    unit: 'cái',
    qty_per_product: 1,
    buy_unit: null,
    per_buy_unit: null,
    shared_name: null,
    no_compare: false,
    no_compare_reason: null,
    uncertain: false,
    source: 'file_bom',
    source_note: null,
    note: null,
    question: null,
    question_to: null,
    reviewed_at: null,
    reviewed_by_name: null,
    created_at: '',
    updated_at: '',
    ...p,
  })
  const link = (need_id: string, material_id: string): VtlLink => ({
    need_id,
    material_id,
    spec_match: null,
    is_suggestion: false,
  })

  it('bảng kê có quy đổi, hồ sơ chung mã: dòng hồ sơ thành không so', () => {
    const needs = [
      need({ id: 'bk', product_id: 'a', unit: 'm', buy_unit: 'cuộn', per_buy_unit: 50 }),
      need({ id: 'hs', product_id: 'b', unit: 'Cuộn', source: NGUON_HO_SO }),
    ]
    const kq = chanLechDonVi(needs, [link('bk', 'm1'), link('hs', 'm1')])
    expect(kq.map((n) => [n.id, n.no_compare, n.no_compare_reason])).toEqual([
      ['bk', false, null],
      ['hs', true, LY_DO_LECH_DON_VI],
    ])
  })

  it('cùng đơn vị đếm chiếc (cái / con): cộng được, giữ nguyên', () => {
    const needs = [
      need({ id: 'bk', product_id: 'a', unit: 'cái' }),
      need({ id: 'hs', product_id: 'b', unit: 'Con', source: NGUON_HO_SO }),
    ]
    expect(chanLechDonVi(needs, [link('bk', 'm1'), link('hs', 'm1')])).toBe(needs)
  })

  it('khác mã thì không đụng; lệnh chỉ một nguồn trả nguyên mảng', () => {
    const needs = [
      need({ id: 'bk', product_id: 'a', unit: 'm', per_buy_unit: 50, buy_unit: 'cuộn' }),
      need({ id: 'hs', product_id: 'b', unit: 'Con', source: NGUON_HO_SO }),
    ]
    expect(chanLechDonVi(needs, [link('bk', 'm1'), link('hs', 'm2')])).toBe(needs)
    const chiHs = [need({ id: 'hs', product_id: 'b', source: NGUON_HO_SO })]
    expect(chanLechDonVi(chiHs, [])).toBe(chiHs)
  })
})
