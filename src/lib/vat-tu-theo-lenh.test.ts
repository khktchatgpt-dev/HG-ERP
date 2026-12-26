import { describe, expect, it } from 'vitest'
import { buildNpl, type NplDon, type NplDong, type NplLenh } from './npl-theo-lenh'
import {
  conPhaiDat,
  conViec,
  demViecVtl,
  demVtl,
  dmVtl,
  dongCuaLenh,
  dongXemVtl,
  gomVatTu,
  khoaGhiVtl,
  locCua,
  ngayVtl,
  soQc,
  soVtl,
  tenGonVtl,
  tenTabVtl,
  tienToChung,
  tinhCanVtl,
  tinhVatTuLenh,
  trangThaiVtl,
  viecCua,
  VTL_TT,
  VTL_VIEC,
  xemTruocVtl,
  xepVatTu,
  type VtlDongDon,
  type VtlDongRaw,
  type VtlDonRaw,
  type VtlGhiLenh,
  type VtlLink,
  type VtlNeed,
} from './vat-tu-theo-lenh'

const need = (p: Partial<VtlNeed> & { id: string; product_id: string }): VtlNeed => ({
  sort_order: 1,
  group_name: 'NGŨ KIM',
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
  created_at: '2026-12-22T09:20:00+00:00',
  updated_at: '2026-12-22T09:20:00+00:00',
  ...p,
})
const link = (
  need_id: string,
  material_id: string,
  x: Partial<VtlLink> = {},
): VtlLink => ({ need_id, material_id, spec_match: null, is_suggestion: false, ...x })
const dd = (p: Partial<VtlDongDon> & { line_id: string }): VtlDongDon => ({
  po_id: 'po1',
  po_code: 'PO-2026-0086',
  status: 'confirmed',
  ngay: '2026-09-23',
  ncc: null,
  material_id: 'm1',
  ten: 'Bulon 8X20X15 M',
  dvt: 'Con',
  nhom: 'Bu lông',
  spec: null,
  qty: 0,
  ve: 0,
  closed: false,
  ...p,
})

describe('soQc', () => {
  it('lấy các số, xếp tăng dần — thứ tự và dấu ngăn không đổi kết quả', () => {
    expect(soQc('660*165*190')).toBe('165x190x660')
    expect(soQc('165 x 190 x 660 mm')).toBe('165x190x660')
    expect(soQc('1,2x2,4')).toBe('1.2x2.4')
    expect(soQc(null)).toBe('')
  })
})

describe('trangThaiVtl', () => {
  it('không có số cần thì không so', () => {
    expect(trangThaiVtl(null, 100, 0, 100, 5)).toBe('khong_so')
  })
  it('chưa đặt: nháp trước, rồi tồn kho, rồi chưa có đơn', () => {
    expect(trangThaiVtl(10, 0, 4, 0, 99)).toBe('don_nhap')
    expect(trangThaiVtl(10, 0, 0, 0, 3)).toBe('chua_don_co_ton')
    expect(trangThaiVtl(10, 0, 0, 0, 0)).toBe('chua_don')
  })
  it('đã đặt: thiếu → chờ về → đủ', () => {
    expect(trangThaiVtl(10, 6, 0, 6, 0)).toBe('dat_thieu')
    expect(trangThaiVtl(10, 10, 0, 4, 0)).toBe('cho_ve')
    expect(trangThaiVtl(10, 12, 0, 10, 0)).toBe('du')
  })
  it('đơn nháp không cứu được dòng đặt thiếu', () => {
    expect(trangThaiVtl(10, 6, 4, 0, 0)).toBe('dat_thieu')
  })
  it('bảng kê ghi 0 thì không có gì phải đặt', () => {
    expect(trangThaiVtl(0, 0, 0, 0, 0)).toBe('du')
    expect(trangThaiVtl(0, 0, 5, 0, 9)).toBe('du')
  })
  it('chưa gắn mã: chưa có đơn nào thì là "chưa gắn mã", không phải chưa đặt hay kho có tồn', () => {
    // Đơn chỉ dò được theo mã đã chọn — không có mã thì "đã đặt = 0" chỉ là chưa biết.
    expect(trangThaiVtl(10, 0, 0, 0, 0, false)).toBe('chua_ma')
    // Tồn của mã máy gợi ý không làm dòng thành "kho có tồn".
    expect(trangThaiVtl(10, 0, 0, 0, 60, false)).toBe('chua_ma')
    // Không so được, hay bảng kê ghi 0, vẫn nói như cũ dù chưa có mã.
    expect(trangThaiVtl(null, 0, 0, 0, 0, false)).toBe('khong_so')
    expect(trangThaiVtl(0, 0, 0, 0, 0, false)).toBe('du')
    // Bỏ trống tham số = đã có mã (các chỗ gọi cũ không đổi nghĩa).
    expect(trangThaiVtl(10, 0, 0, 0, 0)).toBe('chua_don')
  })
  it('ô lọc: mỗi tình trạng nằm đúng một ô; còn phải đặt gồm bốn tình trạng CÓ MÃ', () => {
    expect(locCua('chua_don_co_ton')).toBe('con')
    expect(locCua('don_nhap')).toBe('con')
    expect(locCua('chua_ma')).toBe('chua_ma')
    expect(locCua('cho_ve')).toBe('cho_ve')
    expect(locCua('du')).toBe('du')
    expect(locCua('khong_so')).toBe('khong_so')
    expect(locCua('khong_dat')).toBe('khong_dat')
    expect(VTL_TT.filter(conPhaiDat)).toEqual([
      'chua_don',
      'chua_don_co_ton',
      'don_nhap',
      'dat_thieu',
    ])
  })
  it('ba việc trong ô Còn phải đặt: mỗi tình trạng còn phải đặt thuộc đúng một việc', () => {
    expect(viecCua('dat_thieu')).toBe('dat_them')
    expect(viecCua('chua_don')).toBe('dat_them')
    expect(viecCua('don_nhap')).toBe('gui_nhap')
    expect(viecCua('chua_don_co_ton')).toBe('xem_ton')
    // Có việc ⇔ còn phải đặt — chưa gắn mã, chờ về, đủ… không thuộc việc nào.
    for (const tt of VTL_TT) expect(viecCua(tt) != null).toBe(conPhaiDat(tt))
    expect(new Set(VTL_TT.map(viecCua).filter(Boolean))).toEqual(new Set(VTL_VIEC))
  })
  it('còn việc = còn phải đặt hoặc chưa gắn mã — tập đánh dấu "không phải đặt" được', () => {
    expect(VTL_TT.filter(conViec)).toEqual([
      'chua_don',
      'chua_don_co_ton',
      'don_nhap',
      'dat_thieu',
      'chua_ma',
    ])
  })
})

describe('gomVatTu', () => {
  const ds = ['a', 'b', 'c', 'd', 'e'].map((id) => ({
    id,
    shared_name: null as string | null,
  }))
  it('chung một mã đã chọn là một vật tư', () => {
    expect(gomVatTu(ds, [link('a', 'm1'), link('c', 'm1')])).toEqual([
      ['a', 'c'],
      ['b'],
      ['d'],
      ['e'],
    ])
  })
  it('mã gợi ý không gom', () => {
    expect(
      gomVatTu(ds.slice(0, 2), [
        link('a', 'm1', { is_suggestion: true }),
        link('b', 'm1'),
      ]),
    ).toEqual([['a'], ['b']])
  })
  it('cùng mã khác quy cách khớp là hai vật tư; cùng quy cách viết khác nhau là một', () => {
    expect(
      gomVatTu(ds.slice(0, 3), [
        link('a', 'm1', { spec_match: '660x165x190' }),
        link('b', 'm1', { spec_match: '550x230x230' }),
        link('c', 'm1', { spec_match: '165*190*660' }),
      ]),
    ).toEqual([['a', 'c'], ['b']])
  })
  it('tên gom nối các dòng chưa có mã; nối bắc cầu qua mã', () => {
    const co = [
      { id: 'a', shared_name: 'Bì kít' },
      { id: 'b', shared_name: null },
      { id: 'c', shared_name: 'Bì kít' },
      { id: 'd', shared_name: null },
    ]
    expect(gomVatTu(co, [link('c', 'm9'), link('d', 'm9')])).toEqual([
      ['a', 'c', 'd'],
      ['b'],
    ])
  })
})

describe('dongCuaLenh', () => {
  const L1: NplLenh = { id: 'L1', code: '01/26', ship_date: '2026-12-01' }
  const L2: NplLenh = { id: 'L2', code: '02/26', ship_date: '2027-01-10' }
  const lenhById = new Map([L1, L2].map((l) => [l.id, l]))
  const dons: (VtlDonRaw & { extra?: string[] })[] = [
    {
      id: 'p1',
      code: 'PO-1',
      status: 'confirmed',
      ngay: '2026-09-01',
      production_order_id: 'L2',
      ncc: null,
    },
    {
      id: 'p2',
      code: 'PO-2',
      status: 'draft',
      ngay: '2026-09-02',
      production_order_id: 'L2',
      ncc: null,
    },
    {
      id: 'p3',
      code: 'PO-3',
      status: 'partial',
      ngay: '2026-09-03',
      production_order_id: 'L1',
      ncc: null,
    },
    {
      id: 'p4',
      code: 'PO-4',
      status: 'cancelled',
      ngay: '2026-09-04',
      production_order_id: 'L2',
      ncc: null,
    },
    {
      id: 'p5',
      code: 'PO-5',
      status: 'ordered',
      ngay: '2026-09-05',
      production_order_id: null,
      ncc: null,
    },
  ]
  const dongs: VtlDongRaw[] = [
    {
      id: 'd1',
      po_id: 'p1',
      material_id: 'm1',
      ten: 'A',
      dvt: 'cái',
      nhom: null,
      spec: null,
      qty: 100,
      received: 40,
      closed: false,
    },
    {
      id: 'd2',
      po_id: 'p1',
      material_id: 'm1',
      ten: 'A',
      dvt: 'cái',
      nhom: null,
      spec: '10x20',
      qty: 50,
      received: 50,
      closed: false,
    },
    {
      id: 'd3',
      po_id: 'p2',
      material_id: 'm2',
      ten: 'B',
      dvt: 'cái',
      nhom: null,
      spec: null,
      qty: 30,
      received: 0,
      closed: false,
    },
    // Dòng của đơn lệnh 01 chia 60 cho lệnh 01, 40 cho lệnh 02; về 70 → lệnh xuất trước nhận trước.
    {
      id: 'd4',
      po_id: 'p3',
      material_id: 'm3',
      ten: 'C',
      dvt: 'cái',
      nhom: null,
      spec: null,
      qty: 100,
      received: 70,
      closed: false,
    },
    {
      id: 'd5',
      po_id: 'p4',
      material_id: 'm1',
      ten: 'A',
      dvt: 'cái',
      nhom: null,
      spec: null,
      qty: 999,
      received: 0,
      closed: false,
    },
    // Đơn ngoài lệnh, chia hết cho lệnh 02.
    {
      id: 'd6',
      po_id: 'p5',
      material_id: 'm4',
      ten: 'D',
      dvt: 'cái',
      nhom: null,
      spec: null,
      qty: 20,
      received: 5,
      closed: false,
    },
    {
      id: 'd7',
      po_id: 'p3',
      material_id: 'm5',
      ten: 'E',
      dvt: 'cái',
      nhom: null,
      spec: null,
      qty: 8,
      received: 8,
      closed: false,
    },
  ]
  const phans = [
    { line_id: 'd4', production_order_id: 'L1', qty: 60 },
    { line_id: 'd4', production_order_id: 'L2', qty: 40 },
    { line_id: 'd6', production_order_id: 'L2', qty: 20 },
  ]
  const ra = dongCuaLenh({ lsx: L2, lenhById, dons, dongs, phans })

  it('lấy dòng của đơn có lệnh chính, phần chia sang lệnh, bỏ đơn huỷ và dòng của lệnh khác', () => {
    expect(ra.map((r) => [r.line_id, r.qty, r.ve])).toEqual([
      ['d1', 100, 40],
      ['d2', 50, 50],
      ['d3', 30, 0],
      ['d4', 40, 10],
      ['d6', 20, 5],
    ])
  })

  it('cộng theo (đơn, mã) ra đúng số của màn NPL theo lệnh', () => {
    const nplDons: NplDon[] = dons.map((d) => ({
      id: d.id,
      code: d.code,
      status: d.status,
      expected_at: null,
      production_order_id: d.production_order_id,
      supplier: '',
      assignee: null,
      assignee_id: null,
      extra_lsx_ids: [],
    }))
    const nplDongs: NplDong[] = dongs.map((d) => ({
      id: d.id,
      po_id: d.po_id,
      material_id: d.material_id,
      ma: d.material_id ?? '—',
      ten: d.ten,
      dvt: d.dvt,
      nhom: d.nhom,
      qty: d.qty,
      received: d.received,
      closed: d.closed,
    }))
    const npl = buildNpl({
      active: [L2],
      lenhById,
      dons: nplDons,
      dongs: nplDongs,
      phans,
      today: '2026-12-22',
    })
    const cong = new Map<string, { dat: number; ve: number }>()
    for (const r of ra) {
      const k = `${r.po_id}|${r.material_id}`
      const c = cong.get(k) ?? { dat: 0, ve: 0 }
      c.dat += r.qty
      c.ve += r.ve
      cong.set(k, c)
    }
    expect(npl.length).toBe(cong.size)
    for (const n of npl) {
      expect(cong.get(`${n.po_id}|${n.material_id}`)).toEqual({ dat: n.dat, ve: n.ve })
    }
  })
})

describe('tinhVatTuLenh', () => {
  const sps = [
    { id: 'ban', code: '2723874', ten: 'Bàn vuông', sl: 2126, maKhach: null, dvt: 'cái' },
    {
      id: 'bang',
      code: 'BN0229HG-IR',
      ten: 'Băng 1',
      sl: 5628,
      maKhach: '2722876',
      dvt: 'cái',
    },
    { id: 'sofa', code: '2723876-A', ten: 'Sofa', sl: 1950, maKhach: null, dvt: 'bộ' },
  ]
  const needs: VtlNeed[] = [
    need({
      id: 'n1',
      product_id: 'ban',
      name: 'Bulong m8x20',
      qty_per_product: 4,
      question: 'Thiếu 6.500?',
      question_to: 'Chị Nga',
      uncertain: true,
    }),
    need({
      id: 'n2',
      product_id: 'ban',
      sort_order: 2,
      name: 'Túi VT',
      qty_per_product: 6,
      shared_name: 'Bì kít',
    }),
    need({
      id: 'n3',
      product_id: 'ban',
      sort_order: 3,
      name: 'Dây rút 5x400',
      qty_per_product: 3,
      shared_name: 'Dây rút 5x400',
      buy_unit: 'Bì (104 sợi)',
      per_buy_unit: 104,
    }),
    need({
      id: 'n4',
      product_id: 'ban',
      sort_order: 4,
      name: 'Foam quấn',
      qty_per_product: null,
    }),
    need({
      id: 'n5',
      product_id: 'ban',
      sort_order: 5,
      name: 'Hướng dẫn lắp ráp',
      qty_per_product: 1,
    }),
    need({ id: 'n6', product_id: 'bang', name: 'Bulong m8x20', qty_per_product: 4 }),
    need({
      id: 'n7',
      product_id: 'bang',
      sort_order: 2,
      name: 'Bì kít bỏ VT',
      qty_per_product: 1,
      shared_name: 'Bì kít',
    }),
    need({
      id: 'n8',
      product_id: 'sofa',
      name: 'Bulong m8x20',
      qty_per_product: 4,
      reviewed_at: '2026-12-22T00:00:00Z',
      reviewed_by_name: 'Nga',
      updated_at: '2026-12-23T03:41:00+00:00',
    }),
    need({
      id: 'n9',
      product_id: 'sofa',
      sort_order: 2,
      name: 'Hộp chèn số 1',
      qty_per_product: 1,
    }),
    need({
      id: 'n10',
      product_id: 'sofa',
      sort_order: 3,
      name: 'Hộp chèn số 2',
      qty_per_product: 2,
    }),
    need({
      id: 'n11',
      product_id: 'sofa',
      sort_order: 4,
      name: 'Nẹp V carton',
      qty_per_product: 1,
      uncertain: true,
      note: 'File BOM ghi 1, đơn đặt 4.',
    }),
  ]
  const links: VtlLink[] = [
    link('n1', 'bul'),
    link('n6', 'bul'),
    link('n8', 'bul'),
    link('n3', 'dayrut', { is_suggestion: true }),
    link('n4', 'foam'),
    link('n5', 'hdlr'),
    link('n9', 'hop', { spec_match: '660x165x190' }),
    link('n10', 'hop', { spec_match: '550x230x230' }),
    link('n11', 'nep'),
  ]
  const mats = [
    { id: 'bul', code: 'BUL0085', name: 'Bulon 8X20X15 M', unit: 'Con', nhom: 'Bu lông' },
    { id: 'dayrut', code: 'BB-0119', name: 'Dây rút 5x400', unit: 'Bì', nhom: 'Bao bì' },
    { id: 'foam', code: 'XM-0107', name: 'Foam', unit: 'Cuộn', nhom: 'Xốp' },
    { id: 'hdlr', code: 'BB-0057', name: 'HDLR', unit: 'Tờ', nhom: 'Bao bì' },
    { id: 'hop', code: 'BB-0148', name: 'Hộp chèn', unit: 'Cái', nhom: 'Bao bì' },
    { id: 'nep', code: 'BAO0734', name: 'Nẹp V', unit: 'Thanh', nhom: 'Bao bì' },
    { id: 'thep', code: 'ST-0190', name: 'Sắt phi 21', unit: 'Cây', nhom: 'Sắt thép' },
  ]
  const dongDon: VtlDongDon[] = [
    dd({ line_id: 'l1', material_id: 'bul', qty: 32316, ve: 32316 }),
    dd({
      line_id: 'l2',
      po_id: 'po2',
      po_code: 'PO-2026-0158',
      status: 'draft',
      ngay: '2026-10-20',
      material_id: 'hdlr',
      ten: 'HDLR',
      qty: 2126,
    }),
    dd({
      line_id: 'l3',
      po_id: 'po3',
      po_code: 'PO-2026-0101',
      ngay: '2026-10-01',
      material_id: 'foam',
      ten: 'Foam',
      qty: 225,
      ve: 60,
    }),
    dd({
      line_id: 'l4',
      po_id: 'po4',
      po_code: 'PO-2026-0120',
      ngay: '2026-10-05',
      material_id: 'hop',
      ten: 'Hộp chèn',
      spec: '660*165*190',
      qty: 1950,
      ve: 1000,
    }),
    dd({
      line_id: 'l5',
      po_id: 'po4',
      po_code: 'PO-2026-0120',
      ngay: '2026-10-05',
      material_id: 'hop',
      ten: 'Hộp chèn',
      spec: '550*230*230',
      qty: 3900,
      ve: 3900,
    }),
    dd({
      line_id: 'l6',
      po_id: 'po4',
      po_code: 'PO-2026-0120',
      ngay: '2026-10-05',
      material_id: 'hop',
      ten: 'Hộp chèn',
      spec: '240*160*160',
      qty: 77,
      ve: 77,
    }),
    // Đặt 2.000, NCC giao 1.500 rồi đóng thiếu: chỉ 1.500 là đã đặt.
    dd({
      line_id: 'l7',
      po_id: 'po5',
      po_code: 'PO-2026-0130',
      ngay: '2026-10-08',
      material_id: 'nep',
      ten: 'Nẹp V',
      qty: 2000,
      ve: 1500,
      closed: true,
    }),
    dd({
      line_id: 'l8',
      po_id: 'po6',
      po_code: 'PO-2026-0090',
      ngay: '2026-09-25',
      material_id: 'thep',
      ten: 'Sắt phi 21',
      nhom: 'Sắt thép',
      qty: 1602,
      ve: 1602,
    }),
    dd({
      line_id: 'l9',
      po_id: 'po6',
      po_code: 'PO-2026-0090',
      ngay: '2026-09-25',
      material_id: null,
      ten: 'Gia công  mài',
      nhom: null,
      qty: 1,
    }),
  ]
  const lanVe = [
    { line_id: 'l1', ngay: '2026-11-21', qty: 13976 },
    { line_id: 'l1', ngay: '2026-10-01', qty: 18340 },
    { line_id: 'l3', ngay: '2026-10-10', qty: 60 },
    { line_id: 'l3', ngay: '2026-10-11', qty: 0 },
  ]
  const ton = new Map([
    ['bul', 31905],
    ['dayrut', 60],
    ['hop', 500],
    ['thep', 1594],
  ])
  const kq = tinhVatTuLenh({ sps, needs, links, mats, dongDon, lanVe, ton })
  const vt = (ten: string) => kq.vatTu.find((v) => v.ten === ten)!

  it('gom 11 dòng bảng kê thành 8 vật tư ở mức lệnh', () => {
    expect(kq.vatTu.length).toBe(8)
    expect(kq.dong.length).toBe(11)
  })

  it('vật tư dùng chung: cần cộng mọi sản phẩm, so ở mức cả lệnh', () => {
    const v = vt('Bulong m8x20')
    expect(v.phepTinh.map((p) => [p.sp_ten, p.sl, p.dm, p.can])).toEqual([
      ['Bàn vuông', 2126, 4, 8504],
      ['Băng 1', 5628, 4, 22512],
      ['Sofa', 1950, 4, 7800],
    ])
    expect([v.can, v.dat, v.ve, v.con, v.ton, v.tt]).toEqual([
      38816,
      32316,
      32316,
      6500,
      31905,
      'dat_thieu',
    ])
    expect(v.soSp).toBe(3)
    expect(v.ma).toEqual([{ id: 'bul', code: 'BUL0085', spec: null }])
    expect(v.tenDon).toEqual(['Bulon 8X20X15 M'])
    expect(v.don).toEqual([
      {
        po_id: 'po1',
        po_code: 'PO-2026-0086',
        status: 'confirmed',
        ngay: '2026-09-23',
        qty: 32316,
        ve: 32316,
        nhap: false,
        ncc: null,
        hen: null,
        gia: null,
        // Người phụ trách đơn (bản rà 8 bước 4) — đơn mẫu không ghi ai.
        nguoiId: null,
        nguoi: null,
      },
    ])
  })

  it('còn thiếu = cần − đã về; số lần đặt, ngày đặt và ngày về gần nhất', () => {
    const v = vt('Bulong m8x20')
    expect([v.thieu, v.lanDat, v.ngayDat, v.ngayVe]).toEqual([
      6500,
      1,
      '2026-09-23',
      '2026-11-21',
    ])
    // Đặt đủ, về chưa đủ: không còn phải đặt nhưng còn thiếu.
    const h = vt('Hộp chèn số 1')
    expect([h.con, h.thieu, h.lanDat, h.ngayVe]).toEqual([0, 950, 1, null])
    // Đơn nháp không là một lần đặt.
    const n = vt('Hướng dẫn lắp ráp')
    expect([n.thieu, n.lanDat, n.ngayDat]).toEqual([2126, 0, null])
    // Không so: không có số thiếu.
    expect(vt('Foam quấn').thieu).toBeNull()
    expect(vt('Foam quấn').don[0]).toMatchObject({ qty: 225, ve: 60 })
  })

  it('hàng về xếp theo ngày, có luỹ kế, bỏ ngày ròng bằng 0', () => {
    expect(vt('Bulong m8x20').lanVe).toEqual([
      { ngay: '2026-10-01', qty: 18340, luyKe: 18340 },
      { ngay: '2026-11-21', qty: 13976, luyKe: 32316 },
    ])
    expect(vt('Foam quấn').lanVe).toEqual([{ ngay: '2026-10-10', qty: 60, luyKe: 60 }])
  })

  it('tên gom nối dòng chưa có mã của hai sản phẩm; không mã thì không có tồn, tình trạng là chưa gắn mã', () => {
    const v = vt('Bì kít')
    expect([v.can, v.dat, v.con, v.ton, v.tt, v.soSp]).toEqual([
      2126 * 6 + 5628,
      0,
      18384,
      null,
      'chua_ma',
      2,
    ])
  })

  it('quy đổi sang đơn vị mua: làm tròn LÊN; mã gợi ý chỉ góp tồn kho, không tính là đã gắn mã', () => {
    const v = vt('Dây rút 5x400')
    expect(v.tongGoc).toBe(6378)
    expect(v.can).toBe(62) // 6.378 sợi ÷ 104 = 61,33 → 62 bì
    expect(v.dvtCan).toBe('Bì (104 sợi)')
    expect([v.dat, v.ton, v.tt]).toEqual([0, 60, 'chua_ma'])
    expect(v.ma).toEqual([])
    expect(v.goiY).toEqual([{ id: 'dayrut', code: 'BB-0119' }])
  })

  it('đã chọn mã thì tồn chỉ tính mã đã chọn, mã gợi ý không cộng vào', () => {
    const k = tinhVatTuLenh({
      sps,
      needs,
      links: [...links, link('n3', 'thep')],
      mats,
      dongDon,
      lanVe,
      ton,
    })
    const v = k.vatTu.find((x) => x.ten === 'Dây rút 5x400')!
    expect(v.ma.map((m) => m.id)).toEqual(['thep'])
    expect(v.goiY).toEqual([{ id: 'dayrut', code: 'BB-0119' }])
    expect(v.ton).toBe(1594) // không phải 1.594 + 60
    // Mã gợi ý vẫn còn trong danh sách của dòng, kèm tồn riêng của nó, để người rà bấm Chọn.
    expect(
      k.dong.find((x) => x.id === 'n3')!.ma.map((m) => [m.id, m.goiY, m.ton]),
    ).toEqual([
      ['thep', false, 1594],
      ['dayrut', true, 60],
    ])
  })

  it('bảng kê không ghi số: không so, vẫn bày số đặt và số về', () => {
    const v = vt('Foam quấn')
    expect([v.can, v.con, v.dat, v.ve, v.tt]).toEqual([null, null, 225, 60, 'khong_so'])
    expect(v.khongSo).toBe('Bảng kê không ghi số lượng')
  })

  it('đơn còn nháp không tính là đã đặt', () => {
    const v = vt('Hướng dẫn lắp ráp')
    expect([v.can, v.dat, v.nhap, v.con, v.tt]).toEqual([2126, 0, 2126, 2126, 'don_nhap'])
    expect(v.don[0].nhap).toBe(true)
  })

  it('một mã nhiều cỡ: mỗi dòng lấy đúng dòng đơn theo quy cách, tồn không cộng', () => {
    const a = vt('Hộp chèn số 1')
    const b = vt('Hộp chèn số 2')
    expect([a.can, a.dat, a.ve, a.ton, a.tt]).toEqual([1950, 1950, 1000, null, 'cho_ve'])
    expect([b.can, b.dat, b.ve, b.ton, b.tt]).toEqual([3900, 3900, 3900, null, 'du'])
  })

  it('dòng đơn đã đóng thiếu chỉ tính phần đã về là đã đặt', () => {
    const v = vt('Nẹp V carton')
    expect([v.can, v.dat, v.ve, v.con, v.tt]).toEqual([
      1950,
      1500,
      1500,
      450,
      'dat_thieu',
    ])
  })

  it('tóm tắt sản phẩm đếm DÒNG theo trạng thái của vật tư', () => {
    const ban = kq.sp.find((s) => s.id === 'ban')!
    expect(ban.soDong).toBe(5)
    // Bì kít, Dây rút chưa gắn mã: đứng ô riêng, không tính là còn phải đặt.
    expect(ban.loc).toEqual({
      con: 2,
      chua_ma: 2,
      cho_ve: 0,
      du: 0,
      khong_so: 1,
      khong_dat: 0,
    })
    expect(ban.thieu).toBe(4)
    const sofa = kq.sp.find((s) => s.id === 'sofa')!
    expect(sofa.loc).toEqual({
      con: 2,
      chua_ma: 0,
      cho_ve: 1,
      du: 1,
      khong_so: 0,
      khong_dat: 0,
    })
    // Bulong + nẹp V (đặt thiếu) + hộp chèn số 1 (chờ về) = 3 dòng chưa về đủ.
    expect(sofa.thieu).toBe(3)
    expect(sofa.daRa).toBe(1)
    expect([sofa.maKhach, sofa.dvt]).toEqual([null, 'bộ'])
    expect(Object.values(sofa.loc).reduce((a, b) => a + b, 0)).toBe(sofa.soDong)
  })

  it('đếm cả lệnh bằng cùng hàm với tab và ô lọc', () => {
    const d = demVtl(kq.vatTu)
    expect(d.loc).toEqual({
      con: 3,
      chua_ma: 2,
      cho_ve: 1,
      du: 1,
      khong_so: 1,
      khong_dat: 0,
    })
    // "Phải đặt" đếm bằng cùng vị từ với ô Còn phải đặt — hai dòng chưa gắn mã đứng ngoài.
    expect([d.thieu, d.phaiDat]).toEqual([6, 3])
    expect(Object.values(d.loc).reduce((a, b) => a + b, 0)).toBe(kq.vatTu.length)
  })

  it('ba việc cộng lại bằng ô Còn phải đặt', () => {
    const viec = demViecVtl(kq.vatTu)
    // Bulong, Nẹp V (đặt thiếu) → đặt thêm; Hướng dẫn lắp ráp (mới có đơn nháp) → gửi đơn nháp.
    expect(viec).toEqual({ dat_them: 2, gui_nhap: 1, xem_ton: 0 })
    expect(vt('Hướng dẫn lắp ráp').tt).toBe('don_nhap')
    expect(Object.values(viec).reduce((a, b) => a + b, 0)).toBe(demVtl(kq.vatTu).loc.con)
  })

  it('dòng của lưới mang số cần của riêng sản phẩm và trỏ về vật tư mức lệnh', () => {
    const d = kq.dong.find((x) => x.id === 'n6')!
    expect([d.canSp, d.dm, d.vt]).toEqual([22512, 4, vt('Bulong m8x20').key])
    expect(kq.dong.find((x) => x.id === 'n4')!.canSp).toBeNull()
  })

  it('dòng mang mã của riêng nó: mã đã chọn trước mã gợi ý, kèm tồn và số đã đặt cho lệnh', () => {
    const d = (id: string) => kq.dong.find((x) => x.id === id)!
    expect(d('n1').ma).toEqual([
      {
        id: 'bul',
        code: 'BUL0085',
        ten: 'Bulon 8X20X15 M',
        dvt: 'Con',
        spec: null,
        goiY: false,
        ton: 31905,
        dat: 32316,
      },
    ])
    // Mã gợi ý vẫn nằm trong danh sách của dòng để người rà bấm Chọn.
    expect(d('n3').ma.map((m) => [m.code, m.goiY, m.ton])).toEqual([
      ['BB-0119', true, 60],
    ])
    // Một mã nhiều cỡ: số đã đặt chỉ tính dòng đơn đúng cỡ của dòng bảng kê.
    expect(d('n9').ma[0]).toMatchObject({ spec: '660x165x190', dat: 1950 })
    expect(d('n10').ma[0]).toMatchObject({ spec: '550x230x230', dat: 3900 })
    expect(d('n2').ma).toEqual([])
  })

  it('dòng mang mốc rà, phiên bản, quy đổi và lý do không so', () => {
    const d = (id: string) => kq.dong.find((x) => x.id === id)!
    expect(d('n8')).toMatchObject({
      daRa: true,
      raBoi: 'Nga',
      raLuc: '2026-12-22T00:00:00Z',
      phienBan: '2026-12-23T03:41:00+00:00',
    })
    expect(d('n1')).toMatchObject({ daRa: false, raBoi: null, coHoi: true })
    expect(d('n3')).toMatchObject({ quyDoi: 104, dvtMua: 'Bì (104 sợi)' })
    expect(d('n5')).toMatchObject({ khongSo: null, nguonLoai: 'file_bom' })
  })

  // ── bản xem trước của ngăn sửa ──
  const dongCua = (ten: string) => {
    const v = vt(ten)
    return v.phepTinh.map((p) => dongXemVtl(kq.dong.find((d) => d.id === p.need_id)!))
  }

  it('xem trước mà không đổi gì thì ra đúng số màn đang bày — ở MỌI vật tư', () => {
    for (const v of kq.vatTu) {
      const x = xemTruocVtl(v, dongCua(v.ten))
      expect([x.can, x.con, x.thieu, x.tt, x.khongSo, x.quyDoi, x.dvt, x.dvtCan]).toEqual(
        [v.can, v.con, v.thieu, v.tt, v.khongSo, v.quyDoi, v.dvt, v.dvtCan],
      )
      expect(x.phepTinh).toEqual(v.phepTinh)
    }
  })

  it('xem trước khi sửa định mức một sản phẩm: cần của dòng, tổng, còn phải đặt tính lại', () => {
    const v = vt('Bulong m8x20')
    const ds = dongCua('Bulong m8x20')
    ds[1] = { ...ds[1], dm: 6 } // Băng 1: 4 → 6
    const x = xemTruocVtl(v, ds)
    expect(x.phepTinh.map((p) => p.can)).toEqual([8504, 33768, 7800])
    expect(x.can).toBe(50072)
    expect(x.con).toBe(50072 - v.dat)
    expect(x.thieu).toBe(50072 - v.ve)
    expect([x.dat, x.ve, x.ton]).toEqual([v.dat, v.ve, v.ton]) // đặt, về, tồn giữ nguyên
  })

  it('xem trước quy đổi, không so, trống định mức, đổi đơn vị', () => {
    const v = vt('Dây rút 5x400')
    const ds = dongCua('Dây rút 5x400')
    // 104 → 100 sợi một bì: 6.378 ÷ 100 = 63,78 → 64
    const x = xemTruocVtl(
      v,
      ds.map((d) => ({ ...d, quyDoi: d.quyDoi == null ? null : 100, dvtMua: 'Bì' })),
    )
    expect([x.can, x.quyDoi, x.dvtCan]).toEqual([64, 100, 'Bì'])
    // bỏ quy đổi: so theo đơn vị bảng kê
    const y = xemTruocVtl(
      v,
      ds.map((d) => ({ ...d, quyDoi: null, dvtMua: null, dvt: 'sợi' })),
    )
    expect([y.can, y.quyDoi, y.dvt, y.dvtCan]).toEqual([6378, null, 'sợi', 'sợi'])
    // một dòng đánh dấu không so → cả vật tư không so
    const z = xemTruocVtl(v, [
      { ...ds[0], khongSo: true, lyDo: 'Dùng chung nhiều lệnh' },
      ...ds.slice(1),
    ])
    expect([z.can, z.con, z.thieu, z.tt, z.khongSo]).toEqual([
      null,
      null,
      null,
      'khong_so',
      'Dùng chung nhiều lệnh',
    ])
    // xoá định mức một dòng → không so vì bảng kê không ghi số
    const t = xemTruocVtl(v, [{ ...ds[0], dm: null }, ...ds.slice(1)])
    expect([t.can, t.khongSo]).toEqual([null, 'Bảng kê không ghi số lượng'])
    // số dòng không khớp thì trả nguyên
    expect(xemTruocVtl(v, [])).toBe(v)
  })

  it('đã đặt theo mã: bỏ đơn nháp, dòng đóng thiếu chỉ tính phần đã về, cộng mọi cỡ', () => {
    expect(kq.datTheoMa).toEqual({
      bul: 32316,
      foam: 225,
      hop: 5927,
      nep: 1500,
      thep: 1602,
    })
  })

  it('đơn ngoài bảng kê: mã có đơn mà không dòng nào chọn; cỡ không khớp của mã đã chọn không tính', () => {
    expect(kq.ngoai.map((n) => [n.ma, n.ten, n.dat, n.ve, n.ton])).toEqual([
      [null, 'Gia công mài', 1, 0, null],
      ['ST-0190', 'Sắt phi 21', 1602, 1602, 1594],
    ])
  })

  it('cần rà: mỗi câu hỏi của một vật tư một dòng; dòng đã rà không bày', () => {
    expect(kq.canRa.map((c) => [c.vatTu, c.sp, c.cau, c.ai])).toEqual([
      ['Bulong m8x20', ['Bàn vuông'], 'Thiếu 6.500?', 'Chị Nga'],
      ['Nẹp V carton', ['Sofa'], 'File BOM ghi 1, đơn đặt 4.', null],
    ])
    expect(vt('Bulong m8x20').canRa).toBe(true)
    expect(vt('Bulong m8x20').daRa).toBe(1)
  })

  const ghi = (p: Partial<VtlGhiLenh> & { id: string; khoa: string }): VtlGhiLenh => ({
    loai: 'note',
    noiDung: 'x',
    tenVt: '',
    aiId: 'u1',
    ai: 'Nga',
    luc: '2026-12-25T03:00:00Z',
    ...p,
  })

  it('ghi chú và dấu không phải đặt của lệnh (0332) về đúng vật tư; dấu chỉ đổi tình trạng khi còn phải đặt', () => {
    const kq2 = tinhVatTuLenh({
      sps,
      needs,
      links,
      mats,
      dongDon,
      lanVe,
      ton,
      ghiLenh: [
        ghi({ id: 'g1', khoa: 'ma:hdlr', loai: 'skip', noiDung: 'Khách cấp' }),
        // Hộp chèn số 1 đã đặt đủ, đang chờ về: mang dấu nhưng tình trạng vẫn là chờ về.
        ghi({
          id: 'g2',
          khoa: 'ma:hop:165x190x660',
          loai: 'skip',
          noiDung: 'Dùng tồn kho',
        }),
        // Bì kít gom hai dòng n2 + n7: ghi theo dòng thứ hai vẫn về đúng vật tư.
        ghi({ id: 'g3', khoa: 'dong:n7', noiDung: 'NCC hẹn lại 05/01' }),
        ghi({ id: 'g4', khoa: 'ma:bul', noiDung: 'Đợi báo giá' }),
        ghi({ id: 'g5', khoa: 'ma:khong-co', noiDung: 'lạc' }),
      ],
    })
    const v2 = (ten: string) => kq2.vatTu.find((v) => v.ten === ten)!
    const hd = v2('Hướng dẫn lắp ráp')
    expect([hd.tt, hd.khongDat?.noiDung, hd.con]).toEqual([
      'khong_dat',
      'Khách cấp',
      2126,
    ])
    expect([v2('Hộp chèn số 1').tt, v2('Hộp chèn số 1').khongDat?.id]).toEqual([
      'cho_ve',
      'g2',
    ])
    expect(v2('Hộp chèn số 2').khongDat).toBeNull()
    expect(v2('Bì kít').ghiLenh.map((g) => g.id)).toEqual(['g3'])
    expect(v2('Bulong m8x20').ghiLenh.map((g) => g.id)).toEqual(['g4'])
    // Dấu không lẫn vào danh sách ghi chú; ghi chú không khớp vật tư nào thì không hiện ở đâu.
    expect(hd.ghiLenh).toEqual([])
    expect(kq2.vatTu.flatMap((v) => v.ghiLenh.map((g) => g.id)).sort()).toEqual([
      'g3',
      'g4',
    ])

    const d = demVtl(kq2.vatTu)
    expect(d.loc).toEqual({
      con: 2,
      chua_ma: 2,
      cho_ve: 1,
      du: 1,
      khong_so: 1,
      khong_dat: 1,
    })
    expect(d.phaiDat).toBe(2)
    expect(Object.values(d.loc).reduce((a, b) => a + b, 0)).toBe(kq2.vatTu.length)
    // Tóm tắt sản phẩm đếm theo cùng tình trạng: dòng HDLR của Bàn vuông rời ô Còn phải đặt.
    const ban = (k: typeof kq) => k.sp.find((s) => s.id === 'ban')!
    expect(ban(kq2).loc.con).toBe(ban(kq).loc.con - 1)
    expect(ban(kq2).loc.khong_dat).toBe(1)
    // Vật tư mang dấu xếp cuối tab Cả lệnh.
    expect([...kq2.vatTu].sort(xepVatTu).at(-1)?.ten).toBe('Hướng dẫn lắp ráp')
    // Xem trước khi sửa bảng kê giữ nguyên dấu.
    const dongCua = (v: (typeof kq2.vatTu)[number]) =>
      v.phepTinh.map((p) => dongXemVtl(kq2.dong.find((d) => d.id === p.need_id)!))
    const xem = kq2.vatTu.map((v) => xemTruocVtl(v, dongCua(v)))
    expect(xem.map((v) => v.tt)).toEqual(kq2.vatTu.map((v) => v.tt))
    // Và đúng là đã tính lại chứ không trả nguyên vật tư cũ.
    expect(xem.some((v, i) => v !== kq2.vatTu[i])).toBe(true)
  })

  it('không có ghi chú của lệnh: mảng rỗng, không dấu', () => {
    expect(kq.vatTu.every((v) => v.ghiLenh.length === 0 && v.khongDat == null)).toBe(true)
  })

  it('khoá ghi: theo mã kho đã chọn (kèm quy cách khi mã dùng cho nhiều cỡ), chưa gắn mã thì theo dòng đầu', () => {
    expect(khoaGhiVtl(vt('Bulong m8x20'))).toBe('ma:bul')
    expect(khoaGhiVtl(vt('Hộp chèn số 1'))).toBe('ma:hop:165x190x660')
    // Bì kít chưa gắn mã; Dây rút chỉ có mã GỢI Ý — cả hai khoá theo dòng.
    expect(khoaGhiVtl(vt('Bì kít'))).toBe('dong:n2')
    expect(khoaGhiVtl(vt('Dây rút 5x400'))).toBe('dong:n3')
  })

  it('ghi chú khoá theo dòng định mức hồ sơ phải khớp cả tên lúc ghi (id dòng đó theo thứ tự)', () => {
    const tinh = (tenVt: string) =>
      tinhVatTuLenh({
        sps,
        needs: [
          need({
            id: 'hs-ban-1',
            product_id: 'ban',
            name: 'Ốc chụp',
            qty_per_product: 2,
          }),
        ],
        links: [],
        mats: [],
        dongDon: [],
        lanVe: [],
        ton: new Map(),
        ghiLenh: [ghi({ id: 'g1', khoa: 'dong:hs-ban-1', loai: 'skip', tenVt })],
      }).vatTu[0]
    expect([tinh('Ốc chụp').tt, tinh('Ốc chụp').khongDat?.id]).toEqual([
      'khong_dat',
      'g1',
    ])
    // Dòng chưa gắn mã: dấu khớp tên thì thành "không đặt", không khớp thì vẫn chưa gắn mã.
    expect([tinh('Long đền').tt, tinh('Long đền').khongDat]).toEqual(['chua_ma', null])
  })

  it('xếp tab Cả lệnh: việc đặt trước, chưa gắn mã sau, rồi chờ về; dùng ở nhiều sản phẩm trước', () => {
    expect([...kq.vatTu].sort(xepVatTu).map((v) => v.ten)).toEqual([
      'Hướng dẫn lắp ráp',
      'Bulong m8x20',
      'Nẹp V carton',
      'Bì kít',
      'Dây rút 5x400',
      'Hộp chèn số 1',
      'Hộp chèn số 2',
      'Foam quấn',
    ])
  })
})

describe('tinhCanVtl', () => {
  const d = (x: Partial<Parameters<typeof tinhCanVtl>[0][number]>) => ({
    sl: 100,
    dm: 2,
    quyDoi: null,
    dvtMua: null,
    khongSo: false,
    lyDo: null,
    ...x,
  })
  it('cộng cần của mọi dòng; quy đổi lấy của dòng đầu có quy đổi, tròn lên', () => {
    expect(tinhCanVtl([d({}), d({ sl: 55, dm: 1.5 })])).toMatchObject({
      can: [200, 82.5],
      tongGoc: 282.5,
      tong: 282.5,
      quyDoi: null,
    })
    expect(
      tinhCanVtl([
        d({}),
        d({ quyDoi: 104, dvtMua: 'Bì' }),
        d({ quyDoi: 50, dvtMua: 'Túi' }),
      ]),
    ).toMatchObject({ tongGoc: 600, tong: 6, quyDoi: 104, dvtMua: 'Bì' })
  })
  it('không so: dòng đánh dấu, hoặc dòng trống định mức — lý do ghi trên dòng đi trước', () => {
    expect(tinhCanVtl([d({}), d({ khongSo: true })])).toMatchObject({
      khongSo: 'Không so cần – đặt',
      tongGoc: null,
      tong: null,
    })
    expect(tinhCanVtl([d({ dm: null })]).khongSo).toBe('Bảng kê không ghi số lượng')
    expect(
      tinhCanVtl([d({ dm: null, khongSo: true, lyDo: 'Mua theo tấm' })]).khongSo,
    ).toBe('Mua theo tấm')
  })
  it('định mức 0 vẫn là có số: cần bằng 0, không phải không so', () => {
    expect(tinhCanVtl([d({ dm: 0 })])).toMatchObject({ can: [0], tong: 0, khongSo: null })
  })
})

describe('tên gọn trên tab', () => {
  it('bỏ phần đầu chung theo từ; luôn để lại ít nhất một từ', () => {
    const ten = ['IBIZA Ghế xoay', 'IBIZA Sofa', 'IBIZA Bàn vuông có thùng nhựa']
    expect(tienToChung(ten)).toBe('IBIZA')
    expect(ten.map((t) => tenGonVtl(t, 'IBIZA'))).toEqual([
      'Ghế xoay',
      'Sofa',
      'Bàn vuông có thùng nhựa',
    ])
    expect(tienToChung(['Ghế Laura', 'Ghế Laura có tay'])).toBe('Ghế')
    expect(tienToChung(['Bàn tròn', 'Ghế xoay'])).toBe('')
    expect(tienToChung(['IBIZA Sofa'])).toBe('')
    expect(tenGonVtl('IBIZAR Sofa', 'IBIZA')).toBe('IBIZAR Sofa')
  })

  it('tên dài: bỏ từ mà sản phẩm nào của lệnh cũng có, để hai tab không cùng chữ', () => {
    // Lệnh 01 GIGA: tab cắt đuôi nên hai màu của một ghế từng hiện y như nhau.
    expect(
      tenTabVtl([
        'Bàn khung nhôm (25x50) · Sơn đen',
        'Ghế bank I khung nhôm (20x80) · Sơn đen',
        'Ghế bank III khung nhôm (20x80) · Dán giấy BHA-78810',
      ]),
    ).toEqual([
      'Bàn (25x50) · Sơn đen',
      'Ghế bank I (20x80) · Sơn đen',
      'Ghế bank III (20x80) · Dán giấy BHA-78810',
    ])
  })

  it('tên vừa tab thì giữ nguyên; bỏ từ mà hết chữ thì giữ tên cũ', () => {
    const ibiza = ['IBIZA Ghế xoay', 'IBIZA Sofa', 'IBIZA Bàn vuông có thùng nhựa']
    expect(tenTabVtl(ibiza)).toEqual(['Ghế xoay', 'Sofa', 'Bàn vuông có thùng nhựa'])
    expect(tenTabVtl(['Bàn tròn'])).toEqual(['Bàn tròn'])
    const a = 'bàn ghế khung nhôm sơn tĩnh điện đen'
    expect(tenTabVtl([a, 'ghế bàn khung nhôm sơn tĩnh điện đen nhám'])).toEqual([
      a,
      'nhám',
    ])
    expect(
      tenTabVtl(['Ghế khung nhôm sơn tĩnh điện · Màu đen', 'Bàn khung nhôm']),
    ).toEqual(['Ghế sơn tĩnh điện · Màu đen', 'Bàn khung nhôm'])
  })
})

describe('bày số', () => {
  it('số kiểu Việt Nam', () => {
    expect(soVtl(38816)).toBe('38.816')
    expect(soVtl(6487.75)).toBe('6.487,75')
    expect(soVtl(34394.4)).toBe('34.394,4')
    expect(soVtl(0)).toBe('0')
    expect(soVtl(null)).toBe('—')
    expect(soVtl(-12.5)).toBe('−12,5')
    expect(dmVtl(0.1146)).toBe('0,1146')
    expect(dmVtl(4)).toBe('4')
  })
  it('ngày dd/mm', () => {
    expect(ngayVtl('2026-09-23')).toBe('23/09')
  })
})
